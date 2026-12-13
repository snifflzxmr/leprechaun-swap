import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import test from 'node:test'
import { diagnoseRescue } from '../src/lib/rescue/diagnose.ts'
import { explainRescue, refusedRescueView } from '../src/lib/rescue/explain.ts'
import { parseRescueInput } from '../src/lib/rescue/input.ts'
import type { RescueBundle, RescueCase } from '../src/lib/rescue/types.ts'

function load(name: string): RescueBundle {
  return JSON.parse(readFileSync(new URL(`./fixtures/rescue/${name}.json`, import.meta.url), 'utf8')) as RescueBundle
}

const CASES: [string, RescueCase][] = [
  ['not-observed', 'not_observed'],
  ['awaiting-confirmations', 'awaiting_confirmations'],
  ['below-dust', 'below_dust'],
  ['below-minimum', 'below_minimum'],
  ['memo-missing', 'memo_missing'],
  ['memo-invalid', 'memo_invalid'],
  ['price-limit', 'price_limit_refund'],
  ['refunded-utxo', 'refunded'],
  ['chain-halted', 'chain_halted'],
  ['signing-paused', 'signing_paused'],
  ['outbound-queued', 'outbound_queued'],
  ['outbound-delayed', 'outbound_delayed'],
  ['streaming', 'streaming'],
  ['expired-vault', 'expired_vault'],
  ['cex-refund', 'cex_refund'],
  ['router-direct', 'router_edge'],
  ['router-plain', 'router_edge'],
  ['router-old', 'router_edge'],
  ['router-reverted', 'router_edge'],
  ['unsupported-asset', 'unsupported_asset'],
  ['complete', 'complete'],
  ['in-progress', 'in_progress'],
  ['unknown', 'unknown'],
  ['unknown-hint', 'unknown']
]

test('every recorded fixture maps to the case it was saved for', () => {
  const files = new Set(readdirSync(new URL('./fixtures/rescue/', import.meta.url)).filter(name => name.endsWith('.json')))
  assert.equal(files.size, CASES.length)
  for (const [name, expected] of CASES) {
    const view = explainRescue(diagnoseRescue(load(name)))
    assert.equal(view.caseId, expected, name)
    assert.ok(view.title.length > 0, name)
    assert.ok(view.paragraphs.length > 0, name)
    assert.ok(view.steps.length > 0, name)
    assert.ok(view.notices.some(line => line.includes('seed phrase')), name)
    const text = JSON.stringify(view).toLowerCase()
    assert.equal(text.includes('insurance'), false, name)
    assert.equal(text.includes('guaranteed'), false, name)
    assert.equal(/we (will|can) recover/.test(text), false, name)
    assert.equal(/enter your (seed|private key)/.test(text), false, name)
  }
})

test('confirmations, delay, and streaming quote only the timer in the record', () => {
  const confirming = explainRescue(diagnoseRescue(load('awaiting-confirmations')))
  assert.match(confirming.eta ?? '', /2 minutes/)
  const delayed = explainRescue(diagnoseRescue(load('outbound-delayed')))
  assert.match(delayed.eta ?? '', /60 seconds/)
  const streaming = diagnoseRescue(load('streaming'))
  assert.equal(streaming.streamingCount, 2)
  assert.equal(streaming.streamingQuantity, 3)
  assert.match(explainRescue(streaming).paragraphs.join(' '), /failed/)
  const signing = explainRescue(diagnoseRescue(load('signing-paused')))
  assert.match(signing.paragraphs.join(' '), /42599/)
  assert.equal(signing.eta, undefined)
})

test('a streaming estimate uses the live block time and falls back to 6 seconds', () => {
  const base = load('streaming')
  const fallback = explainRescue(diagnoseRescue(base))
  assert.match(fallback.eta ?? '', /At about 6 seconds a block/)
  assert.match(fallback.eta ?? '', /about 6 seconds if each/)
  assert.equal(diagnoseRescue(base).etaSeconds, 6)

  const voted = diagnoseRescue({ ...base, mimir: { BLOCKTIMEMS: 5000 } })
  assert.equal(voted.etaSeconds, 5)
  assert.match(explainRescue(voted).eta ?? '', /At about 5 seconds a block/)

  // block_time_ms is the interval blocks are actually spaced by. The mimir
  // value is only the voted target, so it does not override a live reading.
  const live = diagnoseRescue({ ...base, blockTimeMs: 5000, mimir: { BLOCKTIMEMS: 2000 } })
  assert.equal(live.etaSeconds, 5)
  assert.equal(live.blockTimeMs, 5000)

  const invalid = diagnoseRescue({ ...base, blockTimeMs: 0, mimir: { BLOCKTIMEMS: -1 } })
  assert.equal(invalid.etaSeconds, 6)
  assert.match(explainRescue(invalid).eta ?? '', /At about 6 seconds a block/)
})

