import { createCipheriv, createHash, createHmac, randomBytes } from 'node:crypto'
import { etc, getSharedSecret, hashes, schnorr } from '@noble/secp256k1'

// Server-only. TELEGRAM_BOT_TOKEN and NOSTR_SECRET_KEY are read here and never returned.
// A ping is one message built from two tickers. Nothing is written down after the send returns.

hashes.sha256 = (message: Uint8Array) => createHash('sha256').update(message).digest()
hashes.hmacSha256 = (key: Uint8Array, message: Uint8Array) => createHmac('sha256', key).update(message).digest()

const TICKER = /^[A-Z0-9]{2,12}$/
const TELEGRAM_DEST = /^(?:-?\d{1,20}|@[A-Za-z0-9_]{5,32})$/
const NOSTR_PUB = /^[0-9a-fA-F]{64}$/

export type AlertChannel = 'telegram' | 'nostr'

export function alertAvailability() {
  return {
    telegram: !!process.env.TELEGRAM_BOT_TOKEN?.trim(),
    nostr: !!process.env.NOSTR_SECRET_KEY?.trim()
  }
}

export function alertMessage(from: string, to: string) {
  return `Swap finished: ${from} → ${to}`
}

export function parseAlertRequest(body: unknown): { channel: AlertChannel; destination: string; from: string; to: string } | null {
  if (!body || typeof body !== 'object') return null
  const record = body as Record<string, unknown>
  const channel = record.channel
  const destination = typeof record.destination === 'string' ? record.destination.trim() : ''
  const from = typeof record.from === 'string' ? record.from.trim().toUpperCase() : ''
  const to = typeof record.to === 'string' ? record.to.trim().toUpperCase() : ''
  if (channel !== 'telegram' && channel !== 'nostr') return null
  if (!TICKER.test(from) || !TICKER.test(to)) return null
  if (channel === 'telegram' && !TELEGRAM_DEST.test(destination)) return null
  if (channel === 'nostr' && !NOSTR_PUB.test(destination)) return null
  return { channel, destination, from, to }
}

async function sendTelegram(destination: string, text: string) {
  const token = process.env.TELEGRAM_BOT_TOKEN?.trim()
  if (!token) throw new Error('telegram-unconfigured')
  const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ chat_id: destination, text }),
    signal: AbortSignal.timeout(12_000)
  })
  if (!res.ok) throw new Error('telegram-rejected')
}

function nostrSecret(): Uint8Array | null {
  const raw = process.env.NOSTR_SECRET_KEY?.trim().toLowerCase() ?? ''
  if (!/^[0-9a-f]{64}$/.test(raw)) return null
  return etc.hexToBytes(raw)
}

// NIP-04 direct message. The ciphertext is the pair name, encrypted to the pubkey the browser stored locally.
export function sealNostrDm(secret: Uint8Array, recipientHex: string, text: string) {
  const shared = getSharedSecret(secret, etc.hexToBytes(`02${recipientHex.toLowerCase()}`))
  const key = shared.subarray(1, 33)
  const iv = randomBytes(16)
  const cipher = createCipheriv('aes-256-cbc', key, iv)
  const ciphertext = Buffer.concat([cipher.update(text, 'utf8'), cipher.final()]).toString('base64')
  const content = `${ciphertext}?iv=${iv.toString('base64')}`
  const pubkey = etc.bytesToHex(schnorr.getPublicKey(secret))
  const created_at = Math.floor(Date.now() / 1000)
  const unsigned = [0, pubkey, created_at, 4, [['p', recipientHex.toLowerCase()]], content]
  const id = createHash('sha256').update(JSON.stringify(unsigned)).digest('hex')
  const sig = etc.bytesToHex(schnorr.sign(etc.hexToBytes(id), secret))
  return { id, pubkey, created_at, kind: 4, tags: [['p', recipientHex.toLowerCase()]], content, sig }
}

async function publishNostr(event: ReturnType<typeof sealNostrDm>) {
  const relays = ['wss://relay.damus.io', 'wss://nos.lol']
  const attempts = relays.map(
    url =>
      new Promise<void>((resolve, reject) => {
        const ws = new WebSocket(url)
        const timer = setTimeout(() => {
          ws.close()
          reject(new Error('nostr-timeout'))
        }, 8_000)
        ws.onopen = () => ws.send(JSON.stringify(['EVENT', event]))
        ws.onmessage = message => {
          try {
            const data = JSON.parse(String(message.data)) as unknown[]
            if (data[0] === 'OK' && data[1] === event.id) {
              clearTimeout(timer)
              ws.close()
              if (data[2] === true) resolve()
              else reject(new Error('nostr-rejected'))
            }
          } catch {
            // A relay notice is not a delivery. Wait for OK or the timeout.
          }
        }
        ws.onerror = () => {
          clearTimeout(timer)
          reject(new Error('nostr-relay'))
        }
      })
  )
  await Promise.any(attempts)
}

export async function sendAlert(channel: AlertChannel, destination: string, from: string, to: string) {
  const text = alertMessage(from, to)
  if (channel === 'telegram') {
    await sendTelegram(destination, text)
    return
  }
  const secret = nostrSecret()
  if (!secret) throw new Error('nostr-unconfigured')
  await publishNostr(sealNostrDm(secret, destination, text))
}
