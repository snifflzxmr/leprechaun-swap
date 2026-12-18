import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { NextRequest } from 'next/server'
import { corpForPath } from '../src/lib/security-headers.ts'
import { CDN, publicCdnHeaders } from '../src/lib/cdn-cache.ts'
import {
  assessMoneroLaunch,
  clearMoneroLaunchCache,
  CODE_SHIPPED_AT,
  CODE_VERSION,
  daysSinceShipped,
  economicVotesRequired,
  formatBaseAmount,
  formatRemaining,
  formatRune,
  launchCardPath,
  launchShareText,
  launchShareUrl,
  loadMoneroLaunch,
  moneroCardModel,
  moneroOrigin,
  NODE_VERSION_FLOOR,
  readThorchain,
  safeLaunchStamp,
  shortThorAddress,
  versionAtLeast,
  type LaunchReport
} from '../src/lib/monero-launch.ts'
import { renderMoneroDocument } from '../src/lib/nojs/monero-view.ts'
import { GET as moneroGet } from '../src/app/api/monero/route.ts'

const NOW = Date.parse('2026-12-09T04:33:00.000Z')
const ORIGIN = 'https://www.leprechaunswap.io'
const LIVE_PHRASES = ['Monero swaps are live', 'Swaps are live', 'Trading is live', 'Swap XMR', 'Receive XMR']
const OPEN = { XMR_SWAPS_ENABLED: 'true' }
const SHUT = { XMR_SWAPS_ENABLED: 'false' }

function address(tag: string): string {
  return `thor1${tag.padEnd(30, 'x').slice(0, 30)}`
}

function node(tag: string, version = '3.22.3', height: number | null = null, status = 'Active') {
  return {
    node_address: address(tag),
    status,
    version,
    total_bond: '100000000000',
    ip_address: '203.0.113.10',
    observe_chains: height == null ? [{ chain: 'BTC', height: 10 }] : [{ chain: 'XMR', height }]
  }
}

function picture(overrides: {
  mimir?: unknown
  inbound?: unknown
  pools?: unknown
  nodes?: unknown
  votes?: unknown
  vaults?: unknown
  network?: unknown
  lastblock?: unknown
  constants?: unknown
  env?: Record<string, string | undefined>
} = {}): LaunchReport {
  return assessMoneroLaunch({
    mimir: overrides.mimir === undefined ? { HALTCHURNING: 0, HALTSCANNERXMR: 1, HALTXMRCHAIN: 1, CHURNINTERVAL: 100 } : overrides.mimir,
    inbound: overrides.inbound === undefined ? [] : overrides.inbound,
    pools: overrides.pools === undefined ? [] : overrides.pools,
    nodes: overrides.nodes === undefined ? [node('a'), node('b'), node('c')] : overrides.nodes,
    votes: overrides.votes === undefined ? { mimirs: [{ key: 'ENABLEMONOVAULTKEYGEN', value: 1, signer: address('a') }] } : overrides.votes,
    vaults:
      overrides.vaults === undefined
        ? [{ status: 'ActiveVault', block_height: 1000, chains: ['BTC'] }]
        : overrides.vaults,
    network: overrides.network === undefined ? { vaults_migrating: false, xmr_active_vault_ready: false, block_time_ms: 6000 } : overrides.network,
    lastblock: overrides.lastblock === undefined ? [{ chain: 'BTC', thorchain: 1050 }] : overrides.lastblock,
    constants: overrides.constants === undefined ? { int_64_values: { OperationalVotesMin: 3, ChurnInterval: 50 } } : overrides.constants,
    now: NOW,
    env: overrides.env ?? SHUT
  })
}

function reader(map: Record<string, unknown | null>) {
  const seen: string[] = []
  const read = async (path: string) => {
    seen.push(path)
    return path in map ? map[path]! : null
  }
  return { read, seen }
}

