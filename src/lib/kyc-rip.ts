import { privateMoneroAddressError } from '@/lib/monero-address'
import { exactCoinAmount, ZANO_DECIMALS } from '@/lib/zano'
import { privateZanoAddressError } from '@/lib/zano-address'
import { addressesMatch } from '@/lib/quote-address'
import { upstreamFetch } from '@/lib/upstream'
import {
  amountText,
  catalogueFromCurrencies,
  estimateQuery,
  etaSeconds,
  filterPrivateRoutes,
  isNoKycNoLog,
  mapPrivateStatus,
  partnerKeyHeader,
  pairFromIdentifier,
  readTrackSecret,
  type KycCurrency,
  type KycRoute,
  type PrivateAsset,
  type PrivateMark
} from '@/lib/kyc-rip-map'

const ORIGIN = 'https://api.kyc.rip'

export class KycRipError extends Error {
  readonly status: number
  readonly code?: string
  readonly retryAfter?: number

  constructor(message: string, status: number, code?: string, retryAfter?: number) {
    super(message)
    this.status = status
    this.code = code
    this.retryAfter = retryAfter
  }
}

type Env = NodeJS.ProcessEnv

function headers(env: Env, extra?: HeadersInit): Headers {
  const out = new Headers({ accept: 'application/json' })
  new Headers(extra).forEach((value, key) => {
    const name = key.toLowerCase()
    if (name === 'x-api-key' || name === 'authorization') return
    out.set(key, value)
  })
  const key = partnerKeyHeader(env.KYCRIP_API_KEY)['X-Api-Key']
  if (key) out.set('X-Api-Key', key)
  return out
}

function retryAfter(res: Response): number | undefined {
  const raw = res.headers.get('retry-after')
  const seconds = raw ? Number(raw) : NaN
  return Number.isFinite(seconds) && seconds > 0 ? Math.ceil(seconds) : undefined
}

async function readError(res: Response): Promise<KycRipError> {
  const body = (await res.json().catch(() => null)) as { error?: unknown; code?: unknown } | null
  const message = body && typeof body.error === 'string' && body.error.trim() ? body.error.trim().slice(0, 240) : 'The private swap service did not answer.'
  const code = body && typeof body.code === 'string' ? body.code : undefined
  return new KycRipError(message, res.status, code, retryAfter(res))
}

async function call(url: string, init: RequestInit, env: Env): Promise<Response> {
  const response = await upstreamFetch(url, { ...init, headers: headers(env, init.headers) }).catch(() => null)
  if (!response) throw new KycRipError('The private swap service did not respond.', 502, 'upstream_unreachable')
  if (response.status === 401 || response.status === 403) {
    throw new KycRipError('The private swap service refused the request.', response.status, 'upstream_rejected')
  }
  if (response.status === 429) throw await readError(response)
  return response
}

const catalogueCache: { at: number; assets: PrivateAsset[]; marks: PrivateMark[] } = { at: 0, assets: [], marks: [] }
const CATALOGUE_MS = 10 * 60 * 1000

export async function loadPrivateCatalogue(env: Env = process.env): Promise<{ assets: PrivateAsset[]; marks: PrivateMark[] }> {
  if (catalogueCache.at && Date.now() - catalogueCache.at < CATALOGUE_MS) {
    return { assets: catalogueCache.assets, marks: catalogueCache.marks }
  }
  const response = await call(`${ORIGIN}/v2/exchange/currencies`, { signal: AbortSignal.timeout(20_000) }, env)
  if (!response.ok) throw await readError(response)
  const data = (await response.json().catch(() => null)) as unknown
  if (!Array.isArray(data)) throw new KycRipError('The private swap service did not return a currency list.', 502, 'bad_catalogue')
  const catalogue = catalogueFromCurrencies(data as KycCurrency[])
  catalogueCache.at = Date.now()
  catalogueCache.assets = catalogue.assets
  catalogueCache.marks = catalogue.marks
  return catalogue
}

export type EstimateResult = {
  engine: string
  provider: string
  amountTo: string
  etaSeconds?: number
  minDeposit?: string
  maxDeposit?: string
}

