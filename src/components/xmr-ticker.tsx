'use client'

import { useEffect, useRef, useState } from 'react'
import { usePathname } from 'next/navigation'
import { MoneroMark } from '@/components/monero-mark'

type Quote = { usd: number; change24h: number; sparkline: number[] }

const REFRESH_MS = 60_000
const usdFormat = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: 2, maximumFractionDigits: 2 })

function Sparkline({ values, up }: { values: number[]; up: boolean }) {
  const width = 72
  const height = 22
  const min = Math.min(...values)
  const max = Math.max(...values)
  const span = max - min || 1
  const points = values.map((value, index) => {
    const x = (index / (values.length - 1)) * width
    const y = height - ((value - min) / span) * (height - 4) - 2
    return `${x.toFixed(2)} ${y.toFixed(2)}`
  })
  const line = `M${points.join(' L')}`
  const area = `${line} L${width} ${height} L0 ${height} Z`
  return (
    <svg className="xmr-spark" viewBox={`0 0 ${width} ${height}`} data-dir={up ? 'up' : 'down'} aria-hidden="true">
      <path className="xmr-spark-fill" d={area} />
      <path className="xmr-spark-line" d={line} fill="none" />
    </svg>
  )
}

export function XmrTicker() {
  const path = usePathname() || ''
  const hidden = path === '/widget' || path.startsWith('/widget/')
  const [quote, setQuote] = useState<Quote | null>(null)
  const [tick, setTick] = useState<'up' | 'down' | null>(null)
  const previous = useRef<number | null>(null)

  useEffect(() => {
    if (hidden) return
    let active = true
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches

    const load = async () => {
      try {
        const res = await fetch('/api/xmr-price')
        if (!res.ok) return
        const data = (await res.json()) as Partial<Quote>
        if (!active || typeof data.usd !== 'number' || typeof data.change24h !== 'number') return
        const next: Quote = {
          usd: data.usd,
          change24h: data.change24h,
          sparkline: Array.isArray(data.sparkline) ? data.sparkline.filter(value => typeof value === 'number') : []
        }
        if (!reduced && previous.current !== null && next.usd !== previous.current) {
          setTick(next.usd > previous.current ? 'up' : 'down')
        }
        previous.current = next.usd
        setQuote(next)
      } catch {
        // Keep the last quote. A dash only shows when we have never had one.
      }
    }

    const tick = () => {
      if (document.visibilityState === 'hidden') return
      void load()
    }
    tick()
    const timer = window.setInterval(tick, REFRESH_MS)
    document.addEventListener('visibilitychange', tick)
    return () => {
      active = false
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', tick)
    }
  }, [hidden])

  useEffect(() => {
    if (!tick) return
    const timer = window.setTimeout(() => setTick(null), 700)
    return () => window.clearTimeout(timer)
  }, [tick])

  if (hidden) return null

  const up = (quote?.change24h ?? 0) >= 0
  const price = quote ? usdFormat.format(quote.usd) : '—'
  const change = quote ? `${up ? '+' : ''}${quote.change24h.toFixed(2)}%` : '—'

  return (
    <div className="xmr-ticker-bar">
      <div className="xmr-ticker" data-state={quote ? (up ? 'up' : 'down') : 'idle'} data-tick={tick || undefined}>
        <MoneroMark filled className="xmr-mark" />
        <span className="xmr-name">
          XMR<span className="sr-only"> price</span>
        </span>
        <span className="xmr-live" aria-hidden="true" />
        <span className="xmr-price" data-tick={tick || undefined}>
          {price}
        </span>
        <span className="xmr-spark-slot">{quote && quote.sparkline.length > 1 ? <Sparkline values={quote.sparkline} up={up} /> : null}</span>
        <span className="xmr-change">{change}</span>
      </div>
    </div>
  )
}