function assertQuiet(report: LaunchReport) {
  assert.equal(report.ok, true)
  assert.equal(report.live, false)
  assert.deepEqual(report.ctas, [])
  assert.equal(report.badge, 'Soon')
  assert.equal(report.headline, 'Monero is not live yet')
  const blob = [
    JSON.stringify(report),
    launchShareText(report, launchShareUrl(ORIGIN, report.stamp)),
    JSON.stringify(moneroCardModel(report, 'forest')),
    JSON.stringify(moneroCardModel(report, 'plasma'))
  ].join('\n')
  for (const phrase of LIVE_PHRASES) assert.equal(blob.includes(phrase), false, phrase)
  assert.match(blob, /This count is not a launch date/)
  assert.match(blob, /No launch date/)
  assert.equal(safeLaunchStamp(report.stamp), report.stamp)
  const shared = launchShareUrl(ORIGIN, report.stamp)
  assert.equal(shared.endsWith('/monero'), false)
  assert.match(shared, /\/monero\?s=/)
}

function assertHtmlQuiet(html: string) {
  for (const phrase of LIVE_PHRASES) assert.equal(html.includes(phrase), false, phrase)
  assert.match(html, /href="\/sell-XMR-buy-BTC\?private=true"/)
  assert.match(html, /XMR · Private swaps/)
  assert.match(html, /kyc\.rip/)
  assert.match(html, /not a THORChain/)
  assert.equal(html.includes('href="/sell-XMR-buy-BTC"'), false)
  assert.equal(html.includes('/sell-BTC-buy-XMR'), false)
  assert.equal(html.includes('type="email"'), false)
  assert.equal(html.toLowerCase().includes('newsletter'), false)
  assert.match(html, /Powered by/)
  assert.match(html, /<strong>THORChain<\/strong>/)
  assert.match(html, /Last checked/)
  assert.match(html, /not a launch date/)
  assert.match(html, /No account/)
  assert.match(html, /does not ask who you are/)
  assert.equal(html.includes('addresses you type'), false)
  assert.match(html, /http-equiv="refresh" content="60"/)
}

function htmlFor(report: LaunchReport, theme: 'forest' | 'plasma' = 'forest') {
  const shareUrl = launchShareUrl(ORIGIN, report.stamp)
  return renderMoneroDocument({
    theme,
    report,
    shareUrl,
    intentUrl: 'https://x.com/intent/post?text=status',
    cardUrl: launchCardPath(ORIGIN, report.stamp, theme)
  })
}

test('days since v3.21.1 are a count, not an ETA', () => {
  assert.equal(CODE_VERSION, 'v3.21.1')
  assert.equal(CODE_SHIPPED_AT, '2026-11-03T03:42:00.000Z')
  assert.equal(NODE_VERSION_FLOOR, '3.22.0')
  assert.equal(daysSinceShipped(NOW), 36)
  assert.equal(daysSinceShipped(Date.parse(CODE_SHIPPED_AT)), 0)
  const report = picture()
  assert.match(report.daysLabel, /36 days since the v3\.21\.1 code shipped/)
  assert.equal(report.daysNote, 'This count is not a launch date.')
  assert.match(report.checkedLabel, /Last checked 2026-12-09 04:33 UTC/)
})

test('economic quorum matches THORNode ValueOfEconomic', () => {
  assert.equal(economicVotesRequired(93), 62)
  assert.equal(economicVotesRequired(1), 1)
  assert.equal(economicVotesRequired(2), 2)
  assert.equal(economicVotesRequired(4), 3)
  assert.equal(economicVotesRequired(0), null)
  for (const active of [1, 2, 3, 4, 62, 93, 100]) {
    const need = economicVotesRequired(active)
    assert.ok(need != null)
    assert.equal(3 * need >= 2 * active, true)
    if (need > 1) assert.equal(3 * (need - 1) >= 2 * active, false)
  }
})

test('version floor counts 3.22.0 and newer only', () => {
  assert.equal(versionAtLeast('3.22.0'), true)
  assert.equal(versionAtLeast('3.22.3'), true)
  assert.equal(versionAtLeast('3.23.0'), true)
  assert.equal(versionAtLeast('3.21.5'), false)
  assert.equal(versionAtLeast('1.132.0'), false)
  assert.equal(versionAtLeast('0.0.0'), false)
  assert.equal(versionAtLeast('3.22'), false)
})

