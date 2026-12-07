'use client'

import { useEffect, useState } from 'react'
import { useAssetFrom, useSwap } from '@/hooks/use-swap'
import type { RouteQuote } from '@/lib/hop/router'
import { cn } from '@/lib/utils'

const TARGETS = ['FIRO', 'XMR'] as const
const SOURCES = ['RUNE', 'BTC', 'LTC', 'ETH', 'DOGE'] as const
const VENUE: Record<string, string> = {
  THORCHAIN: 'THORChain',
  WIZARDSWAP: 'WizardSwap',
  SIDESHIFT: 'SideShift',
  CHANGENOW: 'ChangeNOW',
  EXOLIX: 'Exolix',
  SIMPLESWAP: 'SimpleSwap',
  STEALTHEX: 'StealthEX',
  TROCADOR: 'Trocador'
}

type Order = {
  depositAddress: string
  memo: string
  chain: string
  asset: string
  amount: string
  partnerId: string
  partnerName: string
  expectedOut: number
}

type Live = { thor: string; partner: string | null }

function minutes(seconds: number) {
  const mins = Math.max(1, Math.round(seconds / 60))
  return mins < 60 ? `${mins} min` : `${Math.round(mins / 60)} h`
}

function amountText(value: number) {
  if (value >= 100) return value.toLocaleString(undefined, { maximumFractionDigits: 2 })
  if (value >= 1) return value.toLocaleString(undefined, { maximumFractionDigits: 4 })
  return value.toLocaleString(undefined, { maximumFractionDigits: 6 })
}

