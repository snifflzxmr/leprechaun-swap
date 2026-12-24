import { isHaltQuoteOutcome, normalizeQuoteResponse } from './halted-quote.ts'

// Interface fee for quotes the site's own API key authenticates.
// The names are public once a swap is signed (they are written into the memo)
// but they stay server-side so a page cannot omit them.
// Nothing here is a default THORName or address: unset means no interface fee.

const MAX_BPS = 1000

const THOR_PROVIDERS = new Set(['THORCHAIN', 'THORCHAIN_STREAMING'])
const MAYA_PROVIDERS = new Set(['MAYACHAIN', 'MAYACHAIN_STREAMING'])

type Family = 'thor' | 'maya' | 'private' | 'other'

export type QuoteAffiliate = { affiliate: string; affiliateFee: number }

function readPair(nameKey: string, bpsKey: string): QuoteAffiliate | undefined {
  const affiliate = process.env[nameKey]?.trim() ?? ''
  const raw = process.env[bpsKey]?.trim() ?? ''
  if (!affiliate || raw === '') return undefined
  if (affiliate.length > 90 || /\s/.test(affiliate) || affiliate.includes(':')) return undefined
  if (!/^\d+$/.test(raw)) return undefined

  const affiliateFee = Number(raw)
  if (affiliateFee > MAX_BPS) return undefined
  return { affiliate, affiliateFee }
}

export function familyOfProvider(provider: string): Family {
  if (provider === 'KYCRIP') return 'private'
  if (THOR_PROVIDERS.has(provider)) return 'thor'
  if (MAYA_PROVIDERS.has(provider)) return 'maya'
  return 'other'
}

// THOR and Maya each have their own pair. The generic pair is only for a
// provider that is neither, so a THOR address is never used as Maya's fallback.
// Production uses the THORName `lep` and the MAYAName `lps`; both stay in env
// so a page cannot omit them.
export function affiliateForFamily(family: Family): QuoteAffiliate | undefined {
  if (family === 'private') return undefined
  if (family === 'thor') return readPair('AFFILIATE_THOR_NAME', 'AFFILIATE_THOR_BPS')
  if (family === 'maya') return readPair('AFFILIATE_MAYA_NAME', 'AFFILIATE_MAYA_BPS')
  return readPair('AFFILIATE_NAME', 'AFFILIATE_BPS')
}

function withoutClientAffiliate(record: Record<string, unknown>): Record<string, unknown> {
  const next = { ...record }
  delete next.affiliate
  delete next.affiliateFee
  return next
}

// POST /quote takes one `affiliate` and one `affiliateFee` for every route in
// that request. A list that mixes protocols is split into one body per
// protocol, each carrying only that protocol's providers. Providers are not
// added. A missing pair leaves that body's affiliate fields off.
//
// A client-supplied affiliate is never forwarded with the site key. The fields
// are removed and, when the provider family is known, replaced with that
// family's server pair.
const AFFILIATE_QUERY = new Set(['affiliate', 'affiliatefee', 'affiliate_fee'])

// A GET quote can carry the fee in the query string. With the site key, drop it
// the same way the POST body does, so a caller cannot name the fee.
export function stripSiteAffiliateQuery(url: URL, usingSiteKey: boolean) {
  if (!usingSiteKey) return
  for (const key of [...url.searchParams.keys()]) {
    if (AFFILIATE_QUERY.has(key.toLowerCase())) url.searchParams.delete(key)
  }
}

export function splitQuoteBodies(body: unknown, usingSiteKey: boolean): unknown[] {
  if (!usingSiteKey || !body || typeof body !== 'object' || Array.isArray(body)) return [body]

  const record = withoutClientAffiliate(body as Record<string, unknown>)
  const providers = record.providers
  if (!Array.isArray(providers) || providers.length === 0 || providers.some(provider => typeof provider !== 'string')) return [record]

  const groups = new Map<Family, string[]>()
  for (const provider of providers as string[]) {
    const family = familyOfProvider(provider)
    const list = groups.get(family)
    if (list) list.push(provider)
    else groups.set(family, [provider])
  }

  return [...groups.entries()].map(([family, list]) => {
    const next: Record<string, unknown> = { ...record, providers: list }
    const fields = affiliateForFamily(family)
    if (fields) Object.assign(next, fields)
    return next
  })
}

type UpstreamQuote = { status: number; text: string }

function quoteJson(result: UpstreamQuote): unknown {
  try {
    return JSON.parse(result.text) as unknown
  } catch {
    return undefined
  }
}

// One request per protocol comes back as its own `{ routes, providerErrors }`.
// A failure of one protocol must not drop the routes from the other. Maya
// currently answers a halt with HTTP 404 and providerErrors, not a 200.
export function mergeQuoteResponses(results: UpstreamQuote[]): { status: number; body: unknown } {
  const parsed = results.map(result => ({ status: result.status, json: quoteJson(result) }))
  const usable = parsed.filter(item => item.json && typeof item.json === 'object' && !Array.isArray(item.json))
  if (usable.length === 0) {
    return { status: parsed[0]?.status || 502, body: { error: 'The quote service did not respond.' } }
  }

  const routes: unknown[] = []
  const providerErrors: unknown[] = []
  for (const item of usable) {
    const json = item.json as Record<string, unknown>
    if (Array.isArray(json.routes)) routes.push(...json.routes)
    if (Array.isArray(json.providerErrors)) providerErrors.push(...json.providerErrors)
    else if (typeof json.error === 'string' && json.error && !Array.isArray(json.routes)) providerErrors.push({ message: json.error })
    else if (typeof json.message === 'string' && json.message && !Array.isArray(json.routes)) providerErrors.push({ message: json.message })
    else if (item.status < 200 || item.status >= 300) providerErrors.push({ message: `quote failed (${item.status})` })
  }

  if (routes.length === 0 && usable.every(item => item.status >= 400 && !isHaltQuoteOutcome(item.json))) {
    const failed = usable.find(item => item.status >= 400) ?? usable[0]
    return { status: failed?.status || 400, body: failed?.json ?? { error: 'The quote service did not respond.' } }
  }

  return normalizeQuoteResponse(200, { routes, providerErrors })
}