test('a failed THORNode read is status unavailable and does not invent counts', async () => {
  const { read, seen } = reader({})
  const failed = await loadMoneroLaunch({ now: NOW, env: SHUT, read, cache: false })
  assert.deepEqual(seen.sort(), [
    '/constants',
    '/inbound_addresses',
    '/lastblock',
    '/mimir',
    '/mimir/nodes_all',
    '/network',
    '/nodes',
    '/pools',
    '/vaults/asgard'
  ])
  assert.equal(failed.ok, false)
  assert.equal(failed.live, false)
  assert.equal(failed.headline, 'Status unavailable')
  assert.equal(failed.stamp, 'unavailable')
  assert.equal(failed.badge, null)
  assert.deepEqual(failed.ctas, [])
  assert.deepEqual(
    failed.stages.map(stage => stage.state),
    ['unknown', 'unknown', 'unknown', 'unknown', 'unknown']
  )
  assert.equal(failed.nodes.active, null)
  assert.equal(failed.nodes.ready, null)
  assert.equal(failed.voters, null)
  assert.equal(JSON.stringify(failed).includes('"active":0'), false)
  const thrown = await loadMoneroLaunch({
    now: NOW,
    env: SHUT,
    cache: false,
    read: async () => {
      throw new Error('down')
    }
  })
  assert.equal(thrown.ok, false)
  assert.equal(thrown.headline, 'Status unavailable')
  const html = htmlFor(failed)
  assertHtmlQuiet(html)
  assert.match(html, /Status unavailable/)
  assert.match(html, /THORNode did not answer/)
})

test('a missing section stays blank while the reads that worked are shown', () => {
  const report = picture({ nodes: null, votes: null })
  assertQuiet(report)
  assert.equal(report.nodes.state, 'unavailable')
  assert.equal(report.nodes.active, null)
  assert.equal(report.voters, null)
  const keygen = report.gates.find(gate => gate.key === 'ENABLEMONOVAULTKEYGEN')
  assert.equal(keygen?.effectiveKnown, true)
  assert.equal(keygen?.effective, null)
  assert.equal(keygen?.votesKnown, false)
  assert.equal(keygen?.toward, null)
  assert.equal(keygen?.statusLabel, 'Not set')
  assert.ok(report.missing.includes('Nodes'))
  assert.ok(report.missing.includes('Node votes'))
  assert.equal(report.stages[0]?.state, 'unknown')
  assert.equal(report.stages[0]?.detail, 'Not checked.')
})

test('the keygen vote uses active nodes only and the 2/3 bar', () => {
  const standby = address('standby')
  const report = picture({
    nodes: [node('a', '3.22.3'), node('b', '3.22.0'), node('c', '3.21.5'), { ...node('s'), node_address: standby, status: 'Standby' }],
    votes: {
      mimirs: [
        { key: 'ENABLEMONOVAULTKEYGEN', value: 1, signer: address('a') },
        { key: 'ENABLEMONOVAULTKEYGEN', value: 1, signer: address('a') },
        { key: 'ENABLEMONOVAULTKEYGEN', value: 1, signer: standby },
        { key: 'ENABLEMONOVAULTKEYGEN', signer: address('b') },
        { key: 'HALTSCANNERXMR', value: 1, signer: address('a') }
      ]
    }
  })
  assertQuiet(report)
  assert.equal(report.nodes.active, 3)
  assert.equal(report.nodes.ready, 2)
  assert.equal(report.nodes.percent, 67)
  assert.equal(report.stages[0]?.state, 'current')
  assert.match(report.stages[0]?.detail ?? '', /2 of 3 active nodes report v3\.22\.0 or newer/)
  const keygen = report.gates.find(gate => gate.key === 'ENABLEMONOVAULTKEYGEN')
  assert.equal(keygen?.kind, 'economic')
  assert.equal(keygen?.toward, 1)
  assert.equal(keygen?.required, 2)
  assert.equal(keygen?.inactiveVotes, 1)
  assert.equal(keygen?.votes.find(bucket => bucket.value === 0)?.count, 1)
  assert.equal(keygen?.meter?.label, '1 of 2')
  assert.equal(report.voters?.length, 1)
  assert.equal(report.voters?.[0]?.address, shortThorAddress(address('a')))
  assert.equal(report.voters?.[0]?.version, '3.22.3')
  assert.equal(report.voters?.[0]?.bondRune, formatRune('100000000000'))
  const blob = JSON.stringify(report)
  assert.equal(blob.includes(address('a')), false)
  assert.equal(blob.includes('203.0.113.10'), false)
  assert.equal(blob.includes('ip_address'), false)
  assertHtmlQuiet(htmlFor(report))
  assert.match(htmlFor(report), /ENABLEMONOVAULTKEYGEN/)
  assert.match(htmlFor(report), /role="meter"/)
})

