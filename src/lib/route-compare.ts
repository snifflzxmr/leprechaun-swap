import Decimal from 'decimal.js'

// Side-by-side THORChain and Maya quotes. Both numbers come from the quote the page already asked for.
// A provider that did not return a route is left out; nothing is invented.

export type ProviderQuote = {
  providers?: string[]
  expectedBuyAmount: string
}

export type ProviderFamily = 'thor' | 'maya'

export type ProviderComparison<T extends ProviderQuote> = {
  thor: T
  maya: T
  better: ProviderFamily
  saveAmount: string
}

export function providerFamily(providers: string[] | undefined): ProviderFamily | null {
  const names = (providers ?? []).map(name => name.toUpperCase())
  if (names.some(name => name.includes('MAYA'))) return 'maya'
  if (names.some(name => name.includes('THOR'))) return 'thor'
  return null
}

function amountOf(value: string): Decimal | null {
  try {
    const amount = new Decimal(value)
    if (!amount.isFinite() || amount.lte(0)) return null
    return amount
  } catch {
    return null
  }
}

export function compareProviders<T extends ProviderQuote>(routes: T[]): ProviderComparison<T> | null {
  let thor: { route: T; amount: Decimal } | undefined
  let maya: { route: T; amount: Decimal } | undefined

  for (const route of routes) {
    const family = providerFamily(route.providers)
    const amount = amountOf(route.expectedBuyAmount)
    if (!family || !amount) continue
    const best = family === 'thor' ? thor : maya
    if (!best || amount.gt(best.amount)) {
      const next = { route, amount }
      if (family === 'thor') thor = next
      else maya = next
    }
  }

  if (!thor || !maya) return null
  const better: ProviderFamily = thor.amount.gte(maya.amount) ? 'thor' : 'maya'
  const save = (better === 'thor' ? thor.amount : maya.amount).minus(better === 'thor' ? maya.amount : thor.amount)
  return {
    thor: thor.route,
    maya: maya.route,
    better,
    saveAmount: save.lte(0) ? '0' : save.toSignificantDigits(8).toFixed()
  }
}
