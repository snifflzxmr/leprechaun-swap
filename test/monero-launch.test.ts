import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { corpForPath } from '../src/lib/security-headers.ts'
import {
  assessMoneroLaunch,
  clearMoneroLaunchCache,
  CODE_SHIPPED_AT,
  CODE_VERSION,
  daysSinceShipped,
  launchCardPath,
  launchShareText,
  launchShareUrl,
  loadMoneroLaunch,
  moneroCardModel,
  moneroOrigin,
  safeLaunchStamp,
  type LaunchReport
} from '../src/lib/monero-launch.ts'
import { renderMoneroDocument } from '../src/lib/nojs/monero-view.ts'

const NOW = Date.parse('2026-12-09T04:33:00.000Z')
const ORIGIN = 'https://www.leprechaunswap.io'
const LIVE_PHRASES = ['Monero swaps are live', 'Swaps are live', 'Trading is live', 'Swap XMR', 'Receive XMR']

const OPEN = { XMR_SWAPS_ENABLED: 'true' }
const SHUT = { XMR_SWAPS_ENABLED: 'false' }

function assess(
  mimir: unknown,
  inbound: unknown,
  pools: unknown,
  env: Record<string, string | undefined> = SHUT
): LaunchReport {
  return assessMoneroLaunch({ mimir, inbound, pools, now: NOW, env })
}

function reader(map: Record<string, unknown | null>) {
  const seen: string[] = []
  const read = async (path: string) => {
    seen.push(path)
    return path in map ? map[path]! : null
  }
  return { read, seen }
}

async function load(map: Record<string, unknown | null>, env: Record<string, string | undefined> = SHUT) {
  const { read, seen } = reader(map)
  const report = await loadMoneroLaunch({ now: NOW, env, read, cache: false })
  return { report, seen }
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
  assert.equal(daysSinceShipped(NOW), 36)
  assert.equal(daysSinceShipped(Date.parse(CODE_SHIPPED_AT)), 0)
  assert.equal(daysSinceShipped(Date.parse(CODE_SHIPPED_AT) - 86_400_000), 0)
  const report = assess({ HALTCHURNING: 1 }, [], [])
  assert.match(report.daysLabel, /36 days since the v3\.21\.1 code shipped/)
  assert.equal(report.daysNote, 'This count is not a launch date.')
  assert.match(report.checkedLabel, /Last checked 2026-12-09 04:33 UTC/)
})

test('a failed THORNode read is status unavailable and still shows the shipped code', async () => {
  const failed = await load({ '/mimir': null, '/inbound_addresses': null, '/pools': null })
  assert.deepEqual(failed.seen.sort(), ['/inbound_addresses', '/mimir', '/pools'])
  assert.equal(failed.report.ok, false)
  assert.equal(failed.report.live, false)
  assert.equal(failed.report.headline, 'Status unavailable')
  assert.equal(failed.report.stamp, 'unavailable')
  assert.equal(failed.report.badge, null)
  assert.deepEqual(failed.report.ctas, [])
  assert.equal(failed.report.stages[0]?.state, 'done')
  assert.equal(failed.report.stages[0]?.title, 'Code shipped')
  assert.deepEqual(
    failed.report.stages.slice(1).map(stage => stage.state),
    ['unknown', 'unknown', 'unknown', 'unknown']
  )
  const partial = assess({ HALTCHURNING: 0 }, null, [])
  assert.equal(partial.ok, false)
  assert.equal(partial.stamp, 'unavailable')
  assert.equal(partial.stages[2]?.state, 'unknown')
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
  const html = htmlFor(failed.report)
  assertHtmlQuiet(html)
  assert.match(html, /Status unavailable/)
  assert.match(html, /THORNode did not answer/)
})