test('scanner, chain, trading, and liquidity gates keep their own rules', () => {
  const report = picture({
    mimir: { HALTCHURNING: 0, HALTXMRCHAIN: 1 },
    votes: { mimirs: [{ key: 'HALTXMRCHAIN', value: 1, signer: address('a') }] }
  })
  const scanner = report.gates.find(gate => gate.key === 'HALTSCANNERXMR')
  const chain = report.gates.find(gate => gate.key === 'HALTXMRCHAIN')
  const trading = report.gates.find(gate => gate.key === 'HALTXMRTRADING')
  const pause = report.gates.find(gate => gate.key === 'PAUSELPXMR')
  const haltKeygen = report.gates.find(gate => gate.key === 'HALTMONOVAULTKEYGEN')
  assert.equal(scanner?.effective, null)
  assert.equal(scanner?.open, false)
  assert.equal(scanner?.statusLabel, 'Failing closed')
  assert.equal(scanner?.kind, 'operational')
  assert.equal(scanner?.required, 3)
  assert.equal(chain?.effective, 1)
  assert.equal(chain?.statusLabel, 'Halted')
  assert.equal(chain?.toward, 0)
  assert.equal(trading?.open, true)
  assert.equal(trading?.statusLabel, 'Not pausing')
  assert.equal(trading?.meter, null)
  assert.equal(pause?.open, true)
  assert.equal(haltKeygen?.statusLabel, 'Not halting')
  assert.match(report.stages.find(stage => stage.id === 'scan')?.detail ?? '', /HALTSCANNERXMR is missing or negative/)
  assert.match(report.stages.find(stage => stage.id === 'scan')?.detail ?? '', /0 of 3 active nodes report an XMR scanner height/)
})

test('churn countdown comes from the newest active vault plus CHURNINTERVAL', () => {
  const report = picture({
    vaults: [
      { status: 'ActiveVault', block_height: 1000, chains: ['BTC'] },
      { status: 'ActiveVault', block_height: 1004, chains: ['ETH'] },
      { status: 'InactiveVault', block_height: 9000, chains: ['BTC'] }
    ],
    lastblock: [{ chain: 'BTC', thorchain: '1040' }, { chain: 'ETH', thorchain: 1030 }]
  })
  assert.equal(report.churn.lastChurnHeight, 1004)
  assert.equal(report.churn.interval, 100)
  assert.equal(report.churn.nextHeight, 1104)
  assert.equal(report.churn.currentHeight, 1040)
  assert.equal(report.churn.blocksRemaining, 64)
  assert.equal(report.churn.etaLabel, formatRemaining(64 * 6000))
  assert.equal(report.churn.vaultReady, false)
  assert.equal(report.churn.activeVaultHasXmr, false)
  assert.equal(report.churn.migrating, false)
  assert.equal(report.churn.paused, false)
  assert.match(report.stages.find(stage => stage.id === 'vault')?.detail ?? '', /CHURNINTERVAL 100/)
  assert.match(report.stages.find(stage => stage.id === 'vault')?.detail ?? '', /xmr_active_vault_ready is false/)

  const reached = picture({ lastblock: [{ thorchain: 1200 }] })
  assert.equal(reached.churn.blocksRemaining, -100)
  assert.match(reached.stages.find(stage => stage.id === 'vault')?.detail ?? '', /has been reached by 100 blocks/)
  assert.equal(reached.churn.etaLabel, null)
})