test('a price-limit refund names the network reason and the sending address', () => {
  const view = explainRescue(diagnoseRescue(load('price-limit')))
  assert.match(view.paragraphs.join(' '), /7246963000/)
  assert.match(view.paragraphs.join(' '), /thor194syrcsvphg0vp07cva66jl09n9fz032cmy2u6/)
  assert.equal(view.template, undefined)
})

test('a UTXO refund points at the spending address and the refund transaction', () => {
  const diagnosis = diagnoseRescue(load('refunded-utxo'))
  const view = explainRescue(diagnosis)
  assert.match(view.steps.join(' '), /spent from/)
  assert.equal(diagnosis.evidence.some(link => link.href.includes('blockchair.com/bitcoin/transaction/')), true)
  assert.equal(diagnosis.evidence.some(link => link.href.includes('blockchair.com/bitcoin/address/')), true)
})

test('an exchange refund includes a support message and does not ask for a key', () => {
  const view = explainRescue(diagnoseRescue(load('cex-refund')))
  assert.ok(view.template)
  assert.match(view.template?.body ?? '', /thor194syrcsvphg0vp07cva66jl09n9fz032cmy2u6/)
  assert.match(view.template?.body ?? '', /I will not send a seed phrase/)
  assert.match(view.paragraphs.join(' '), /price limit|7246963000/)
})

test('router problems stay distinct', () => {
  assert.equal(diagnoseRescue(load('router-direct')).routerProblem, 'direct_to_vault')
  assert.equal(diagnoseRescue(load('router-plain')).routerProblem, 'plain_to_router')
  assert.equal(diagnoseRescue(load('router-old')).routerProblem, 'old_router')
  assert.equal(diagnoseRescue(load('router-reverted')).routerProblem, 'reverted')
  assert.match(explainRescue(diagnoseRescue(load('router-reverted'))).paragraphs.join(' '), /stay in the sending wallet/)
})

test('a finished outbound is not described as stuck', () => {
  const diagnosis = diagnoseRescue(load('complete'))
  assert.equal(diagnosis.outboundHash, '527842D681BC481B63EA9AF003F41B2B938F487451167DF1696875930620D1B4')
  assert.equal(diagnosis.evidence.some(link => link.href.startsWith('https://bscscan.com/tx/')), true)
})

test('a retired vault is named, and the current inbound is shown beside it', () => {
  const diagnosis = diagnoseRescue(load('expired-vault'))
  assert.equal(diagnosis.currentInbound, 'bc1q0y356csjsefu3gtqe505he6p40a8dm7kd6ayht')
  assert.match(explainRescue(diagnosis).paragraphs.join(' '), /bc1q0y356csjsefu3gtqe505he6p40a8dm7kd6ayht/)
})

test('when the network does not answer, the page says it cannot tell', () => {
  const view = explainRescue(diagnoseRescue(load('unknown')))
  assert.match(view.paragraphs.join(' '), /did not answer/)
  assert.ok(view.checks.length > 0)
})

test('seeds and private keys are refused before any lookup', () => {
  const phrase = 'abandon '.repeat(11) + 'about'
  const parsed = parseRescueInput({ memo: phrase, hash: 'ab'.repeat(32) })
  assert.equal(parsed.ok, false)
  if (!parsed.ok) assert.equal(parsed.reason, 'secret')
  const key = parseRescueInput({ destination: 'xprv9s21ZrQH143K3QTDL4LXw2F7HEK3wJUD2nW2nRk4stbPy6cq3jPPqjiChkVvvNKmPGJxWUtg6LnF5kejMRNNU3TGtRBeJgk33yuGBxrMPHi' })
  assert.equal(key.ok, false)
  const view = refusedRescueView()
  assert.equal(view.caseId, 'refused')
  assert.match(view.paragraphs.join(' '), /was not looked up/)
})

test('a hash, an explorer link, and an empty form', () => {
  const hash = parseRescueInput({ hash: '0x' + 'ab'.repeat(32) })
  assert.equal(hash.ok, true)
  if (hash.ok) assert.equal(hash.hint.hash, 'AB'.repeat(32))
  const link = parseRescueInput({ hash: 'https://blockchair.com/bitcoin/transaction/' + 'cd'.repeat(32) })
  assert.equal(link.ok, true)
  if (link.ok) assert.equal(link.hint.hash, 'CD'.repeat(32))
  assert.equal(parseRescueInput({}).ok, false)
  assert.equal(parseRescueInput({ hash: 'hello' }).ok, false)
})

test('the rescue lookup does not reference the aggregator key or log the body', () => {
  const files = ['src/lib/rescue/lookup.ts', 'src/lib/rescue/diagnose.ts', 'src/lib/rescue/explain.ts', 'src/app/api/rescue/route.ts', 'src/app/nojs/rescue/route.ts']
  for (const file of files) {
    const source = readFileSync(new URL(`../${file}`, import.meta.url), 'utf8')
    assert.equal(source.includes('USWAP'), false, file)
    assert.equal(source.includes('console.'), false, file)
  }
})
