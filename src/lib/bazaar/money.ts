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

function toPico(value: string): bigint {
  const [whole, fraction = ''] = value.split('.')
  return BigInt(whole || '0') * 1_000_000_000_000n + BigInt((fraction + '000000000000').slice(0, 12))
}

function fromPico(pico: bigint): string {
  const raw = pico.toString().padStart(13, '0')
  const whole = raw.slice(0, -12).replace(/^0+(?=\d)/, '')
  const fraction = raw.slice(-12).replace(/0+$/, '')
  return fraction ? `${whole}.${fraction}` : whole
}

/** Multiply a 12-decimal XMR amount by a whole quantity without floating-point drift. */
export function multiplyXmr(amount: string, quantity: number): string {
  if (!Number.isInteger(quantity) || quantity < 1) throw new Error('Quantity must be a whole number of at least 1.')
  return fromPico(toPico(amount) * BigInt(quantity))
}