test('stage 2 stays current while HALTCHURNING is nonzero', async () => {
  for (const halt of [1, 2, -1, '1']) {
    const { report } = await load({ '/mimir': { HALTCHURNING: halt }, '/inbound_addresses': [], '/pools': [] }, OPEN)
    assertQuiet(report)
    assert.equal(report.stamp, 'code-churn')
    assert.equal(report.stages[1]?.state, 'current')
    assert.match(report.stages[1]?.detail ?? '', /HALTCHURNING/)
    assert.equal(report.stages[2]?.state, 'waiting')
    assertHtmlQuiet(htmlFor(report))
  }
})

test('stage 2 is done when churning is clear, and stage 3 waits for an XMR inbound address', async () => {
  for (const mimir of [{ HALTCHURNING: 0 }, { HALTCHURNING: '0' }, {}]) {
    const { report } = await load({ '/mimir': mimir, '/inbound_addresses': [{ chain: 'BTC', halted: false }], '/pools': [] })
    assertQuiet(report)
    assert.equal(report.stamp, 'code.churn-vault')
    assert.equal(report.stages[1]?.state, 'done')
    assert.equal(report.stages[2]?.state, 'current')
    assert.match(report.stages[2]?.detail ?? '', /not in the inbound address list/)
    assertHtmlQuiet(htmlFor(report, 'plasma'))
    assert.match(htmlFor(report, 'plasma'), /class="plasma"/)
  }
})

test('stage 3 is done when XMR is on inbound addresses, and stage 4 waits for a pool', async () => {
  const { report } = await load({
    '/mimir': { HALTCHURNING: 0 },
    '/inbound_addresses': [{ chain: 'xmr', halted: false, address: '4' }],
    '/pools': [{ asset: 'BTC.BTC', status: 'Available' }]
  })
  assertQuiet(report)
  assert.equal(report.stamp, 'code.churn.vault-pool')
  assert.equal(report.stages[2]?.state, 'done')
  assert.match(report.stages[2]?.detail ?? '', /listed in THORChain inbound addresses/)
  assert.equal(report.stages[3]?.state, 'current')
  assert.match(report.stages[3]?.detail ?? '', /No XMR\.XMR pool/)
  assertHtmlQuiet(htmlFor(report))
})

test('a Staged XMR.XMR pool completes the test-pool step and does not open trading', async () => {
  const { report } = await load(
    {
      '/mimir': { HALTCHURNING: 0 },
      '/inbound_addresses': [{ chain: 'XMR', halted: false }],
      '/pools': { pools: [{ asset: 'XMR.XMR', status: 'STAGED' }] }
    },
    OPEN
  )
  assertQuiet(report)
  assert.equal(report.stamp, 'code.churn.vault.staged-staged')
  assert.equal(report.stages[3]?.state, 'done')
  assert.match(report.stages[3]?.detail ?? '', /status is Staged/)
  assert.equal(report.stages[4]?.state, 'current')
  assert.equal(report.stages[4]?.title, 'Trading opens')
  assertHtmlQuiet(htmlFor(report))
})

test('an Available pool stays closed when the site switch is off or inbound is halted', async () => {
  const base = {
    '/mimir': { HALTCHURNING: 0 },
    '/pools': [{ asset: 'XMR.XMR', status: 'Available' }]
  }
  const flaggedOff = await load({ ...base, '/inbound_addresses': [{ chain: 'XMR', halted: false }] }, SHUT)
  assertQuiet(flaggedOff.report)
  assert.equal(flaggedOff.report.stamp, 'code.churn.vault.staged-flag')
  assert.match(flaggedOff.report.stages[4]?.detail ?? '', /has not enabled swaps/)
  assertHtmlQuiet(htmlFor(flaggedOff.report))

  const halted = await load({ ...base, '/inbound_addresses': [{ chain: 'XMR', halted: 'true' }] }, OPEN)
  assertQuiet(halted.report)
  assert.equal(halted.report.stamp, 'code.churn.vault.staged-halted')
  assert.match(halted.report.stages[4]?.detail ?? '', /inbound is halted/)

  const mimirHalt = await load(
    {
      '/mimir': { HALTCHURNING: 0, HALTXMRCHAIN: 1 },
      '/inbound_addresses': [{ chain: 'XMR', halted: false }],
      '/pools': [{ asset: 'XMR.XMR', status: 'Available' }]
    },
    OPEN
  )
  assertQuiet(mimirHalt.report)
  assert.equal(mimirHalt.report.stamp, 'code.churn.vault.staged-halted')
  assertHtmlQuiet(htmlFor(mimirHalt.report, 'forest'))
  assert.match(htmlFor(mimirHalt.report), /class="dark"/)
})

