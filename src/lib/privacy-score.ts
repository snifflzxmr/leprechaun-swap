// Privacy score for one swap quote.
//
// The score is a heuristic, not a measurement. It only looks at fields the
// quote already carries (assets, legs, providers, memo, streaming). It does
// not invent a route, and it does not add Monero when the quote has none.
// When a quote does include Monero, or shielded Zcash, the score rises on its
// own, so Stealth mode prefers that route without a separate allow-list.
//
// Points start at 3 (an ordinary one-protocol swap that publishes a memo):
//   +3  Monero, or shielded Zcash, anywhere in the path (once)
//   +1  one or both ends are that kind of privacy asset
//   +1  no memo on a public source chain
//   +1  a private provider (the provider still sees the order)
//   -1  memo on a public source chain
//   -1  streaming on a public source chain
//   -1  two or more protocol families
//   -1  three or more hops, unless Monero or shielded Zcash is in the path
// Clamped to 1–5. Grades: 5 A, 4 B, 3 C, 2 D, 1 F.

export type PrivacyFactorId =
  | 'bothPublic'
  | 'onePublic'
  | 'neitherPublic'
  | 'xmr'
  | 'zecShielded'
  | 'zecTransparent'
  | 'oneProtocol'
  | 'manyProtocols'
  | 'privateProvider'
  | 'memo'
  | 'memoless'
  | 'streaming'
  | 'extraHops'

export type PrivacyFactor = { id: PrivacyFactorId; count?: number }

export type PrivacyGrade = 'A' | 'B' | 'C' | 'D' | 'F'

export type PrivacyScore = {
  clovers: 1 | 2 | 3 | 4 | 5
  grade: PrivacyGrade
  factors: PrivacyFactor[]
  hops: number
  protocols: number
}

export type RouteKind = 'native' | 'streamed' | 'maya' | 'private' | 'multi'

export type QuoteLike = {
  sellAsset: string
  buyAsset: string
  expectedBuyAmount: string
  providers?: readonly string[]
  memo?: string
  destinationMemo?: string
  estimatedTime?: { total?: number }
  legs?: readonly { sellAsset?: string; buyAsset?: string; provider?: string }[]
  meta?: {
    assets?: readonly { asset?: string }[]
    tags?: readonly string[]
    maxStreamingQuantity?: number
    streamingInterval?: number
    houdini?: { swapName?: string } | null
    chainflip?: { sellAsset?: { asset?: string }; buyAsset?: { asset?: string } } | null
    garden?: { sellAsset?: string; buyAsset?: string } | null
    near?: { sellAsset?: string; buyAsset?: string } | null
  } | null
}

const GRADES: PrivacyGrade[] = ['F', 'D', 'C', 'B', 'A']
const ASSET_ID = /\b[A-Z][A-Z0-9]{1,12}\.[A-Z][A-Z0-9]{1,12}(?:-[A-Z0-9]+)?\b/g

type ParsedAsset = { chain: string; ticker: string; raw: string }

function parseAsset(id: string): ParsedAsset {
  const raw = id.trim().toUpperCase()
  const [chain = '', rest = ''] = raw.split('.')
  const ticker = (rest || chain).split('-')[0] ?? ''
  return { chain, ticker, raw }
}

function isXmr(asset: ParsedAsset): boolean {
  return asset.chain === 'XMR' || asset.ticker === 'XMR'
}

function isZec(asset: ParsedAsset): boolean {
  return asset.chain === 'ZEC' || asset.ticker === 'ZEC'
}

function assetIdsInText(text: string | undefined): string[] {
  if (!text) return []
  return text.toUpperCase().match(ASSET_ID) ?? []
}

function pushId(out: string[], value: unknown) {
  if (typeof value === 'string' && value.trim()) out.push(value)
}

