'use client'

import { usdEstimate } from '@/lib/bazaar/money'
import { useXmrUsd } from './use-xmr-usd'

export function UsdEstimate({
  amount,
  suffix = '',
  className
}: {
  amount: string
  suffix?: string
  className?: string
}) {
  const rate = useXmrUsd()
  const text = usdEstimate(amount, rate)
  if (!text) return null
  return (
    <span className={className}>
      {text}
      {suffix}
    </span>
  )
}
