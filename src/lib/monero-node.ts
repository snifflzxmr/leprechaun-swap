// Leprechaun Monero Node. The onion address lives on this one line so a
// replacement is a one-line change. The page, the no-JavaScript page, and the
// markdown twin all read it from here.

export const MONERO_NODE_ONION = 't26mmhgdixsjxtsivsbyn2v67jdkh65dgfcbokquhco45rxudndv6myd.onion'

export const MONERO_NODE_NAME = 'Leprechaun Monero Node'

export const MONERO_NODE_RPC_PORT = 18089

export const MONERO_FAIL_HOME = 'https://monero.fail'

// Logo slot for the mascot hugging a purple onion, wordmark LEPRECHAUN NODE.
// Drop a 512px WebP and a PNG fallback at these public paths. The page shows
// them when both files are present.
export const MONERO_NODE_LOGO_WEBP = '/node/leprechaun-node.webp'
export const MONERO_NODE_LOGO_PNG = '/node/leprechaun-node.png'
export const MONERO_NODE_LOGO_ALT = 'Leprechaun mascot hugging a purple onion. Wordmark: LEPRECHAUN NODE.'

const MONERO_FAIL_NODES = 'https://monero.fail/api/v1/nodes/'

const STATUS_TTL_MS = 5 * 60 * 1000
const MAX_PAGES = 5
const PER_PAGE = 100

export type MoneroNodeStatus = {
  online: boolean
  height: number | null
  checkedAt: string | null
}

type CacheEntry = { at: number; value: MoneroNodeStatus | null }

type FetchLike = (url: string, init?: RequestInit) => Promise<Response>

export type LoadMoneroNodeStatusOptions = {
  fetchImpl?: FetchLike
  now?: number
  cache?: { current: CacheEntry | null }
  onion?: string
  port?: number
}

const memory: { current: CacheEntry | null } = { current: null }

const ONION_V3 = /^[a-z2-7]{56}\.onion$/

export function isMoneroNodeOnion(value: string): boolean {
  return ONION_V3.test(value)
}

export function moneroNodeRpcAddress(onion = MONERO_NODE_ONION, port = MONERO_NODE_RPC_PORT): string {
  return `${onion}:${port}`
}

export function moneroNodeStatusUrl(onion = MONERO_NODE_ONION): string {
  return `http://${onion}/`
}

export function moneroNodeCli(onion = MONERO_NODE_ONION, port = MONERO_NODE_RPC_PORT): string {
  return `monero-wallet-cli --daemon-address ${onion}:${port} --proxy 127.0.0.1:9050`
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

export function formatCheckedAt(iso: string | null): string {
  if (!iso) return '—'
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return '—'
  const pad = (value: number) => String(value).padStart(2, '0')
  return `${date.getUTCDate()} ${MONTHS[date.getUTCMonth()]} ${date.getUTCFullYear()}, ${pad(date.getUTCHours())}:${pad(date.getUTCMinutes())} UTC`
}

export function formatNodeHeight(height: number | null): string {
  if (height == null) return '—'
  return height.toLocaleString('en-US')
}

function asRecord(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null
  return value as Record<string, unknown>
}

function checkedIso(value: unknown): string | null {
  if (typeof value !== 'string' || value.length === 0 || value.length > 40) return null
  const trimmed = value.trim()
  const zoned = /(?:Z|[+-]\d{2}:\d{2})$/.test(trimmed) ? trimmed : `${trimmed}Z`
  const date = new Date(zoned)
  if (Number.isNaN(date.getTime())) return null
  return date.toISOString()
}

export function statusFromNode(node: unknown, onion: string, port: number): MoneroNodeStatus | null {
  const record = asRecord(node)
  if (!record || typeof record.url !== 'string' || typeof record.available !== 'boolean') return null
  let hostname = ''
  let nodePort = ''
  try {
    const url = new URL(record.url)
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return null
    hostname = url.hostname.toLowerCase()
    nodePort = url.port
  } catch {
    return null
  }
  if (hostname !== onion.toLowerCase() || nodePort !== String(port)) return null
  const height =
    typeof record.last_height === 'number' && Number.isSafeInteger(record.last_height) && record.last_height >= 0
      ? record.last_height
      : null
  return { online: record.available, height, checkedAt: checkedIso(record.datetime_checked) }
}

export function parseMoneroFailPage(
  body: unknown,
  onion: string,
  port: number
): { status: MoneroNodeStatus | null; pages: number } {
  const record = asRecord(body)
  if (!record) return { status: null, pages: 1 }
  const pages =
    typeof record.pages === 'number' && Number.isFinite(record.pages) && record.pages >= 1 ? Math.floor(record.pages) : 1
  const nodes = Array.isArray(record.nodes) ? record.nodes : []
  for (const node of nodes) {
    const status = statusFromNode(node, onion, port)
    if (status) return { status, pages }
  }
  return { status: null, pages }
}

function nodesUrl(page: number): string {
  const url = new URL(MONERO_FAIL_NODES)
  url.searchParams.set('crypto', 'monero')
  url.searchParams.set('network', 'mainnet')
  url.searchParams.set('type', 'onion')
  url.searchParams.set('healthy', 'all')
  url.searchParams.set('per_page', String(PER_PAGE))
  url.searchParams.set('page', String(page))
  return url.toString()
}

async function queryMoneroFail(fetchImpl: FetchLike, onion: string, port: number): Promise<MoneroNodeStatus | null> {
  for (let page = 1; page <= MAX_PAGES; page += 1) {
    let response: Response
    try {
      response = await fetchImpl(nodesUrl(page), {
        cache: 'no-store',
        headers: { accept: 'application/json' },
        signal: AbortSignal.timeout(8000)
      })
    } catch {
      return null
    }
    if (!response.ok) return null
    let body: unknown
    try {
      body = await response.json()
    } catch {
      return null
    }
    const parsed = parseMoneroFailPage(body, onion, port)
    if (parsed.status) return parsed.status
    if (page >= parsed.pages) return null
  }
  return null
}

// monero.fail's public node list includes onion nodes with available, height,
// and last-checked. Vercel cannot open a .onion address, so the page reads
// that list on the server and keeps the answer for about five minutes. A miss
// or a failed read is "status unavailable"; the node's own onion page still
// has the reading.
export async function loadMoneroNodeStatus(options: LoadMoneroNodeStatusOptions = {}): Promise<MoneroNodeStatus | null> {
  const onion = options.onion ?? MONERO_NODE_ONION
  const port = options.port ?? MONERO_NODE_RPC_PORT
  if (!isMoneroNodeOnion(onion)) return null

  const now = options.now ?? Date.now()
  const cache = options.cache ?? memory
  const cached = cache.current
  if (cached && now - cached.at < STATUS_TTL_MS) return cached.value

  const value = await queryMoneroFail(options.fetchImpl ?? fetch, onion, port)
  cache.current = { at: now, value }
  return value
}