export function collectAssetIds(route: QuoteLike): string[] {
  const out: string[] = []
  pushId(out, route.sellAsset)
  pushId(out, route.buyAsset)
  for (const id of assetIdsInText(route.memo)) out.push(id)
  for (const id of assetIdsInText(route.destinationMemo)) out.push(id)
  for (const leg of route.legs ?? []) {
    pushId(out, leg.sellAsset)
    pushId(out, leg.buyAsset)
  }
  for (const asset of route.meta?.assets ?? []) pushId(out, asset.asset)
  const meta = route.meta
  pushId(out, meta?.chainflip?.sellAsset?.asset)
  pushId(out, meta?.chainflip?.buyAsset?.asset)
  pushId(out, meta?.garden?.sellAsset)
  pushId(out, meta?.garden?.buyAsset)
  pushId(out, meta?.near?.sellAsset)
  pushId(out, meta?.near?.buyAsset)
  for (const id of assetIdsInText(meta?.houdini?.swapName)) out.push(id)
  return out
}

function shieldedMention(route: QuoteLike, assets: ParsedAsset[]): boolean {
  const blob = [route.memo, route.destinationMemo, route.meta?.houdini?.swapName, ...assets.map(asset => asset.raw)]
    .filter(Boolean)
    .join(' ')
    .toUpperCase()
  if (blob.includes('SHIELDED') || blob.includes('ORCHARD') || blob.includes('SAPLING') || blob.includes('ZADDR')) return true
  return /\bZS1[A-Z0-9]{10,}/.test(blob)
}

function familyOf(provider: string): string {
  const name = provider.toUpperCase()
  if (name.includes('HOUDINI')) return 'PRIVATE'
  if (name.includes('MAYA')) return 'MAYA'
  if (name.includes('THOR')) return 'NATIVE'
  return name || 'OTHER'
}

export function routeKind(providers: readonly string[] | undefined): RouteKind {
  const list = providers ?? []
  const families = new Set(list.map(familyOf))
  if (families.size > 1) return 'multi'
  if (families.has('PRIVATE')) return 'private'
  if (list.some(provider => provider.toUpperCase().includes('STREAMING'))) return 'streamed'
  if (families.has('MAYA')) return 'maya'
  return 'native'
}

function hopCount(route: QuoteLike): number {
  if (route.legs && route.legs.length > 0) return route.legs.length
  const listed = route.meta?.assets?.map(asset => asset.asset).filter((asset): asset is string => !!asset) ?? []
  if (listed.length >= 2) return listed.length - 1
  return route.sellAsset.toUpperCase() === route.buyAsset.toUpperCase() ? 1 : 2
}

function isStreaming(route: QuoteLike): boolean {
  if ((route.providers ?? []).some(provider => provider.toUpperCase().includes('STREAMING'))) return true
  if ((route.meta?.streamingInterval ?? 0) > 0) return true
  return (route.meta?.tags ?? []).some(tag => tag.toUpperCase().includes('STREAM'))
}

function outputOf(amount: string): number {
  const value = Number(amount)
  return Number.isFinite(value) ? value : 0
}

function clampClovers(points: number): 1 | 2 | 3 | 4 | 5 {
  return Math.min(5, Math.max(1, Math.round(points))) as 1 | 2 | 3 | 4 | 5
}

