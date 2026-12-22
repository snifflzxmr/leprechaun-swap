import http from 'node:http'
import net from 'node:net'
import { MONERO_NODE_ONION, MONERO_NODE_RPC_PORT } from '@/lib/monero-node'

export type NodeStatus = {
  online: boolean
  height: number | null
  network: string | null
  restricted: boolean | null
  rpc: string
  viaTor: boolean
  fallback: boolean
  error: string | null
}

export const DEFAULT_FALLBACK_NODES = [
  'https://xmr-node.cakewallet.com:18081',
  'https://nodes.hashvault.pro:18081',
  'https://node.sethforprivacy.com:443',
  'https://node.monerodevs.org:18089'
]

const PRIMARY_TIMEOUT_MS = 8000
const FALLBACK_TIMEOUT_MS = 4000

const cache = globalThis as unknown as {
  bazaarBridge?: Promise<string>
  bazaarNodeStatus?: { at: number; value: NodeStatus }
  bazaarRpcNodes?: { at: number; value: string[] }
}

function torProxy(): { host: string; port: number } {
  const raw = process.env.MONERO_TOR_PROXY?.trim() || '127.0.0.1:9050'
  const [host, port] = raw.split(':')
  return { host: host || '127.0.0.1', port: Number(port || '9050') }
}

function rpcUrl(raw: string): string | null {
  try {
    const url = new URL(raw)
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return null
    if (url.username || url.password) return null
    return raw.replace(/\/$/, '')
  } catch {
    return null
  }
}

function configuredNode(): string {
  const raw = process.env.MONERO_NODE_URL?.trim()
  if (raw) {
    const configured = rpcUrl(raw.split(',')[0].trim())
    if (configured) return configured
  }
  return `http://${MONERO_NODE_ONION}:${MONERO_NODE_RPC_PORT}`
}

function isOnionUrl(url: string): boolean {
  try {
    return new URL(url).hostname.endsWith('.onion')
  } catch {
    return false
  }
}

function socksConnect(targetHost: string, targetPort: number): Promise<net.Socket> {
  const proxy = torProxy()
  return new Promise((resolve, reject) => {
    const socket = net.connect(proxy.port, proxy.host)
    const fail = (error: Error) => {
      socket.destroy()
      reject(error)
    }
    socket.setTimeout(20000, () => fail(new Error('Tor proxy timed out')))
    socket.once('error', fail)
    socket.once('connect', () => {
      socket.write(Buffer.from([0x05, 0x01, 0x00]))
    })
    let stage: 'auth' | 'connect' = 'auth'
    const onData = (chunk: Buffer) => {
      if (stage === 'auth') {
        if (chunk[0] !== 0x05 || chunk[1] !== 0x00) {
          fail(new Error('Tor proxy refused SOCKS5'))
          return
        }
        const host = Buffer.from(targetHost)
        const req = Buffer.alloc(7 + host.length)
        req[0] = 0x05
        req[1] = 0x01
        req[2] = 0x00
        req[3] = 0x03
        req[4] = host.length
        host.copy(req, 5)
        req.writeUInt16BE(targetPort, 5 + host.length)
        stage = 'connect'
        socket.write(req)
        return
      }
      socket.off('data', onData)
      if (chunk[0] !== 0x05 || chunk[1] !== 0x00) {
        fail(new Error('Tor could not reach the Monero node'))
        return
      }
      socket.setTimeout(0)
      resolve(socket)
    }
    socket.on('data', onData)
  })
}

async function startBridge(onionUrl: string): Promise<string> {
  const target = new URL(onionUrl)
  const server = http.createServer((req, res) => {
    const chunks: Buffer[] = []
    req.on('data', chunk => chunks.push(chunk as Buffer))
    req.on('end', () => {
      void socksConnect(target.hostname, Number(target.port || '18089'))
        .then(socket => {
          const body = Buffer.concat(chunks)
          const headers = { ...req.headers, host: target.host, connection: 'close' }
          const lines = [`${req.method} ${req.url} HTTP/1.1`]
          for (const [key, value] of Object.entries(headers)) {
            if (value == null) continue
            lines.push(`${key}: ${Array.isArray(value) ? value.join(', ') : value}`)
          }
          socket.write(`${lines.join('\r\n')}\r\n\r\n`)
          if (body.length) socket.write(body)
          const reply: Buffer[] = []
          socket.on('data', chunk => reply.push(chunk as Buffer))
          socket.on('end', () => {
            const raw = Buffer.concat(reply)
            const split = raw.indexOf('\r\n\r\n')
            if (split < 0) {
              res.writeHead(502)
              res.end()
              return
            }
            const head = raw.subarray(0, split).toString('utf8')
            const status = Number(head.split('\r\n')[0]?.split(' ')[1] || '502')
            const contentType = head
              .split('\r\n')
              .find(line => line.toLowerCase().startsWith('content-type:'))
              ?.slice('content-type:'.length)
              .trim()
            res.writeHead(status, contentType ? { 'content-type': contentType } : undefined)
            res.end(raw.subarray(split + 4))
          })
          socket.on('error', () => {
            if (!res.headersSent) res.writeHead(502)
            res.end()
          })
        })
        .catch(() => {
          res.writeHead(502, { 'content-type': 'application/json' })
          res.end(JSON.stringify({ error: 'node unreachable' }))
        })
    })
  })
  await new Promise<void>((resolve, reject) => {
    server.once('error', reject)
    server.listen(0, '127.0.0.1', () => resolve())
  })
  const address = server.address()
  if (!address || typeof address === 'string') throw new Error('bridge failed')
  server.unref()
  return `http://127.0.0.1:${address.port}`
}

