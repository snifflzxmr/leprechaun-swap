import { RISK, type Currency, type RiskId } from '@/lib/signals/profiles'
import type { SignalSide } from '@/lib/signals/types'

export type SpotPlan = {
  signal: SignalSide
  price: number
  holdings: number
  budget: number
  currency: Currency
  /** Fraction of the cash budget. Always between 0 and 1. Spot only. */
  size: number
  deploy: number
  starter: number
  ladder1: number
  ladder2: number
  holdingsValue: number
  buysPaused: boolean
}

export function parseAmount(value: string): number | null {
  const trimmed = value.trim()
  if (!trimmed) return null
  if (!/^\d+(\.\d+)?$/.test(trimmed)) return null
  const amount = Number(trimmed)
  if (!Number.isFinite(amount) || amount < 0 || amount > 1e12) return null
  return amount
}

/** Splits a cash budget the person typed on this device. It does not borrow and it does not place an order. */
export function planSpot(input: {
  signal: SignalSide
  price: number
  holdings: number
  budget: number
  risk: RiskId
  currency: Currency
}): SpotPlan {
  const size = RISK[input.risk].size
  const buysPaused = input.signal === 'SELL'
  const deploy = buysPaused ? 0 : input.budget * size
  return {
    signal: input.signal,
    price: input.price,
    holdings: input.holdings,
    budget: input.budget,
    currency: input.currency,
    size,
    deploy,
    starter: deploy * 0.4,
    ladder1: deploy * 0.35,
    ladder2: deploy * 0.25,
    holdingsValue: input.holdings * input.price,
    buysPaused
  }
}