test('an XMR observe height is counted only when it is positive', () => {
  const report = picture({
    mimir: { HALTSCANNERXMR: 0, HALTXMRCHAIN: 0, HALTCHURNING: 0 },
    nodes: [node('a', '3.22.3', 0), node('b', '3.22.3', 120), node('c', '3.22.3', 118)]
  })
  assert.equal(report.nodes.scanning, 2)
  assert.equal(report.nodes.scanHeightMin, 118)
  assert.equal(report.nodes.scanHeightMax, 120)
  assert.match(report.stages.find(stage => stage.id === 'scan')?.detail ?? '', /HALTSCANNERXMR is 0/)
  assert.match(report.stages.find(stage => stage.id === 'scan')?.detail ?? '', /from 118 to 120/)
})

test('a staged or halted pool does not open trading, and depth is the chain amount', () => {
  const staged = picture({
    pools: [{ asset: 'XMR.XMR', status: 'STAGED', balance_asset: '150000000', balance_rune: '200000000000' }],
    inbound: [{ chain: 'XMR', halted: false, address: `4${'A'.repeat(94)}` }]
  })
  assertQuiet(staged)
  assert.equal(staged.pool.listed, true)
  assert.equal(staged.pool.status, 'STAGED')
  assert.equal(staged.pool.depthAsset, formatBaseAmount('150000000'))
  assert.equal(staged.pool.depthRune, '2,000')
  assert.equal(staged.pool.inbound, 'listed')
  assert.match(staged.stages.find(stage => stage.id === 'pool')?.detail ?? '', /status is Staged/)
  assertHtmlQuiet(htmlFor(staged, 'plasma'))

  const halted = picture(
    {
      mimir: { HALTCHURNING: 0, HALTXMRCHAIN: 1 },
      pools: [{ asset: 'XMR.XMR', status: 'Available' }],
      inbound: [{ chain: 'XMR', halted: false, address: `4${'A'.repeat(94)}` }],
      env: OPEN
    }
  )
  assertQuiet(halted)
  assert.match(halted.stages.find(stage => stage.id === 'pool')?.detail ?? '', /inbound is halted/)

  const flaggedOff = picture(
    {
      mimir: { HALTCHURNING: 0, HALTXMRCHAIN: 0, HALTSCANNERXMR: 0 },
      pools: [{ asset: 'XMR.XMR', status: 'Available' }],
      inbound: [{ chain: 'XMR', halted: false }],
      env: SHUT
    }
  )
  assertQuiet(flaggedOff)
  assert.match(flaggedOff.stages.find(stage => stage.id === 'pool')?.detail ?? '', /has not enabled swaps/)
})

test('stage 5 follows the existing swap gate and the page may offer a swap', () => {
  const voters = ['a', 'b', 'c'].map(tag => ({ key: 'ENABLEMONOVAULTKEYGEN', value: 1, signer: address(tag) }))
  const report = picture(
    {
      mimir: { HALTCHURNING: 0, ENABLEMONOVAULTKEYGEN: 1, HALTSCANNERXMR: 0, HALTXMRCHAIN: 0 },
      nodes: [node('a', '3.22.3', 50), node('b', '3.22.3', 50), node('c', '3.22.3', 50)],
      votes: { mimirs: voters },
      vaults: [{ status: 'ActiveVault', block_height: 1000, chains: ['XMR'] }],
      network: { vaults_migrating: false, xmr_active_vault_ready: true, block_time_ms: 6000 },
      inbound: [{ chain: 'XMR', halted: false, address: `4${'A'.repeat(94)}` }],
      pools: [{ asset: 'XMR.XMR', status: 'Available', balance_asset: '100000000', balance_rune: '100000000' }],
      env: OPEN
    }
  )
  assert.equal(report.ok, true)
  assert.equal(report.live, true)
  assert.equal(report.badge, 'Live')
  assert.equal(report.headline, 'Monero swaps are live')
  assert.equal(report.stamp, 'live')
  assert.equal(report.privateOffer, null)
  assert.deepEqual(
    report.stages.map(stage => stage.state),
    ['done', 'done', 'done', 'done', 'done']
  )
  assert.equal(report.stages[4]?.title, 'Trading is live')
  assert.deepEqual(
    report.ctas.map(cta => cta.href),
    ['/sell-XMR-buy-BTC', '/sell-BTC-buy-XMR']
  )
  assert.equal(moneroCardModel(report, 'forest').headline, 'Swaps are live')
  const html = htmlFor(report, 'plasma')
  assert.match(html, /Monero swaps are live/)
  assert.match(html, /href="\/sell-XMR-buy-BTC"/)
  assert.match(html, /href="\/sell-BTC-buy-XMR"/)
  assert.match(html, /class="plasma"/)
  const shared = launchShareUrl(ORIGIN, report.stamp)
  assert.equal(shared, 'https://www.leprechaunswap.io/monero?s=live')
  assert.match(launchShareText(report, shared), /Monero swaps are live/)
})