export function fallbackNodes(): string[] {
  const raw = process.env.MONERO_FALLBACK_NODES?.trim()
  const list = (raw ? raw.split(',') : DEFAULT_FALLBACK_NODES)
    .map(part => rpcUrl(part.trim()))
    .filter((part): part is string => Boolean(part))
  return [...new Set(list)]
}

export function rpcLabel(kind: 'leprechaun' | 'configured' | 'fallback'): string {
  if (kind === 'leprechaun') return 'Leprechaun Monero Node'
  if (kind === 'fallback') return 'Mainnet RPC (clearnet fallback)'
  return 'configured node'
}

async function primaryBase(): Promise<string> {
  const node = configuredNode()
  if (!isOnionUrl(node)) return node.replace(/\/$/, '')
  cache.bazaarBridge ??= startBridge(node).catch(error => {
    cache.bazaarBridge = undefined
    throw error
  })
  return cache.bazaarBridge
}

export async function moneroRpcBase(): Promise<string> {
  const nodes = await verificationNodes()
  if (!nodes[0]) throw new Error('no monero rpc answered')
  return nodes[0]
}

type NodeInfo = {
  height?: number
  mainnet?: boolean
  stagenet?: boolean
  restricted?: boolean
  status?: string
}

async function readInfo(base: string, timeoutMs: number): Promise<NodeInfo> {
  const response = await fetch(`${base.replace(/\/$/, '')}/get_info`, { signal: AbortSignal.timeout(timeoutMs), cache: 'no-store' })
  if (!response.ok) throw new Error(`node http ${response.status}`)
  return (await response.json()) as NodeInfo
}

function statusFromInfo(info: NodeInfo, rpc: string, viaTor: boolean, fallback: boolean): NodeStatus {
  return {
    online: info.status === 'OK',
    height: typeof info.height === 'number' ? info.height : null,
    network: info.stagenet ? 'stagenet' : info.mainnet ? 'mainnet' : null,
    restricted: typeof info.restricted === 'boolean' ? info.restricted : null,
    rpc,
    viaTor,
    fallback,
    error: null
  }
}

export async function verificationNodes(): Promise<string[]> {
  const now = Date.now()
  if (cache.bazaarRpcNodes && now - cache.bazaarRpcNodes.at < 30_000) return cache.bazaarRpcNodes.value
  const nodes: string[] = []
  try {
    const primary = await primaryBase()
    await readInfo(primary, PRIMARY_TIMEOUT_MS)
    nodes.push(primary)
  } catch {
    // Primary onion or configured node did not answer. Clearnet fallbacks follow.
  }
  const fallbacks = await Promise.all(
    fallbackNodes().map(async fallback => {
      if (nodes.includes(fallback)) return null
      try {
        await readInfo(fallback, FALLBACK_TIMEOUT_MS)
        return fallback
      } catch {
        return null
      }
    })
  )
  for (const fallback of fallbacks) {
    if (fallback) nodes.push(fallback)
  }
  cache.bazaarRpcNodes = { at: now, value: nodes }
  return nodes
}

export async function probeMoneroNode(): Promise<NodeStatus> {
  const now = Date.now()
  if (cache.bazaarNodeStatus && now - cache.bazaarNodeStatus.at < 30_000) return cache.bazaarNodeStatus.value
  const configured = configuredNode()
  const primaryIsOnion = isOnionUrl(configured)
  const primaryLabel = primaryIsOnion || !process.env.MONERO_NODE_URL?.trim() ? rpcLabel('leprechaun') : rpcLabel('configured')

  try {
    const primary = await primaryBase()
    const info = await readInfo(primary, PRIMARY_TIMEOUT_MS)
    const value = statusFromInfo(info, primaryLabel, primaryIsOnion, false)
    cache.bazaarNodeStatus = { at: now, value }
    return value
  } catch {
    for (const fallback of fallbackNodes()) {
      try {
        const info = await readInfo(fallback, FALLBACK_TIMEOUT_MS)
        const value = statusFromInfo(info, rpcLabel('fallback'), false, true)
        cache.bazaarNodeStatus = { at: now, value }
        return value
      } catch {
        // Keep looking.
      }
    }
    const value: NodeStatus = {
      online: false,
      height: null,
      network: null,
      restricted: null,
      rpc: primaryLabel,
      viaTor: primaryIsOnion,
      fallback: false,
      error: 'node unreachable'
    }
    cache.bazaarNodeStatus = { at: now, value }
    return value
  }
}
