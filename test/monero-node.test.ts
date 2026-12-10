import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { markdownForPage } from '../src/lib/agent/markdown-pages.ts'
import { moneroNodeLogo } from '../src/lib/monero-node-logo.ts'
import {
  MONERO_FAIL_HOME,
  MONERO_NODE_LOGO_PNG,
  MONERO_NODE_LOGO_WEBP,
  MONERO_NODE_NAME,
  MONERO_NODE_ONION,
  MONERO_NODE_RPC_PORT,
  formatCheckedAt,
  formatNodeHeight,
  isMoneroNodeOnion,
  loadMoneroNodeStatus,
  moneroNodeCli,
  moneroNodeRpcAddress,
  moneroNodeStatusUrl,
  parseMoneroFailPage,
  statusFromNode
} from '../src/lib/monero-node.ts'
import { renderNodeDocument } from '../src/lib/nojs/node-view.ts'

const ROOT = new URL('..', import.meta.url)

function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    if (name === 'node_modules' || name === '.git') continue
    const path = join(dir, name)
    if (statSync(path).isDirectory()) walk(path, out)
    else out.push(path)
  }
  return out
}

function nodeBody(url: string, available = true, height: number | null = 3824481, checked: string | null = '2026-12-10T00:00:05.106106') {
  return {
    url,
    available,
    last_height: height,
    datetime_checked: checked
  }
}

function page(nodes: unknown[], pages = 1, index = 1) {
  return { total: nodes.length, page: index, per_page: 100, pages, nodes }
}

test('the onion address is one constant', () => {
  assert.equal(isMoneroNodeOnion(MONERO_NODE_ONION), true)
  assert.equal(isMoneroNodeOnion('PLACEHOLDER.onion'), false)
  assert.equal(moneroNodeRpcAddress(), `${MONERO_NODE_ONION}:${MONERO_NODE_RPC_PORT}`)
  assert.equal(MONERO_NODE_RPC_PORT, 18089)
  assert.equal(moneroNodeStatusUrl(), `http://${MONERO_NODE_ONION}/`)
  assert.equal(moneroNodeCli(), `monero-wallet-cli --daemon-address ${MONERO_NODE_ONION}:18089 --proxy 127.0.0.1:9050`)
  const hits = walk(new URL('./src', ROOT).pathname).filter(path => readFileSync(path, 'utf8').includes(MONERO_NODE_ONION))
  assert.deepEqual(
    hits.map(path => path.slice(path.indexOf('/src/'))),
    ['/src/lib/monero-node.ts']
  )
})

test('the public name is Leprechaun Monero Node', () => {
  assert.equal(MONERO_NODE_NAME, 'Leprechaun Monero Node')
  const messages = JSON.parse(readFileSync(new URL('./src/i18n/messages/en.json', ROOT), 'utf8'))
  assert.equal(messages.menu.moneroNode, MONERO_NODE_NAME)
  assert.equal(messages.menu.node, 'Leprechaun Node')
  assert.equal(messages.footer.moneroNode, MONERO_NODE_NAME)
  const menu = readFileSync(new URL('./src/components/global-menu/global-menu.tsx', ROOT), 'utf8')
  const footer = readFileSync(new URL('./src/components/footer/footer.tsx', ROOT), 'utf8')
  const sitemap = readFileSync(new URL('./src/app/sitemap.ts', ROOT), 'utf8')
  assert.match(menu, /t\('node'\)[\s\S]{0,160}href: '\/node'/)
  assert.match(menu, /imageSrc: MONERO_NODE_LOGO_WEBP, imageFallback: MONERO_NODE_LOGO_PNG, href: '\/node'/)
  assert.match(menu, /imageSrc: '\/monero-symbol\.svg', framed: true, href: '\/monero'/)
  assert.match(footer, /href: '\/node', label: t\('moneroNode'\)/)
  assert.match(sitemap, /\/node/)
  const page = readFileSync(new URL('./src/app/node/page.tsx', ROOT), 'utf8')
  const panel = readFileSync(new URL('./src/components/monero/node-panel.tsx', ROOT), 'utf8')
  assert.match(page, /MONERO_NODE_NAME/)
  assert.match(panel, /MONERO_NODE_NAME/)
  assert.equal(page.toLowerCase().includes('audit'), false)
  assert.equal(panel.toLowerCase().includes('audit'), false)
})