export function HopRoute() {
  const assetFrom = useAssetFrom()
  const { valueFrom } = useSwap()
  const linked = assetFrom?.ticker || ''
  const linkedAmount = valueFrom.toSignificant()
  const [source, setSource] = useState<(typeof SOURCES)[number]>('RUNE')
  const [ownAmount, setOwnAmount] = useState('4')
  const from = linked || source
  const amount = linked && Number(linkedAmount) > 0 ? linkedAmount : ownAmount
  const [target, setTarget] = useState<(typeof TARGETS)[number] | null>(null)
  const [route, setRoute] = useState<RouteQuote | null>(null)
  const [loading, setLoading] = useState(false)
  const [empty, setEmpty] = useState(false)
  const [payout, setPayout] = useState('')
  const [refund, setRefund] = useState('')
  const [order, setOrder] = useState<Order | null>(null)
  const [busy, setBusy] = useState(false)
  const [tx, setTx] = useState('')
  const [live, setLive] = useState<Live | null>(null)

  useEffect(() => {
    setRoute(null)
    setOrder(null)
    setEmpty(false)
    setLive(null)
    if (!target || !from || from === target || !(Number(amount) > 0)) return
    let active = true
    setLoading(true)
    const timer = window.setTimeout(() => {
      void fetch('/api/hop/quote', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ from, to: target, amount })
      })
        .then(res => (res.ok ? res.json() : null))
        .then(data => {
          if (!active) return
          const next = data?.route as RouteQuote | null
          setRoute(next && next.legs?.length ? next : null)
          setEmpty(!next?.legs?.length)
        })
        .catch(() => {
          if (active) {
            setRoute(null)
            setEmpty(true)
          }
        })
        .finally(() => {
          if (active) setLoading(false)
        })
    }, 350)
    return () => {
      active = false
      window.clearTimeout(timer)
    }
  }, [from, target, amount])

  useEffect(() => {
    if (!order) return
    let active = true
    const pull = () => {
      const params = new URLSearchParams({ partner: route?.legs[1]?.venue || route?.legs[0]?.venue || '', id: order.partnerId })
      if (/^[0-9a-fA-F]{64}$/.test(tx.trim())) params.set('tx', tx.trim())
      void fetch(`/api/hop/status?${params.toString()}`)
        .then(res => (res.ok ? res.json() : null))
        .then(data => {
          if (active && data) setLive({ thor: String(data.thor || 'waiting'), partner: data.partner ? String(data.partner) : null })
        })
        .catch(() => undefined)
    }
    pull()
    const timer = window.setInterval(pull, 20_000)
    return () => {
      active = false
      window.clearInterval(timer)
    }
  }, [order, tx, route])

  const confirm = async () => {
    if (!route || !target) return
    const chain = route.kind === 'chain' ? route.legs[0] : null
    const partnerLeg = route.legs[route.legs.length - 1]
    setBusy(true)
    try {
      const res = await fetch('/api/hop/order', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          from,
          to: target,
          amount,
          bridge: chain ? chain.to : from,
          partner: partnerLeg.venue,
          payoutAddress: payout.trim(),
          refundAddress: refund.trim()
        })
      })
      const data = await res.json()
      setOrder(data?.order ?? null)
    } catch {
      setOrder(null)
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="hop-route" aria-label="Multi-hop route">
      <div className="mb-2 flex items-center justify-between gap-2">
        <h2 className="text-txt-high-contrast text-sm font-semibold">Route beyond the pools</h2>
        <span className="text-txt-label-small text-[10px] tracking-wide uppercase">One deposit</span>
      </div>
      <p className="text-txt-med-contrast mb-3 text-xs leading-relaxed">
        If THORChain has no pool, the quote chains a THORChain swap into a no-account partner. Leprechaun Swap never holds the coins. XMR is listed here only as a target to quote, not as a pool.
      </p>
      {!linked && (
        <div className="mb-3 flex flex-wrap items-center gap-2">
          {SOURCES.map(ticker => (
            <button key={ticker} type="button" className={cn('hop-chip', from === ticker && 'is-on')} onClick={() => setSource(ticker)}>
              {ticker}
            </button>
          ))}
          <input className="hop-input hop-amount" value={ownAmount} inputMode="decimal" onChange={event => setOwnAmount(event.target.value)} aria-label="Amount" />
        </div>
      )}
      <div className="flex gap-2">
        {TARGETS.filter(ticker => ticker !== from).map(ticker => (
          <button key={ticker} type="button" className={cn('hop-chip', target === ticker && 'is-on')} onClick={() => setTarget(target === ticker ? null : ticker)}>
            {ticker}
          </button>
        ))}
      </div>

      {loading && <p className="text-txt-label-small mt-3 text-xs">Quoting {from} to {target}…</p>}
      {empty && !loading && <p className="text-txt-med-contrast mt-3 text-xs leading-relaxed">No route for this amount. A smaller size often clears partner minimums and liquidity.</p>}

      {route && (
        <div className="mt-3 space-y-3">
          <ol className="flex flex-wrap items-center gap-1.5">
            <li className="hop-pill">{route.legs[0].from}</li>
            {route.legs.map(leg => (
              <li key={`${leg.venue}-${leg.to}`} className="contents">
                <span className="text-txt-label-small text-xs">→</span>
                <li className="hop-pill">
                  {leg.to}
                  <span>via {VENUE[leg.venue] || leg.venue}</span>
                </li>
              </li>
            ))}
          </ol>
          <div className="grid grid-cols-2 gap-2 text-xs">
            <div>
              <div className="text-txt-label-small">Estimated {route.legs.at(-1)?.to}</div>
              <div className="text-txt-high-contrast font-semibold tabular-nums">{amountText(route.expectedOut)}</div>
            </div>
            <div>
              <div className="text-txt-label-small">If the float moves</div>
              <div className="text-txt-high-contrast font-semibold tabular-nums">{amountText(route.minOut)} – {amountText(route.expectedOut)}</div>
            </div>
            <div>
              <div className="text-txt-label-small">ETA</div>
              <div className="text-txt-high-contrast font-semibold">{minutes(route.etaSeconds)}</div>
            </div>
            <div>
              <div className="text-txt-label-small">Fees</div>
              <div className="text-txt-high-contrast font-semibold">Inside both quotes</div>
            </div>
          </div>
          {route.float && (
            <p className="text-txt-med-contrast text-xs leading-relaxed">
              Leg 2 floats. The range above keeps a 3% cushion plus THORChain slippage, so the partner is quoted on less than the pool&apos;s expected output. It can still finish outside that range.
            </p>
          )}
          <ol className="hop-tracker" aria-label="Swap status">
            <li data-state={live?.thor || 'waiting'}>
              <span />
              Leg 1 · {route.legs[0].from} to {route.legs[0].to} via {VENUE[route.legs[0].venue] || route.legs[0].venue}
              <em>{live?.thor || 'waiting'}</em>
            </li>
            {route.legs[1] && (
              <li data-state={live?.partner || 'waiting'}>
                <span />
                Leg 2 · {route.legs[1].from} to {route.legs[1].to} via {VENUE[route.legs[1].venue] || route.legs[1].venue}
                <em>{live?.partner || 'waiting'}</em>
              </li>
            )}
          </ol>

          {!order && (
            <div className="space-y-2">
              <label className="block text-xs">
                <span className="text-txt-label-small">{target} payout address</span>
                <input className="hop-input" value={payout} onChange={event => setPayout(event.target.value)} autoComplete="off" spellCheck={false} />
              </label>
              <label className="block text-xs">
                <span className="text-txt-label-small">Refund address for the bridge coin</span>
                <input className="hop-input" value={refund} onChange={event => setRefund(event.target.value)} autoComplete="off" spellCheck={false} />
              </label>
              <button type="button" className="hop-go" disabled={busy || payout.trim().length < 10} onClick={() => void confirm()}>
                {busy ? 'Opening the deposit…' : 'One deposit'}
              </button>
            </div>
          )}

          {order && (
            <div className="space-y-3">
              <p className="text-txt-high-contrast text-xs leading-relaxed">
                Send {order.amount} {order.asset} once, to the address below{order.memo ? ' with the memo' : ''}. That single deposit is the whole swap.
              </p>
              <div className="hop-deposit">
                <span className="text-txt-label-small text-[10px] uppercase">{order.chain} deposit</span>
                <code>{order.depositAddress}</code>
                {order.memo && (
                  <>
                    <span className="text-txt-label-small text-[10px] uppercase">Memo</span>
                    <code>{order.memo}</code>
                  </>
                )}
              </div>
              <label className="block text-xs">
                <span className="text-txt-label-small">THORChain tx hash, once you have broadcast it</span>
                <input className="hop-input" value={tx} onChange={event => setTx(event.target.value)} autoComplete="off" spellCheck={false} />
              </label>
              <p className="text-txt-med-contrast text-xs leading-relaxed">
                If leg 1 cannot pay the partner, THORChain refunds {from} to the address that sent it. If leg 2 fails, {order.partnerName} returns the bridge coin to the refund address you entered. Leave that blank only if you accept that a failed second leg may not find its way back.
              </p>
            </div>
          )}
        </div>
      )}
    </section>
  )
}
