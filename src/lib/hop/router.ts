// Pure route choice. Network calls stay in the adapters; this only compares quotes
// the caller already has, including the cushion on a floating second leg.

export const FLOAT_BUFFER = 0.03

export type HopVenue = 'THORCHAIN' | 'WIZARDSWAP' | 'SIDESHIFT' | 'CHANGENOW' | 'EXOLIX' | 'SIMPLESWAP' | 'STEALTHEX' | 'TROCADOR'

export type LegQuote = {
  venue: HopVenue
  from: string
  to: string
  amountIn: number
  amountOut: number
  etaSeconds: number
  float: boolean
}

export type RouteQuote = {
  kind: 'direct' | 'partner' | 'chain'
  legs: LegQuote[]
  expectedOut: number
  minOut: number
  etaSeconds: number
  float: boolean
}

export function bufferedBridgeAmount(thorOut: number, slippageBps: number, buffer = FLOAT_BUFFER): number {
  if (!(thorOut > 0) || slippageBps < 0) return 0
  const afterSlip = thorOut * (1 - slippageBps / 10_000)
  const cushioned = afterSlip * (1 - buffer)
  return cushioned > 0 ? cushioned : 0
}

export function directRoute(leg: LegQuote, kind: 'direct' | 'partner'): RouteQuote | null {
  if (!(leg.amountOut > 0)) return null
  const minOut = leg.float ? leg.amountOut * (1 - FLOAT_BUFFER) : leg.amountOut
  return { kind, legs: [leg], expectedOut: leg.amountOut, minOut, etaSeconds: leg.etaSeconds, float: leg.float }
}

export function chainRoute(thor: LegQuote, partner: LegQuote): RouteQuote | null {
  if (thor.venue !== 'THORCHAIN') return null
  if (!(thor.amountOut > 0) || !(partner.amountOut > 0)) return null
  if (thor.to !== partner.from) return null
  const minOut = partner.amountOut * (1 - FLOAT_BUFFER)
  return {
    kind: 'chain',
    legs: [thor, partner],
    expectedOut: partner.amountOut,
    minOut,
    etaSeconds: thor.etaSeconds + partner.etaSeconds,
    float: true
  }
}

export function pickBestRoute(routes: Array<RouteQuote | null | undefined>): RouteQuote | null {
  let best: RouteQuote | null = null
  for (const route of routes) {
    if (!route || !(route.expectedOut > 0) || !(route.minOut > 0)) continue
    if (!best || route.expectedOut > best.expectedOut) best = route
  }
  return best
}