test('the logo slot is a named public path and needs both files', () => {
  assert.equal(MONERO_NODE_LOGO_WEBP, '/node/leprechaun-node.webp')
  assert.equal(MONERO_NODE_LOGO_PNG, '/node/leprechaun-node.png')
  assert.deepEqual(moneroNodeLogo(), { webp: MONERO_NODE_LOGO_WEBP, png: MONERO_NODE_LOGO_PNG })
  const empty = mkdtempSync(join(tmpdir(), 'node-logo-'))
  assert.equal(moneroNodeLogo(empty), null)
  const root = mkdtempSync(join(tmpdir(), 'node-logo-'))
  const dir = join(root, 'public', 'node')
  mkdir(dir)
  writeFileSync(join(dir, 'leprechaun-node.webp'), 'webp')
  assert.equal(moneroNodeLogo(root), null)
  writeFileSync(join(dir, 'leprechaun-node.png'), 'png')
  assert.deepEqual(moneroNodeLogo(root), { webp: MONERO_NODE_LOGO_WEBP, png: MONERO_NODE_LOGO_PNG })
})

function mkdir(dir: string) {
  mkdirSync(dir, { recursive: true })
}

test('monero.fail rows match this onion on port 18089 only', () => {
  const hit = statusFromNode(nodeBody(`http://${MONERO_NODE_ONION}:18089`), MONERO_NODE_ONION, 18089)
  assert.equal(hit?.online, true)
  assert.equal(hit?.height, 3824481)
  assert.equal(hit?.checkedAt, '2026-12-10T00:00:05.106Z')
  assert.equal(formatCheckedAt(hit?.checkedAt ?? null), '10 Dec 2026, 00:00 UTC')
  assert.equal(formatNodeHeight(3824481), '3,824,481')
  assert.equal(formatNodeHeight(null), '—')
  assert.equal(statusFromNode(nodeBody(`http://${MONERO_NODE_ONION}:18081`), MONERO_NODE_ONION, 18089), null)
  assert.equal(statusFromNode(nodeBody('http://not-this.onion:18089'), MONERO_NODE_ONION, 18089), null)
  assert.equal(statusFromNode({ url: 'javascript:alert(1)', available: true }, MONERO_NODE_ONION, 18089), null)
  assert.equal(statusFromNode(nodeBody(`http://${MONERO_NODE_ONION}:18089`, false, 12, null), MONERO_NODE_ONION, 18089)?.online, false)
  const parsed = parseMoneroFailPage(
    page([nodeBody('http://other.onion:18089'), nodeBody(`https://${MONERO_NODE_ONION}:18089`, false, 9, '2026-12-10T01:02:03Z')], 3),
    MONERO_NODE_ONION,
    18089
  )
  assert.equal(parsed.pages, 3)
  assert.equal(parsed.status?.online, false)
  assert.equal(parsed.status?.height, 9)
  assert.equal(parseMoneroFailPage({ nodes: 'nope' }, MONERO_NODE_ONION, 18089).status, null)
})

test('live status is fetched from monero.fail, cached, and never calls the onion', async () => {
  const calls: string[] = []
  const fetchImpl = async (url: string) => {
    calls.push(url)
    const index = calls.length
    if (index === 1) {
      return Response.json(page([nodeBody('http://zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzz.onion:18089')], 2))
    }
    return Response.json(page([nodeBody(`http://${MONERO_NODE_ONION}:18089`, true, 42, '2026-12-10T03:04:05Z')], 2, 2))
  }
  const cache = { current: null }
  const first = await loadMoneroNodeStatus({ fetchImpl, now: 1_000, cache })
  const second = await loadMoneroNodeStatus({ fetchImpl, now: 1_000 + 4 * 60 * 1000, cache })
  assert.equal(first?.online, true)
  assert.equal(first?.height, 42)
  assert.equal(second?.height, 42)
  assert.equal(calls.length, 2)
  assert.equal(calls[0].includes(MONERO_NODE_ONION), false)
  assert.equal(calls[0].startsWith('https://monero.fail/api/v1/nodes/?'), true)
  assert.match(calls[0], /type=onion/)
  assert.match(calls[0], /page=1/)
  assert.match(calls[1], /page=2/)
  await loadMoneroNodeStatus({ fetchImpl, now: 1_000 + 5 * 60 * 1000, cache })
  assert.equal(calls.length, 3)

  const missed = { current: null }
  const absent = await loadMoneroNodeStatus({
    fetchImpl: async () => Response.json(page([nodeBody('http://zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzz.onion:18089')])),
    now: 50,
    cache: missed
  })
  assert.equal(absent, null)

  let failedCalls = 0
  const failed = await loadMoneroNodeStatus({
    fetchImpl: async () => {
      failedCalls += 1
      return new Response('nope', { status: 503 })
    },
    now: 10,
    cache: { current: null }
  })
  assert.equal(failed, null)
  assert.equal(failedCalls, 1)

  let skipped = 0
  const blocked = await loadMoneroNodeStatus({
    onion: 'PLACEHOLDER.onion',
    fetchImpl: async () => {
      skipped += 1
      return Response.json(page([]))
    },
    cache: { current: null }
  })
  assert.equal(blocked, null)
  assert.equal(skipped, 0)
})

