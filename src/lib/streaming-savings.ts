import Decimal from 'decimal.js'

export type StreamingSavings = {
  direction: 'more' | 'less' | 'same'
  amount: string
  percent: string
}

/**
 * Output difference between a streaming quote and a single-trade quote.
 * Both amounts come from the swap quote API. Returns null when either is missing or not a positive number.
 */
export function streamingSavings(streamingAmount: string | undefined, singleAmount: string | undefined): StreamingSavings | null {
  if (!streamingAmount || !singleAmount) return null

  let streaming: Decimal
  let single: Decimal
  try {
    streaming = new Decimal(streamingAmount)
    single = new Decimal(singleAmount)
  } catch {
    return null
  }

  if (!streaming.isFinite() || !single.isFinite() || streaming.lte(0) || single.lte(0)) return null

  const diff = streaming.minus(single)
  if (diff.abs().div(single).lt('0.0000005')) {
    return { direction: 'same', amount: '0', percent: '0' }
  }

  const percent = diff.abs().div(single).mul(100)
  return {
    direction: diff.gt(0) ? 'more' : 'less',
    amount: trimDecimal(diff.abs().toSignificantDigits(6).toFixed()),
    percent: trimDecimal(percent.toSignificantDigits(3).toFixed())
  }
}

function trimDecimal(value: string): string {
  if (!value.includes('.')) return value
  return value.replace(/0+$/, '').replace(/\.$/, '')
}

/** Best (largest) expected output among quote routes. */
export function bestExpectedOutput(amounts: readonly string[]): string | null {
  let best: Decimal | null = null
  for (const amount of amounts) {
    if (!amount) continue
    let value: Decimal
    try {
      value = new Decimal(amount)
    } catch {
      continue
    }
    if (!value.isFinite() || value.lte(0)) continue
    if (!best || value.gt(best)) best = value
  }
  return best ? best.toFixed() : null
}