test('share URLs change with the status and reject a forged stamp', () => {
  const upgrading = picture({ nodes: [node('a', '3.21.0'), node('b'), node('c')] })
  const voting = picture()
  assert.notEqual(upgrading.stamp, voting.stamp)
  assert.match(upgrading.stamp, /nodes$/)
  assert.match(voting.stamp, /-vote$/)
  assert.equal(safeLaunchStamp('live'), 'live')
  assert.equal(safeLaunchStamp('code-churn'), null)
  assert.equal(safeLaunchStamp('https://evil.example'), null)
  assert.equal(safeLaunchStamp('live&x=1'), null)
  assert.equal(launchShareUrl(ORIGIN, 'https://evil.example/phish'), `${ORIGIN}/monero`)
  assert.equal(moneroOrigin('evil.example', 'https'), ORIGIN)
  assert.equal(moneroOrigin('localhost:3000', 'http'), 'http://localhost:3000')
  assert.equal(moneroOrigin('preview.vercel.app', 'https'), 'https://preview.vercel.app')
  const hostile = picture({ pools: [{ asset: 'XMR.XMR', status: '<script>alert(1)</script>' }] })
  assert.equal(JSON.stringify(hostile).includes('<script>'), false)
  assert.match(hostile.stages.find(stage => stage.id === 'pool')?.detail ?? '', /not Staged or Available/)
  assert.equal(safeLaunchStamp(voting.stamp), voting.stamp)
})

test('the primary THORNode host falls through to Nine Realms after a timeout or error', async () => {
  const seen: string[] = []
  const fetcher = async (url: string | URL) => {
    const href = String(url)
    seen.push(href)
    if (href.includes('liquify')) throw new Error('timeout')
    return new Response(JSON.stringify({ HALTCHURNING: 0 }), { status: 200 })
  }
  const body = await readThorchain('/mimir', fetcher)
  assert.deepEqual(body, { HALTCHURNING: 0 })
  assert.match(seen[0] ?? '', /liquify/)
  assert.match(seen[1] ?? '', /ninerealms\.com\/thorchain\/mimir/)

  const errors: string[] = []
  const fallback = await readThorchain('/nodes', async url => {
    errors.push(String(url))
    return new Response('nope', { status: 502 })
  })
  assert.equal(fallback, null)
  assert.equal(errors.length, 2)
})

test('the launch read is cached for about a minute and a miss is not cached', async () => {
  clearMoneroLaunchCache()
  let calls = 0
  const read = async (path: string) => {
    calls += 1
    if (path === '/mimir') return { HALTCHURNING: 1 }
    if (path === '/inbound_addresses' || path === '/pools' || path === '/nodes' || path === '/vaults/asgard' || path === '/lastblock') return []
    if (path === '/mimir/nodes_all') return { mimirs: [] }
    if (path === '/network') return {}
    if (path === '/constants') return { int_64_values: { OperationalVotesMin: 3 } }
    return null
  }
  const first = await loadMoneroLaunch({ now: NOW, env: SHUT, read, cache: true })
  const second = await loadMoneroLaunch({ now: NOW + 59_000, env: OPEN, read, cache: true })
  assert.equal(second.stamp, first.stamp)
  assert.equal(calls, 9)
  const third = await loadMoneroLaunch({ now: NOW + 61_000, env: SHUT, read, cache: true })
  assert.equal(third.ok, true)
  assert.equal(calls, 18)
  clearMoneroLaunchCache()
  let misses = 0
  const miss = async () => {
    misses += 1
    return null
  }
  await loadMoneroLaunch({ now: NOW, env: SHUT, read: miss, cache: true })
  await loadMoneroLaunch({ now: NOW + 1_000, env: SHUT, read: miss, cache: true })
  assert.equal(misses, 18)
  clearMoneroLaunchCache()
})