test('stage 5 follows the existing swap gate and the page may offer a swap', async () => {
  const { report, seen } = await load(
    {
      '/mimir': { HALTCHURNING: 0 },
      '/inbound_addresses': [{ chain: 'XMR', halted: false }],
      '/pools': [{ asset: 'XMR.XMR', status: 'Available' }]
    },
    OPEN
  )
  assert.deepEqual(seen.sort(), ['/inbound_addresses', '/mimir', '/pools'])
  assert.equal(report.ok, true)
  assert.equal(report.live, true)
  assert.equal(report.badge, 'Live')
  assert.equal(report.headline, 'Monero swaps are live')
  assert.equal(report.stamp, 'live')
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
  assert.equal(moneroCardModel(report, 'plasma').headline, 'Swaps are live')
  assert.equal(moneroCardModel(report, 'plasma').note, 'Trading is open on this site.')
  const html = htmlFor(report, 'plasma')
  assert.match(html, /Monero swaps are live/)
  assert.match(html, /href="\/sell-XMR-buy-BTC"/)
  assert.match(html, /href="\/sell-BTC-buy-XMR"/)
  assert.match(html, />Swap XMR</)
  assert.match(html, /Powered by/)
  assert.match(html, /class="plasma"/)
  assert.match(html, /\/monero\/card\?theme=plasma&amp;v=live/)
  const shared = launchShareUrl(ORIGIN, report.stamp)
  assert.equal(shared, 'https://www.leprechaunswap.io/monero?s=live')
  assert.match(launchShareText(report, shared), /Monero swaps are live/)
  assert.match(launchShareText(report, shared), /\/monero\?s=live/)
})

test('share URLs change with the status and reject a forged stamp', () => {
  const paused = assess({ HALTCHURNING: 1 }, [], [])
  const vault = assess({ HALTCHURNING: 0 }, [{ chain: 'XMR', halted: false }], [])
  assert.notEqual(launchShareUrl(ORIGIN, paused.stamp), launchShareUrl(ORIGIN, vault.stamp))
  assert.notEqual(launchCardPath(ORIGIN, paused.stamp, 'forest'), launchCardPath(ORIGIN, vault.stamp, 'forest'))
  assert.match(launchCardPath(ORIGIN, vault.stamp, 'plasma'), /theme=plasma/)
  assert.match(launchCardPath(ORIGIN, vault.stamp, 'plasma'), /v=code/)
  assert.equal(safeLaunchStamp('live'), 'live')
  assert.equal(safeLaunchStamp('https://evil.example'), null)
  assert.equal(safeLaunchStamp('live&x=1'), null)
  assert.equal(launchShareUrl(ORIGIN, 'https://evil.example/phish'), `${ORIGIN}/monero`)
  assert.equal(moneroOrigin('evil.example', 'https'), ORIGIN)
  assert.equal(moneroOrigin('localhost:3000', 'http'), 'http://localhost:3000')
  assert.equal(moneroOrigin('preview.vercel.app', 'https'), 'https://preview.vercel.app')
  const odd = assess({ HALTCHURNING: 1 }, [{ chain: 'XMR', halted: false }], [{ asset: 'XMR.XMR', status: 'Staged' }])
  assert.equal(odd.stamp, 'code.vault.staged-churn')
  assert.equal(safeLaunchStamp(odd.stamp), odd.stamp)
  const hostile = assess({}, [{ chain: 'XMR', halted: false }], [{ asset: 'XMR.XMR', status: '<script>alert(1)</script>' }])
  assert.equal(JSON.stringify(hostile).includes('<script>'), false)
  assert.match(hostile.stages[3]?.detail ?? '', /not Staged or Available/)
})

