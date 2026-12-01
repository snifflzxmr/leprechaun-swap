// Interface fee for quotes the site's own API key authenticates.
// Both values are public once a swap is signed (they are written into the
// memo) but they stay server-side so a page cannot omit them.
// A THORName is not guessed here: unset means no interface fee.

const MAX_BPS = 1000

export function affiliateQuoteFields(): { affiliate: string; affiliateFee: number } | undefined {
  const affiliate = process.env.AFFILIATE_NAME?.trim() ?? ''
  const raw = process.env.AFFILIATE_BPS?.trim() ?? ''
  if (!affiliate || !raw) return undefined
  if (affiliate.length > 90 || /\s/.test(affiliate)) return undefined
  if (!/^\d+$/.test(raw)) return undefined

  const affiliateFee = Number(raw)
  if (affiliateFee > MAX_BPS) return undefined
  return { affiliate, affiliateFee }
}

// Private routes price through Houdini and do not take this fee.
// A caller that already set an affiliate keeps it.
export function applyAffiliate(body: unknown, usingSiteKey: boolean): unknown {
  if (!usingSiteKey || !body || typeof body !== 'object' || Array.isArray(body)) return body

  const record = body as Record<string, unknown>
  if (typeof record.affiliate === 'string' && record.affiliate.trim()) return body

  const providers = record.providers
  if (Array.isArray(providers) && providers.length > 0 && providers.every(provider => provider === 'HOUDINI')) return body

  const fields = affiliateQuoteFields()
  if (!fields) return body
  return { ...record, ...fields }
}