test('the tracker API is cached on the CDN and a total miss is not', async () => {
  clearMoneroLaunchCache()
  const original = globalThis.fetch
  const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })
  globalThis.fetch = (async (input: RequestInfo | URL) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url
    if (url.endsWith('/mimir')) return json({ HALTSCANNERXMR: 1, HALTXMRCHAIN: 1 })
    if (url.endsWith('/mimir/nodes_all')) return json({ mimirs: [] })
    if (url.endsWith('/network')) return json({ vaults_migrating: false, xmr_active_vault_ready: false, block_time_ms: 6000 })
    if (url.endsWith('/constants')) return json({ int_64_values: { OperationalVotesMin: 3 } })
    if (url.endsWith('/lastblock')) return json([{ thorchain: 10 }])
    return json([])
  }) as typeof fetch
  try {
    const res = await moneroGet(new NextRequest('https://www.leprechaunswap.io/api/monero', { headers: { 'x-vercel-forwarded-for': '203.0.113.40' } }))
    const expected = publicCdnHeaders(CDN.moneroTracker)
    assert.equal(res.status, 200)
    assert.equal(res.headers.get('cache-control'), expected['Cache-Control'])
    assert.equal(res.headers.get('vercel-cdn-cache-control'), expected['Vercel-CDN-Cache-Control'])
    assert.match(res.headers.get('cache-control') ?? '', /s-maxage=60/)
    assert.match(res.headers.get('cache-control') ?? '', /stale-while-revalidate=180/)
    assert.match(res.headers.get('vercel-cdn-cache-control') ?? '', /s-maxage=60/)
    assert.match(res.headers.get('vercel-cdn-cache-control') ?? '', /stale-while-revalidate=180/)
    assert.equal(res.headers.get('set-cookie'), null)
    const body = (await res.json()) as LaunchReport
    assert.equal(body.ok, true)
    assert.equal(body.live, false)
    assert.equal(body.gates.find(gate => gate.key === 'HALTSCANNERXMR')?.effective, 1)
  } finally {
    globalThis.fetch = original
    clearMoneroLaunchCache()
  }

  globalThis.fetch = (async () => {
    throw new Error('down')
  }) as typeof fetch
  try {
    const res = await moneroGet(new NextRequest('https://www.leprechaunswap.io/api/monero', { headers: { 'x-vercel-forwarded-for': '203.0.113.41' } }))
    assert.equal(res.status, 200)
    assert.match(res.headers.get('cache-control') ?? '', /no-store/)
    assert.match(res.headers.get('vercel-cdn-cache-control') ?? '', /no-store/)
    const body = (await res.json()) as LaunchReport
    assert.equal(body.ok, false)
    assert.equal(body.headline, 'Status unavailable')
  } finally {
    globalThis.fetch = original
    clearMoneroLaunchCache()
  }
})

