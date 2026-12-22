export const XMR_USD_RATE = Number(process.env.XMR_USD_RATE || '168.40')

export function usdEstimate(amount: string): string {
  const n = Number(amount)
  if (!Number.isFinite(n)) return '—'
  return (n * XMR_USD_RATE).toLocaleString('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 2 })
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
