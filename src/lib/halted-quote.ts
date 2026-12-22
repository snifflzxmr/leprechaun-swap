// Quote failures arrive as upstream simulation text, a 404 with providerErrors,
// or a merge placeholder such as "quote failed (404)". The swap form needs a
// short sentence, not that jargon.

export type ProviderErrorLike = {
  provider?: unknown
  message?: unknown
  error?: unknown
}

export type QuoteBodyLike = {
  routes?: unknown
  providerErrors?: unknown
  error?: unknown
}

const HALT_MARKERS = [
  'trading is halted',
  'trading halted',
  'is temporarily halted',
  'temporarily paused trading',
  'has temporarily paused trading'
]

export function isHaltedQuoteMessage(message: string): boolean {
  const lower = message.toLowerCase()
  return HALT_MARKERS.some(marker => lower.includes(marker)) || (lower.includes('halted') && lower.includes('swap'))
}

export function providerLabel(provider: string | undefined): string | undefined {
  if (!provider) return undefined
  const upper = provider.toUpperCase()
  if (upper.includes('MAYA')) return 'Maya Protocol'
  if (upper.includes('THOR')) return 'THORChain'
  return undefined
}

export function haltedProviderNotice(provider: string | undefined): string {
  const label = providerLabel(provider)
  return label ? `${label} is temporarily halted` : 'A swap protocol is temporarily halted'
}

export function haltedTradingMessage(providers: readonly string[] = []): string {
  const labels = [...new Set(providers.map(providerLabel).filter((label): label is string => !!label))]
  if (labels.length === 1) {
    return `${labels[0]} has temporarily paused trading for this pair. Swaps will resume when that protocol turns trading back on.`
  }
  if (labels.length > 1) {
    const listed = labels.length === 2 ? `${labels[0]} and ${labels[1]}` : `${labels.slice(0, -1).join(', ')}, and ${labels[labels.length - 1]}`
    return `${listed} have temporarily paused trading for this pair. Swaps will resume when trading is restored.`
  }
  return 'The network has temporarily paused trading for this pair. Swaps will resume when trading is restored.'
}

function asRecord(value: unknown): Record<string, unknown> | undefined {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return undefined
  return value as Record<string, unknown>
}

function textField(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim() ? value.trim() : undefined
}

export function unwrapProviderMessage(message: string): string {
  if (!message.startsWith('{')) return message
  try {
    const parsed = JSON.parse(message) as { message?: unknown }
    return typeof parsed?.message === 'string' ? parsed.message : message
  } catch {
    return message
  }
}

export function providerErrorText(entry: ProviderErrorLike | string | undefined): string {
  if (!entry) return ''
  if (typeof entry === 'string') return unwrapProviderMessage(entry)
  return unwrapProviderMessage(textField(entry.message) || textField(entry.error) || '')
}

export function providerErrorName(entry: ProviderErrorLike | undefined): string | undefined {
  return typeof entry?.provider === 'string' && entry.provider.trim() ? entry.provider.trim() : undefined
}

export function readProviderErrors(body: unknown): ProviderErrorLike[] {
  const record = asRecord(body)
  if (!record) return []
  const listed = Array.isArray(record.providerErrors) ? record.providerErrors : []
  const errors: ProviderErrorLike[] = []
  for (const item of listed) {
    if (typeof item === 'string') errors.push({ message: item })
    else if (item && typeof item === 'object') errors.push(item as ProviderErrorLike)
  }
  const top = textField(record.error) || textField(record.message)
  if (top && errors.length === 0) errors.push({ message: top })
  return errors
}

export function readRoutes(body: unknown): unknown[] {
  const record = asRecord(body)
  return Array.isArray(record?.routes) ? record.routes : []
}

export function humanizeProviderError(entry: ProviderErrorLike): { provider?: string; message: string; halted: boolean } {
  const provider = providerErrorName(entry)
  const raw = providerErrorText(entry)
  if (isHaltedQuoteMessage(raw)) {
    return { provider, message: haltedProviderNotice(provider), halted: true }
  }
  if (!raw || raw.length > 160 || raw.startsWith('{')) {
    return { provider, message: 'This route could not be quoted.', halted: false }
  }
  return { provider, message: raw, halted: false }
}

export function haltedNotices(errors: readonly ProviderErrorLike[]): string[] {
  const notices: string[] = []
  for (const entry of errors) {
    const human = humanizeProviderError(entry)
    if (human.halted && !notices.includes(human.message)) notices.push(human.message)
  }
  return notices
}

export function quoteFailureMessage(body: unknown): string {
  const record = asRecord(body)
  const top = textField(record?.error) || textField(record?.message)
  if (top && (top.includes('temporarily paused trading') || top.includes('is temporarily halted'))) return top

  const errors = readProviderErrors(body)
  if (errors.length === 0) {
    const top = textField(asRecord(body)?.error)
    if (top && isHaltedQuoteMessage(top)) return haltedTradingMessage()
    if (top && top.length <= 160 && !top.startsWith('{')) return top
    return 'No route is available for this pair right now.'
  }
  const human = errors.map(humanizeProviderError)
  const halted = human.filter(item => item.halted)
  const explained = human.filter(item => !item.halted && !item.message.toLowerCase().includes('not found') && item.message !== 'This route could not be quoted.')
  if (explained[0]) return explained[0].message
  if (halted.length > 0 && halted.length === human.length) {
    return haltedTradingMessage(halted.map(item => item.provider).filter((name): name is string => !!name))
  }
  if (halted.length > 0 && human.every(item => item.halted || item.message.toLowerCase().includes('not found'))) {
    return haltedTradingMessage(halted.map(item => item.provider).filter((name): name is string => !!name))
  }
  const preferred = human.find(item => !item.halted) ?? human[0]
  return preferred?.message || 'No route is available for this pair right now.'
}

export function isHaltQuoteOutcome(body: unknown): boolean {
  const errors = readProviderErrors(body)
  return errors.length > 0 && errors.every(entry => humanizeProviderError(entry).halted)
}

/** True when the payload is a quote result the form can interpret, including an all-halted miss. */
export function isQuoteResult(status: number, body: unknown): boolean {
  if (status === 401 || status === 403 || status === 429) return false
  const record = asRecord(body)
  if (!record) return false
  return Array.isArray(record.routes) || Array.isArray(record.providerErrors)
}

export function normalizeQuoteBody(body: unknown): { routes: unknown[]; providerErrors: { provider?: string; message: string }[] } {
  const routes = readRoutes(body)
  const providerErrors = readProviderErrors(body).map(entry => {
    const human = humanizeProviderError(entry)
    return human.provider ? { provider: human.provider, message: human.message } : { message: human.message }
  })
  return { routes, providerErrors }
}

export function normalizeQuoteResponse(status: number, body: unknown): { status: number; body: unknown } {
  // The quote SDK throws api_v2_server_error whenever the body has a top-level
  // `error`, so a halt or empty-route result must not carry that field.
  if (status >= 400 && !isHaltQuoteOutcome(body) && readRoutes(body).length === 0) {
    return { status, body }
  }
  if (!isQuoteResult(status, body) && !isHaltQuoteOutcome(body)) return { status, body }
  const normalized = normalizeQuoteBody(body)
  const next: Record<string, unknown> = { routes: normalized.routes }
  if (normalized.providerErrors.length > 0) next.providerErrors = normalized.providerErrors
  if (normalized.routes.length > 0 || isHaltQuoteOutcome(body) || status < 400) {
    return { status: 200, body: next }
  }
  return { status, body: next }
}