test('the page, card, nav, and markdown stay honest and wired to the gate', async () => {
  const launch = readFileSync(new URL('../src/lib/monero-launch.ts', import.meta.url), 'utf8')
  const availability = readFileSync(new URL('../src/lib/xmr-availability.ts', import.meta.url), 'utf8')
  const thorBase = (source: string) => source.match(/const THORNODE = '([^']+)'/)?.[1]
  assert.match(launch, /xmrSwapsOffered\(/)
  assert.match(launch, /readXmrPool\(/)
  assert.match(launch, /readXmrFlag\(/)
  assert.match(launch, /TTL_MS = 60_000/)
  assert.match(launch, /ninerealms\.com/)
  const launchBase = thorBase(launch)
  assert.equal(typeof launchBase, 'string')
  assert.equal(launchBase, thorBase(availability))

  const page = readFileSync(new URL('../src/app/monero/page.tsx', import.meta.url), 'utf8')
  const tracker = readFileSync(new URL('../src/components/monero/launch-tracker.tsx', import.meta.url), 'utf8')
  const live = readFileSync(new URL('../src/components/monero/launch-live.tsx', import.meta.url), 'utf8')
  const card = readFileSync(new URL('../src/lib/monero-card.tsx', import.meta.url), 'utf8')
  const route = readFileSync(new URL('../src/app/monero/card/route.tsx', import.meta.url), 'utf8')
  const api = readFileSync(new URL('../src/app/api/monero/route.ts', import.meta.url), 'utf8')
  assert.match(page, /<Footer/)
  assert.match(page, /summary_large_image/)
  assert.match(page, /width: 1200/)
  assert.match(page, /height: 630/)
  assert.match(page, /launchShareUrl/)
  assert.match(page, /\/nojs\/monero/)
  assert.match(page, /LaunchLive/)
  assert.doesNotMatch(page, /type="email"|newsletter/i)
  assert.doesNotMatch(tracker, /sell-XMR|type="email"|newsletter/i)
  assert.match(tracker, /report\.ctas\.map/)
  assert.match(tracker, /role="meter"/)
  assert.match(tracker, /ENABLEMONOVAULTKEYGEN/)
  assert.match(live, /visibilityState === 'hidden'/)
  assert.match(live, /\/api\/monero/)
  assert.match(live, /60_000/)
  assert.doesNotMatch(live, /kyc\.rip|analytics|gtag|plausible/i)
  assert.match(api, /CDN\.moneroTracker/)
  assert.match(api, /NO_STORE_HEADERS/)
  assert.match(card, /public\/logo\.png/)
  assert.match(card, /public\/monero-symbol\.png/)
  assert.match(card, /CARD_WIDTH = 1200/)
  assert.match(card, /CARD_HEIGHT = 630/)
  assert.match(card, /#06110d/)
  assert.match(card, /#100c09/)
  assert.match(route, /theme/)
  assert.equal(corpForPath('/monero/card', false), 'cross-origin')
  assert.equal(corpForPath('/monero', false), 'same-origin')
  assert.equal(CDN.moneroTracker.sMaxAge, 60)
  assert.equal(CDN.moneroTracker.swr, 180)

  const robots = readFileSync(new URL('../src/app/robots.ts', import.meta.url), 'utf8')
  const sitemap = readFileSync(new URL('../src/app/sitemap.ts', import.meta.url), 'utf8')
  const footer = readFileSync(new URL('../src/components/footer/footer.tsx', import.meta.url), 'utf8')
  const menu = readFileSync(new URL('../src/components/global-menu/global-menu.tsx', import.meta.url), 'utf8')
  assert.match(robots, /\/monero\/card/)
  assert.match(sitemap, /\/monero/)
  assert.match(footer, /href: '\/monero'/)
  assert.match(footer, /Powered by/)
  assert.match(menu, /href: '\/monero'/)

  const { markdownForPage } = await import('../src/lib/agent/markdown-pages.ts')
  const md = await markdownForPage('/monero')
  assert.ok(md)
  assert.match(md!, /no launch date/i)
  assert.match(md!, /status unavailable/i)
  assert.match(md!, /\/nojs\/monero/)
  assert.match(md!, /ENABLEMONOVAULTKEYGEN/)
  assert.doesNotMatch(md!, /Monero swaps are live/)

  const limited = renderMoneroDocument({
    theme: 'forest',
    report: assessMoneroLaunch({ now: NOW, env: SHUT }),
    shareUrl: launchShareUrl(ORIGIN, 'unavailable'),
    intentUrl: 'https://x.com/intent/post?text=wait',
    cardUrl: launchCardPath(ORIGIN, 'unavailable', 'forest'),
    notice: 'Too many requests. Wait a moment and reload.'
  })
  assertHtmlQuiet(limited)
  assert.match(limited, /Too many requests/)
  assert.doesNotMatch(limited, /THORNode did not answer/)
})
