'use client'

import { useEffect, useState } from 'react'
import type { NetworkHealth } from '@/lib/network-health'

function money(value: number) {
  if (value >= 1_000_000_000) return `$${(value / 1_000_000_000).toFixed(2)}b`
  if (value >= 1_000_000) return `$${(value / 1_000_000).toFixed(1)}m`
  if (value >= 1_000) return `$${(value / 1_000).toFixed(0)}k`
  return `$${value.toFixed(0)}`
}

export function NetworkHealthPanel() {
  const [health, setHealth] = useState<NetworkHealth | null>(null)

  useEffect(() => {
    let active = true
    const pull = () => {
      void fetch('/api/network/health')
        .then(res => (res.ok ? res.json() : null))
        .then(data => {
          if (active && data?.chains) setHealth(data as NetworkHealth)
        })
        .catch(() => undefined)
    }
    const pullIfVisible = () => {
      if (document.visibilityState === 'hidden') return
      pull()
    }
    pullIfVisible()
    const timer = window.setInterval(pullIfVisible, 60_000)
    document.addEventListener('visibilitychange', pullIfVisible)
    return () => {
      active = false
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', pullIfVisible)
    }
  }, [])

  const links = (
    <p className="text-sm">
      <a className="text-green-contrast underline underline-offset-2" href="/rescue">
        Chain paused or a swap stuck? Open rescue
      </a>
      <span className="text-txt-label-small"> · </span>
      <a className="text-green-contrast underline underline-offset-2" href="/pools">
        All pool stats
      </a>
    </p>
  )

  if (!health) {
    return (
      <section className="mt-8 space-y-4" aria-label="THORChain health">
        {links}
        <p className="text-txt-label-small text-sm">Reading the network…</p>
      </section>
    )
  }

  return (
    <section className="mt-8 space-y-4" aria-label="THORChain health">
      {links}
      <div className="flex flex-wrap gap-3 text-sm">
        <span className="bg-modal rounded-full border px-3 py-1">Swap queue {health.swapQueue}</span>
        <span className="bg-modal rounded-full border px-3 py-1">Outbound queue {health.outboundQueue}</span>
      </div>
      <div className="grid gap-2 sm:grid-cols-2">
        {health.chains.map(chain => (
          <div key={chain.chain} className="bg-modal flex items-center justify-between rounded-xl border px-3 py-2 text-sm">
            <span className="text-txt-high-contrast font-semibold">{chain.chain}</span>
            <span className="text-txt-label-small text-xs">
              {chain.trading === 'paused' ? 'trading paused' : 'trading'} · {chain.signing === 'paused' ? 'signing paused' : 'signing'}
            </span>
          </div>
        ))}
      </div>
      <div className="bg-modal overflow-hidden rounded-2xl border">
        <table className="w-full text-left text-sm">
          <thead className="text-txt-label-small text-xs">
            <tr>
              <th className="px-3 py-2 font-medium">Pool</th>
              <th className="px-3 py-2 font-medium">Depth</th>
              <th className="px-3 py-2 font-medium">24h volume</th>
            </tr>
          </thead>
          <tbody>
            {health.pools.map(pool => (
              <tr key={pool.asset} className="border-t border-[var(--hairline)]">
                <td className="text-txt-high-contrast px-3 py-2">{pool.asset}</td>
                <td className="px-3 py-2 tabular-nums">{money(pool.depthUsd)}</td>
                <td className="px-3 py-2 tabular-nums">{money(pool.volume24h)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  )
}