export async function estimatePrivateSwap(
  input: { sellAsset: string; buyAsset: string; sellAmount: string; pin?: string; engine?: string },
  env: Env = process.env
): Promise<EstimateResult> {
  const sell = pairFromIdentifier(input.sellAsset)
  const buy = pairFromIdentifier(input.buyAsset)
  if (!sell || !buy) throw new KycRipError('This pair is not available.', 400, 'unsupported_pair')
  const rawAmount = input.sellAmount.trim()
  if (!/^\d+(\.\d+)?$/.test(rawAmount) || Number(rawAmount) <= 0) throw new KycRipError('Enter an amount greater than zero.', 400, 'invalid_amount')
  const amount = sell.ticker === 'zano' ? exactCoinAmount(rawAmount, ZANO_DECIMALS) : rawAmount
  if (!amount) throw new KycRipError('Zano amounts use at most 12 decimal places.', 400, 'invalid_amount')

  // kyc.rip can set fixed:true on a route and accepts fixed_rate on create, but the
  // A/A routes checked for the pairs this tab offers were fixed:false. Do not send
  // fixed_rate unless a route that passed the A/A filter actually has fixed:true.
  const query = estimateQuery({ from: sell.ticker, to: buy.ticker, fromNet: sell.network, toNet: buy.network, amount, pin: input.pin })
  const response = await call(`${ORIGIN}/v2/exchange/estimate?${query}`, { signal: AbortSignal.timeout(20_000) }, env)
  if (!response.ok) throw await readError(response)
  const data = (await response.json().catch(() => null)) as { routes?: KycRoute[]; dropped?: { reason?: string; min?: unknown }[] } | null
  const routes = filterPrivateRoutes(data?.routes).filter(
    route => typeof route.provider === 'string' && route.provider && typeof route.engine === 'string' && route.engine
  )
  const best = input.pin
    ? routes.find(route => route.provider === input.pin && (!input.engine || route.engine === input.engine))
    : routes[0]
  const amountTo = best ? amountText(best.amount_to) : undefined
  if (!best || !amountTo || typeof best.provider !== 'string' || typeof best.engine !== 'string') {
    const under = data?.dropped?.find(item => item.reason === 'under_min' && amountText(item.min))
    if (under) throw new KycRipError(`Amount is below the minimum of ${amountText(under.min)}.`, 400, 'amount_too_small')
    throw new KycRipError('No no-KYC, no-log route is available for this pair.', 404, 'no_routes')
  }
  return {
    engine: best.engine,
    provider: best.provider,
    amountTo,
    etaSeconds: etaSeconds(best.eta),
    minDeposit: amountText(best.min_deposit),
    maxDeposit: amountText(best.max_deposit)
  }
}

export type PrivateOrder = {
  id: string
  engine: string
  provider: string
  secret?: string
  status?: string
  depositAddress?: string
  depositAmount?: string
  depositMemo?: string
  toAmount?: string
  fromAmount?: string
  fromTicker?: string
  toTicker?: string
  txIn?: string
  txOut?: string
  expiresAt?: string
  etaSeconds?: number
  kyc: 'A'
  logPolicy: 'A'
  pending: boolean
  destination?: string
}

function text(value: unknown, max = 200): string | undefined {
  if (typeof value !== 'string') return undefined
  const trimmed = value.trim()
  if (!trimmed || trimmed.length > max) return undefined
  return trimmed
}

export function orderFromRecord(record: Record<string, unknown>, fallback: { engine: string; provider: string }): PrivateOrder | null {
  const id = text(record.id, 80)
  const engine = text(record.engine, 40) || fallback.engine
  const provider = text(record.provider, 80) || fallback.provider
  if (!id || !engine || !provider) return null
  const kyc = record.kyc_rating ?? record.kyc
  const logs = record.log_policy
  if (kyc != null && logs != null && !isNoKycNoLog({ kyc, log_policy: logs })) return null
  const deposit = text(record.depositAddress, 320)
  const witness = record.witness && typeof record.witness === 'object' ? (record.witness as { state?: unknown }).state : undefined
  const pending = !deposit && witness !== 'failed' && record.status !== 'FAILED'
  return {
    id,
    engine,
    provider,
    secret: readTrackSecret(record),
    status: text(record.status, 40),
    depositAddress: deposit,
    depositAmount: amountText(record.depositAmountExact) || amountText(record.depositAmount),
    depositMemo: text(record.depositMemo, 128) ?? undefined,
    toAmount: amountText(record.toAmount),
    fromAmount: amountText(record.fromAmount),
    fromTicker: text(record.fromTicker, 20),
    toTicker: text(record.toTicker, 20),
    txIn: text(record.txIn, 128) || text(record.tx_in, 128),
    txOut: text(record.txOut, 128) || text(record.tx_out, 128),
    expiresAt: text(record.expiresAt, 40),
    etaSeconds: etaSeconds(record.eta),
    kyc: 'A',
    logPolicy: 'A',
    pending,
    destination: text(record.address_user, 320)
  }
}