export function scoreRoute(route: QuoteLike): PrivacyScore {
  const assets = collectAssetIds(route).map(parseAsset)
  const sell = parseAsset(route.sellAsset)
  const buy = parseAsset(route.buyAsset)
  const shielded = shieldedMention(route, assets)
  const hasXmr = assets.some(isXmr) || isXmr(sell) || isXmr(buy)
  const hasZec = assets.some(isZec) || isZec(sell) || isZec(buy)
  const hasShieldedZec = hasZec && shielded
  const strong = (asset: ParsedAsset) => isXmr(asset) || (isZec(asset) && shielded)
  const privateEnds = [sell, buy].filter(strong).length
  const sourcePrivate = strong(sell)
  const families = new Set((route.providers ?? []).map(familyOf))
  const protocols = Math.max(1, families.size)
  const hops = hopCount(route)
  const memo = [route.memo, route.destinationMemo].some(value => !!value && value.trim().length > 0)
  const streaming = isStreaming(route)
  const privateProvider = families.has('PRIVATE') || !!route.meta?.houdini

  let points = 3
  const factors: PrivacyFactor[] = []

  if (privateEnds === 0) factors.push({ id: 'bothPublic' })
  else if (privateEnds === 1) {
    factors.push({ id: 'onePublic' })
    points += 1
  } else {
    factors.push({ id: 'neitherPublic' })
    points += 1
  }

  if (hasXmr) factors.push({ id: 'xmr' })
  if (hasShieldedZec) factors.push({ id: 'zecShielded' })
  else if (hasZec) factors.push({ id: 'zecTransparent' })
  if (hasXmr || hasShieldedZec) points += 3

  if (protocols === 1) factors.push({ id: 'oneProtocol' })
  else {
    factors.push({ id: 'manyProtocols', count: protocols })
    points -= 1
  }

  if (privateProvider) {
    factors.push({ id: 'privateProvider' })
    points += 1
  }

  if (!sourcePrivate && memo) {
    factors.push({ id: 'memo' })
    points -= 1
  } else if (!sourcePrivate && !memo) {
    factors.push({ id: 'memoless' })
    points += 1
  }

  if (!sourcePrivate && streaming) {
    factors.push({ id: 'streaming' })
    points -= 1
  }

  if (hops >= 3 && !hasXmr && !hasShieldedZec) {
    factors.push({ id: 'extraHops', count: hops })
    points -= 1
  }

  const clovers = clampClovers(points)
  return { clovers, grade: GRADES[clovers - 1] ?? 'F', factors, hops, protocols }
}

export function percentBelowBest(selected: string, best: string): number {
  const left = outputOf(selected)
  const right = outputOf(best)
  if (right <= 0 || left >= right) return 0
  return Math.round(((right - left) / right) * 1000) / 10
}

export type RankedRoute<T> = {
  route: T
  privacy: PrivacyScore
  kind: RouteKind
  output: number
}

export type RankedRoutes<T> = {
  ordered: RankedRoute<T>[]
  selected?: RankedRoute<T>
  bestRate?: RankedRoute<T>
}

function byRate<T>(left: RankedRoute<T>, right: RankedRoute<T>): number {
  return right.output - left.output || right.privacy.clovers - left.privacy.clovers
}

function byPrivacy<T>(left: RankedRoute<T>, right: RankedRoute<T>): number {
  return right.privacy.clovers - left.privacy.clovers || right.output - left.output
}

function isNativeProvider(provider: string | undefined, streaming: boolean): boolean {
  if (!provider) return false
  const name = provider.toUpperCase()
  if (!name.includes('THOR')) return false
  return streaming ? name.includes('STREAMING') : !name.includes('STREAMING')
}

export function rankRoutes<T extends QuoteLike>(
  routes: readonly T[],
  options: { mode: 'rate' | 'stealth'; preferNative?: boolean }
): RankedRoutes<T> {
  const ranked = routes.map(route => ({
    route,
    privacy: scoreRoute(route),
    kind: routeKind(route.providers),
    output: outputOf(route.expectedBuyAmount)
  }))
  const rateOrder = [...ranked].sort(byRate)
  const privacyOrder = [...ranked].sort(byPrivacy)
  let selected = options.mode === 'stealth' ? privacyOrder[0] : rateOrder[0]

  if (options.mode === 'rate' && options.preferNative) {
    const streaming = ranked.find(item => isNativeProvider(item.route.providers?.[0], true))
    const plain = ranked.find(item => isNativeProvider(item.route.providers?.[0], false))
    selected = streaming ?? plain ?? selected
  }

  return { ordered: options.mode === 'stealth' ? privacyOrder : rateOrder, selected, bestRate: rateOrder[0] }
}