test('the launch read is cached for about a minute', async () => {
  clearMoneroLaunchCache()
  let calls = 0
  const read = async (path: string) => {
    calls += 1
    if (path === '/mimir') return { HALTCHURNING: 1 }
    if (path === '/inbound_addresses' || path === '/pools') return []
    return null
  }
  const first = await loadMoneroLaunch({ now: NOW, env: SHUT, read, cache: true })
  const second = await loadMoneroLaunch({ now: NOW + 59_000, env: OPEN, read, cache: true })
  assert.equal(second.stamp, first.stamp)
  assert.equal(calls, 3)
  const third = await loadMoneroLaunch({ now: NOW + 61_000, env: SHUT, read, cache: true })
  assert.equal(third.ok, true)
  assert.equal(calls, 6)
  clearMoneroLaunchCache()
})

test('the page, card, nav, and markdown stay honest and wired to the gate', async () => {
  const launch = readFileSync(new URL('../src/lib/monero-launch.ts', import.meta.url), 'utf8')
  const availability = readFileSync(new URL('../src/lib/xmr-availability.ts', import.meta.url), 'utf8')
  const thorBase = (source: string) => source.match(/const THORNODE = '([^']+)'/)?.[1]
  assert.match(launch, /xmrSwapsOffered\(/)
  assert.match(launch, /readXmrPool\(/)
  assert.match(launch, /readXmrFlag\(/)
  assert.match(launch, /TTL_MS = 60_000/)
  const launchBase = thorBase(launch)
  assert.equal(typeof launchBase, 'string')
  assert.equal(launchBase, thorBase(availability))

  const page = readFileSync(new URL('../src/app/monero/page.tsx', import.meta.url), 'utf8')
  const tracker = readFileSync(new URL('../src/components/monero/launch-tracker.tsx', import.meta.url), 'utf8')
  const card = readFileSync(new URL('../src/lib/monero-card.tsx', import.meta.url), 'utf8')
  const route = readFileSync(new URL('../src/app/monero/card/route.tsx', import.meta.url), 'utf8')
  assert.match(page, /<Footer/)
  assert.match(page, /summary_large_image/)
  assert.match(page, /width: 1200/)
  assert.match(page, /height: 630/)
  assert.match(page, /launchShareUrl/)
  assert.match(page, /\/nojs\/monero/)
  assert.doesNotMatch(page, /type="email"|newsletter/i)
  assert.doesNotMatch(tracker, /sell-XMR|type="email"|newsletter/i)
  assert.match(tracker, /report\.ctas\.map/)
  assert.match(card, /public\/logo\.png/)
  assert.match(card, /public\/monero-symbol\.png/)
  assert.match(card, /CARD_WIDTH = 1200/)
  assert.match(card, /CARD_HEIGHT = 630/)
  assert.match(card, /#06110d/)
  assert.match(card, /#100c09/)
  assert.match(route, /theme/)
  assert.equal(corpForPath('/monero/card', false), 'cross-origin')
  assert.equal(corpForPath('/monero', false), 'same-origin')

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
  assert.doesNotMatch(md!, /Monero swaps are live/)

  const limited = renderMoneroDocument({
    theme: 'forest',
    report: assess(null, null, null),
    shareUrl: launchShareUrl(ORIGIN, 'unavailable'),
    intentUrl: 'https://x.com/intent/post?text=wait',
    cardUrl: launchCardPath(ORIGIN, 'unavailable', 'forest'),
    notice: 'Too many requests. Wait a moment and reload.'
  })
  assertHtmlQuiet(limited)
  assert.match(limited, /Too many requests/)
  assert.doesNotMatch(limited, /THORNode did not answer/)
})