async function readStatus(id: string, engine: string, secret: string | undefined, env: Env): Promise<PrivateOrder | null> {
  const query = new URLSearchParams()
  if (engine) query.set('engine', engine)
  const suffix = query.size ? `?${query}` : ''
  const response = await call(`${ORIGIN}/v2/exchange/status/${encodeURIComponent(id)}${suffix}`, {
    headers: secret ? { 'X-Order-Secret': secret } : undefined,
    signal: AbortSignal.timeout(15_000)
  }, env)
  if (response.status === 404) return null
  if (!response.ok) throw await readError(response)
  const data = (await response.json().catch(() => null)) as Record<string, unknown> | null
  if (!data) return null
  return orderFromRecord(data, { engine, provider: '' })
}

export async function createPrivateOrder(
  input: {
    sellAsset: string
    buyAsset: string
    sellAmount: string
    destination: string
    destinationMemo?: string
    refundAddress?: string
    engine?: string
    provider?: string
    idempotencyKey: string
  },
  env: Env = process.env
): Promise<PrivateOrder> {
  const sell = pairFromIdentifier(input.sellAsset)
  const buy = pairFromIdentifier(input.buyAsset)
  if (!sell || !buy) throw new KycRipError('This pair is not available.', 400, 'unsupported_pair')
  if (buy.ticker === 'xmr') {
    const problem = privateMoneroAddressError(input.destination)
    if (problem) throw new KycRipError(problem, 400, 'invalid_address')
  }
  if (buy.ticker === 'zano') {
    const problem = privateZanoAddressError(input.destination)
    if (problem) throw new KycRipError(problem, 400, 'invalid_address')
  }
  if (sell.ticker === 'xmr' && input.refundAddress) {
    const problem = privateMoneroAddressError(input.refundAddress)
    if (problem) throw new KycRipError(problem, 400, 'invalid_address')
  }
  if (sell.ticker === 'zano' && input.refundAddress) {
    const problem = privateZanoAddressError(input.refundAddress)
    if (problem) throw new KycRipError(problem, 400, 'invalid_address')
  }

  const pin = input.provider?.trim()
  const quoted = await estimatePrivateSwap(
    {
      sellAsset: input.sellAsset,
      buyAsset: input.buyAsset,
      sellAmount: input.sellAmount,
      pin: pin || undefined,
      engine: input.engine?.trim() || undefined
    },
    env
  )
  if (pin && quoted.provider !== pin) {
    throw new KycRipError('That provider is not available on a no-KYC, no-log route.', 409, 'route_unavailable')
  }
  const sold = sell.ticker === 'zano' ? exactCoinAmount(input.sellAmount, ZANO_DECIMALS) : null
  const body: Record<string, unknown> = {
    engine: quoted.engine,
    provider: quoted.provider,
    from_currency: sell.ticker,
    from_network: sell.network,
    to_currency: buy.ticker,
    to_network: buy.network,
    // Zano has 12 decimal places. A JSON number would round them. Other assets stay numbers.
    amount_from: sold ?? Number(input.sellAmount),
    address_to: input.destination
  }
  if (input.destinationMemo) body.address_memo = input.destinationMemo
  if (input.refundAddress) body.refund_address = input.refundAddress

  const response = await call(`${ORIGIN}/v2/exchange/create`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'X-Idempotency-Key': input.idempotencyKey,
      'X-NKIP01': '1'
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(20_000)
  }, env)
  if (!response.ok) throw await readError(response)
  const created = (await response.json().catch(() => null)) as Record<string, unknown> | null
  const order = created ? orderFromRecord(created, quoted) : null
  if (!order) throw new KycRipError('The private swap service did not return an order.', 502, 'bad_order')

  let current = order
  for (let attempt = 0; attempt < 8 && current.pending; attempt += 1) {
    await new Promise(resolve => setTimeout(resolve, 750))
    const next = await readStatus(current.id, current.engine, current.secret, env).catch(() => null)
    if (!next) continue
    current = { ...next, secret: next.secret || current.secret }
    if (current.status === 'FAILED') break
  }
  if (current.status === 'FAILED') throw new KycRipError('The order could not be opened. Nothing was sent.', 502, 'order_failed')
  if (current.destination && !addressesMatch(input.destination, current.destination)) {
    throw new KycRipError('The order destination does not match the address you entered.', 502, 'address_mismatch')
  }
  return current
}

export async function lookupPrivateOrder(id: string, engine: string | undefined, secret: string | undefined, env: Env = process.env): Promise<PrivateOrder | null> {
  return readStatus(id, engine?.trim() || '', secret, env)
}

export { mapPrivateStatus }
