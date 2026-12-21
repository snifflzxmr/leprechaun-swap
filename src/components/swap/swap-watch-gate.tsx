'use client'

import { useEffect, useState, type ComponentType } from 'react'

function hasSavedTransactions() {
  try {
    const raw = localStorage.getItem('tc-transactions')
    if (!raw) return false
    const parsed = JSON.parse(raw) as { state?: { transactions?: unknown[] } }
    return Array.isArray(parsed.state?.transactions) && parsed.state.transactions.length > 0
  } catch {
    return false
  }
}

// Transaction polling pulls chain RPC helpers. Load it after first paint unless
// this browser already has a swap to watch.
export function SwapWatchGate() {
  const [Watch, setWatch] = useState<ComponentType | null>(null)

  useEffect(() => {
    let cancelled = false
    const load = () => {
      void import('@/components/swap/swap-watch').then(mod => {
        if (!cancelled) setWatch(() => mod.SwapWatch)
      })
    }

    if (hasSavedTransactions()) {
      load()
      return () => {
        cancelled = true
      }
    }

    const idle = window.requestIdleCallback?.(load, { timeout: 2500 })
    const timer = idle == null ? window.setTimeout(load, 1200) : undefined
    return () => {
      cancelled = true
      if (idle != null) window.cancelIdleCallback?.(idle)
      if (timer != null) window.clearTimeout(timer)
    }
  }, [])

  return Watch ? <Watch /> : null
}
