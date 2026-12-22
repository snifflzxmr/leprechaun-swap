const usdFormat = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: 2, maximumFractionDigits: 2 })

/** Format an XMR amount in USD from a live rate. Returns null when the rate is missing. */
export function usdEstimate(amount: string, rate: number | null | undefined): string | null {
  if (rate == null || !Number.isFinite(rate) || rate <= 0) return null
  const n = Number(amount)
  if (!Number.isFinite(n)) return null
  return usdFormat.format(n * rate)
}

export function compareXmr(a: string, b: string): number {
  const toPico = (value: string) => {
    const [i, f = ''] = value.split('.')
    return BigInt(i || '0') * 1_000_000_000_000n + BigInt((f + '000000000000').slice(0, 12))
  }
  const left = toPico(a)
  const right = toPico(b)
  return left === right ? 0 : left < right ? -1 : 1
}

export function validAmount(value: string): boolean {
  return /^\d+(\.\d{1,12})?$/.test(value) && compareXmr(value, '0') > 0
}
