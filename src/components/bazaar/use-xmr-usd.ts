'use client'

import { useEffect, useState } from 'react'

const REFRESH_MS = 60_000

let cachedUsd: number | null = null
let started = false
const listeners = new Set<(usd: number | null) => void>()

function publish(next: number | null) {
  cachedUsd = next
  for (const listener of listeners) listener(next)
}

async function loadLiveUsd() {
  try {
    const res = await fetch('/api/xmr-price')
    if (!res.ok) {
      if (cachedUsd == null) publish(null)
      return
    }
    const data = (await res.json()) as { usd?: unknown }
    if (typeof data.usd === 'number' && Number.isFinite(data.usd) && data.usd > 0) {
      publish(data.usd)
      return
    }
    if (cachedUsd == null) publish(null)
  } catch {
    if (cachedUsd == null) publish(null)
  }
}

function startLiveUsd() {
  if (started || typeof window === 'undefined') return
  started = true
  const tick = () => {
    if (document.visibilityState === 'hidden') return
    void loadLiveUsd()
  }
  tick()
  window.setInterval(tick, REFRESH_MS)
  document.addEventListener('visibilitychange', tick)
}

/** Live XMR/USD from the same `/api/xmr-price` feed as the top ticker bar. */
export function useXmrUsd(): number | null {
  const [usd, setUsd] = useState<number | null>(cachedUsd)

  useEffect(() => {
    listeners.add(setUsd)
    startLiveUsd()
    setUsd(cachedUsd)
    return () => {
      listeners.delete(setUsd)
    }
  }, [])

  return usd
}