test('the no-JavaScript page carries the instructions and does not offer a swap', () => {
  const html = renderNodeDocument({
    theme: 'plasma',
    status: { online: true, height: 100, checkedAt: '2026-12-10T00:00:05.106Z' }
  })
  assert.match(html, /class="plasma"/)
  assert.equal(html.includes(MONERO_NODE_NAME), true)
  assert.equal(html.includes(MONERO_NODE_ONION), true)
  assert.match(html, /18089/)
  assert.match(html, /127\.0\.0\.1:9050/)
  assert.match(html, /127\.0\.0\.1:9150/)
  assert.match(html, /monero-wallet-cli/)
  assert.match(html, /Feather Wallet/)
  assert.match(html, /Settings, then Node, then Remote node/)
  assert.match(html, /restricted RPC/)
  assert.match(html, /cannot spend your funds/)
  assert.match(html, /Running your own node is best/)
  assert.equal(html.includes(`http://${MONERO_NODE_ONION}/`), true)
  assert.equal(html.includes(MONERO_FAIL_HOME), true)
  assert.match(html, /Online/)
  assert.match(html, /100/)
  assert.match(html, /Powered by/)
  assert.match(html, /THORChain/)
  assert.match(html, /does not swap Monero/)
  assert.match(html, /not live/)
  assert.equal(html.includes('<script'), false)
  assert.equal(html.toLowerCase().includes('audit'), false)
  assert.equal(html.includes('tor-onion-logo'), false)
  assert.equal(/swaps are live/i.test(html), false)

  const down = renderNodeDocument({ theme: 'forest', status: null, notice: 'Too many requests. Wait a moment and reload.' })
  assert.match(down, /class="dark"/)
  assert.match(down, /Status unavailable/)
  assert.match(down, /Too many requests/)
  assert.match(down, /leprechaun-node\.webp/)
  assert.match(down, /leprechaun-node\.png/)
  assert.match(down, /LEPRECHAUN NODE/)
})

test('the page does not fetch monero.fail from the browser', () => {
  const copy = readFileSync(new URL('./src/components/monero/copy-text.tsx', ROOT), 'utf8')
  const panel = readFileSync(new URL('./src/components/monero/node-panel.tsx', ROOT), 'utf8')
  const headers = readFileSync(new URL('./src/lib/security-headers.ts', ROOT), 'utf8')
  assert.equal(copy.includes('fetch('), false)
  assert.equal(copy.includes('monero.fail'), false)
  assert.equal(panel.includes("'use client'"), false)
  assert.match(panel, /MONERO_NODE_LOGO_WEBP|logo\.webp/)
  assert.match(panel, /className="node-mark"/)
  const css = readFileSync(new URL('./src/app/globals.css', ROOT), 'utf8')
  const nojs = readFileSync(new URL('./src/lib/nojs/html.ts', ROOT), 'utf8')
  const markRule = css.slice(css.indexOf('.node-mark {'), css.indexOf('.xmr-kicker'))
  assert.equal(markRule.includes('object-fit: contain'), true)
  assert.equal(markRule.includes('object-position: center'), true)
  assert.equal(markRule.includes('object-position: top'), false)
  assert.match(nojs, /\.node-head img[\s\S]*object-fit: contain; object-position: center;/)
  assert.match(headers, /connect-src 'self' https: wss:/)
  assert.equal(headers.toLowerCase().includes('audit'), false)
})

test('markdown twin names the node and the no-JavaScript page', async () => {
  const md = await markdownForPage('/node')
  assert.match(md!, new RegExp(MONERO_NODE_NAME))
  assert.match(md!, /\/nojs\/node/)
  assert.match(md!, /18089/)
  assert.match(md!, /does not swap Monero/)
  assert.equal(md!.toLowerCase().includes('audit'), false)
})
