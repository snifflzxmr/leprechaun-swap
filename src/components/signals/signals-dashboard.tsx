'use client'

import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { SignalChart } from '@/components/signals/signal-chart'
import { ShareActions, SharePreviewSlot } from '@/components/signals/share-card'
import type { SignalAssetId } from '@/lib/signals/asset'
import { signalAsset } from '@/lib/signals/asset'
import { formatCompact, formatDay, formatPercent, formatPrice, formatUtc } from '@/lib/signals/format'
import { planSpot, parseAmount } from '@/lib/signals/planner'
import {
  CHART_RANGES,
  currencyLabel,
  parseCurrency,
  parseRange,
  parseRisk,
  parseTimeframe,
  RISK,
  TIMEFRAME,
  type ChartRange,
  type Currency,
  type RiskId,
  type TimeframeId
} from '@/lib/signals/profiles'
import { backtestSignals } from '@/lib/signals/backtest'
import { computeSignal, readingReasonsSum } from '@/lib/signals/score'
import { seriesFor, sliceRange } from '@/lib/signals/series'
import { cardStamp, sparkBars, type ShareView } from '@/lib/signals/share'
import { applyThreat, buildThreat } from '@/lib/signals/threat'
import { isSignalMarket, type NewsPayload, type SignalPayload, type SignalReading } from '@/lib/signals/types'

type Prefs = {
  currency: Currency
  risk: RiskId
  timeframe: TimeframeId
  range: ChartRange
  holdings: string
  budget: string
}

type HistoryRow = { at: string; signal: string; price: string; score: number; regime: string }

const DEFAULT_PREFS: Prefs = {
  currency: 'usd',
  risk: 'normal',
  timeframe: 'swing',
  range: 90,
  holdings: '',
  budget: ''
}

function storeGet(prefix: string, key: string): string | null {
  try {
    return localStorage.getItem(prefix + key)
  } catch {
    return null
  }
}

function storeSet(prefix: string, key: string, value: string) {
  try {
    localStorage.setItem(prefix + key, value)
  } catch {
    // Storage can be blocked. The reading still works for this visit.
  }
}

function loadPrefs(asset: SignalAssetId): Prefs {
  const prefix = signalAsset(asset).storagePrefix
  const stored = parseCurrency(storeGet(prefix, 'currency'))
  const currency = stored && signalAsset(asset).currencies.includes(stored) ? stored : DEFAULT_PREFS.currency
  return {
    currency,
    risk: parseRisk(storeGet(prefix, 'risk')) ?? DEFAULT_PREFS.risk,
    timeframe: parseTimeframe(storeGet(prefix, 'timeframe')) ?? DEFAULT_PREFS.timeframe,
    range: parseRange(storeGet(prefix, 'range')) ?? DEFAULT_PREFS.range,
    holdings: storeGet(prefix, 'holdings') ?? '',
    budget: storeGet(prefix, 'budget') ?? ''
  }
}

function loadHistory(asset: SignalAssetId): HistoryRow[] {
  try {
    const parsed: unknown = JSON.parse(storeGet(signalAsset(asset).storagePrefix, 'history') ?? '[]')
    if (!Array.isArray(parsed)) return []
    return parsed.filter(row => row && typeof row === 'object' && 'signal' in row).slice(0, 20) as HistoryRow[]
  } catch {
    return []
  }
}

function toneClass(tone: 'good' | 'bad' | 'warn'): string {
  if (tone === 'good') return 'text-green-contrast'
  if (tone === 'bad') return 'text-[var(--lucian)]'
  return 'text-[var(--eyebrow)]'
}

function callClass(signal: string): string {
  if (signal === 'BUY') return 'text-green-contrast'
  if (signal === 'SELL') return 'text-[var(--lucian)]'
  return 'text-[var(--eyebrow)]'
}

async function readBody(res: Response): Promise<unknown> {
  return res.json().catch(() => null)
}

function failureMessage(data: unknown, fallback: string): { error: string; failures: string[] } {
  if (!data || typeof data !== 'object') return { error: fallback, failures: [] }
  const row = data as { error?: unknown; failures?: unknown }
  const error = typeof row.error === 'string' ? row.error : fallback
  const failures = Array.isArray(row.failures) ? row.failures.filter((item): item is string => typeof item === 'string') : []
  return { error, failures }
}

export function SignalsDashboard({ lead, asset = 'xmr' }: { lead?: ReactNode; asset?: SignalAssetId }) {
  const copy = signalAsset(asset)
  const [prefs, setPrefs] = useState<Prefs | null>(null)
  const [market, setMarket] = useState<SignalPayload | null>(null)
  const [news, setNews] = useState<NewsPayload | null>(null)
  const [history, setHistory] = useState<HistoryRow[]>([])
  const [refresh, setRefresh] = useState(0)
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    setPrefs(loadPrefs(asset))
    setHistory(loadHistory(asset))
  }, [asset])

  const currency = prefs?.currency
  useEffect(() => {
    if (!currency) return
    const ctrl = new AbortController()
    setLoading(true)
    const marketUrl = asset === 'xmr' ? `/api/signals/market?currency=${currency}` : `/api/signals/market?asset=${asset}&currency=${currency}`
    void fetch(marketUrl, { signal: ctrl.signal, cache: 'no-store' })
      .then(async res => {
        const data = await readBody(res)
        if (ctrl.signal.aborted) return
        if (!res.ok) {
          const failure = failureMessage(data, 'The request was refused.')
          setMarket({ ok: false, currency, error: failure.error, failures: failure.failures })
          return
        }
        if (isSignalMarket(data)) {
          setMarket(data)
          return
        }
        if (data && typeof data === 'object' && 'ok' in data && data.ok === false) {
          const failure = failureMessage(data, 'The price response was not usable.')
          setMarket({ ok: false, currency, error: failure.error, failures: failure.failures })
          return
        }
        setMarket({ ok: false, currency, error: 'The price response was not usable.', failures: [] })
      })
      .catch(() => {
        if (!ctrl.signal.aborted) setMarket({ ok: false, currency, error: 'The request failed.', failures: [] })
      })
      .finally(() => {
        if (!ctrl.signal.aborted) setLoading(false)
      })
    return () => ctrl.abort()
  }, [currency, refresh, asset])

  useEffect(() => {
    const ctrl = new AbortController()
    if (!signalAsset(asset).feeds.length) {
      setNews({ ok: true, stale: false, fetchedAt: Date.now(), items: [] })
      return
    }
    const newsUrl = asset === 'xmr' ? '/api/signals/news' : `/api/signals/news?asset=${asset}`
    void fetch(newsUrl, { signal: ctrl.signal, cache: 'no-store' })
      .then(async res => {
        const data = await readBody(res)
        if (!ctrl.signal.aborted && data && typeof data === 'object' && 'items' in data && Array.isArray(data.items)) setNews(data as NewsPayload)
      })
      .catch(() => {
        if (!ctrl.signal.aborted) setNews({ ok: false, stale: false, fetchedAt: null, items: [], error: 'The news request failed.' })
      })
    return () => ctrl.abort()
  }, [refresh, asset])

  useEffect(() => {
    const id = window.setInterval(() => {
      if (document.visibilityState === 'visible') setRefresh(value => value + 1)
    }, 180_000)
    return () => window.clearInterval(id)
  }, [])

  function update(patch: Partial<Prefs>) {
    const prefix = copy.storagePrefix
    setPrefs(current => {
      const next = { ...(current ?? DEFAULT_PREFS), ...patch }
      if (patch.currency && copy.currencies.includes(next.currency)) storeSet(prefix, 'currency', next.currency)
      if (patch.risk) storeSet(prefix, 'risk', next.risk)
      if (patch.timeframe) storeSet(prefix, 'timeframe', next.timeframe)
      if (patch.range) storeSet(prefix, 'range', String(next.range))
      if (patch.holdings !== undefined) storeSet(prefix, 'holdings', next.holdings)
      if (patch.budget !== undefined) storeSet(prefix, 'budget', next.budget)
      return next
    })
  }

  const risk = prefs?.risk
  const timeframe = prefs?.timeframe
  const model = useMemo(() => {
    if (!risk || !timeframe || !market || !market.ok) return null
    const series = seriesFor(market, timeframe)
    const reading = computeSignal({
      candles: series.candles,
      risk,
      timeframe,
      change24h: market.change24h,
      change7d: market.change7d,
      stale: market.stale,
      barHours: series.barHours,
      asset
    })
    const newsState = news === null ? 'pending' : news.ok ? 'ready' : 'down'
    const threat = buildThreat({
      reading,
      news: news?.items ?? [],
      newsState,
      stale: market.stale
    })
    const shown = reading ? applyThreat(reading, threat) : null
    const backtest = backtestSignals({ candles: series.candles, risk, timeframe })
    return { series, shown, threat, backtest }
  }, [risk, timeframe, market, news, asset])

  useEffect(() => {
    const shown = model?.shown
    const live = market && market.ok ? market : null
    if (!shown || !live || !prefs) return
    const row: HistoryRow = {
      at: new Date().toISOString(),
      signal: shown.signal,
      price: formatPrice(shown.price, prefs.currency),
      score: Math.round(shown.score),
      regime: shown.regime
    }
    setHistory(current => {
      const prev = current[0]
      if (prev && prev.signal === row.signal && Math.abs(prev.score - row.score) <= 5) return current
      const next = [row, ...current].slice(0, 20)
      storeSet(copy.storagePrefix, 'history', JSON.stringify(next))
      return next
    })
  }, [model, market, prefs, copy])

  const shown = model?.shown ?? null
  const share = useMemo(() => (prefs ? shareView(shown, prefs, market, asset) : null), [shown, prefs, market, asset])

  if (!prefs) {
    return (
      <>
        <SharePreviewSlot />
        {lead ? <div className="mt-10">{lead}</div> : null}
        <p className="text-txt-med-contrast mt-6 text-sm">Reading settings saved on this device…</p>
      </>
    )
  }

  return (
    <>
      {share ? <ShareActions view={share} /> : <SharePreviewSlot />}
      {lead ? <div className="mt-10">{lead}</div> : null}
      <div className="mt-8">
        <StatusLine market={market} loading={loading} onRefresh={() => setRefresh(value => value + 1)} />
        <Controls prefs={prefs} asset={asset} onChange={update} />
        {!market || !market.ok ? (
          <p className="text-txt-med-contrast mt-6 text-sm leading-relaxed">
            {market && !market.ok ? market.error : copy.loading}
            {market && !market.ok && market.failures.length ? ` Sources: ${market.failures.join(', ')}.` : ''}
          </p>
        ) : !shown ? (
          <p className="text-txt-med-contrast mt-6 text-sm">The history is too short to score. No number is being filled in.</p>
        ) : (
          <Reading prefs={prefs} market={market} news={news} shown={shown} model={model} history={history} onChange={update} onClearHistory={() => {
            setHistory([])
            storeSet(copy.storagePrefix, 'history', '[]')
          }} asset={asset} />
        )}
      </div>
    </>
  )
}

function shareView(shown: SignalReading | null, prefs: Prefs, market: SignalPayload | null, asset: SignalAssetId): ShareView | null {
  if (!shown || !market || !market.ok) return null
  return {
    signal: shown.signal,
    score: shown.score,
    confidence: shown.confidence,
    regime: shown.regime,
    priceLabel: formatPrice(shown.price, prefs.currency),
    change24h: formatPercent(shown.change24h),
    reasons: [...shown.reasons].sort((a, b) => Math.abs(b.points) - Math.abs(a.points)).slice(0, 3).map(reason => ({ label: reason.label, detail: reason.detail })),
    source: market.source,
    stale: market.stale,
    asOf: formatUtc(market.fetchedAt),
    currency: prefs.currency,
    risk: prefs.risk,
    timeframe: prefs.timeframe,
    riskLabel: RISK[prefs.risk].label,
    timeframeLabel: TIMEFRAME[prefs.timeframe].label,
    stamp: cardStamp(shown.signal, shown.score, shown.price),
    asset,
    price: shown.price,
    changeUp: shown.change24h > 0 ? true : shown.change24h < 0 ? false : null,
    spark: sparkBars(seriesFor(market, prefs.timeframe).candles.map(candle => candle.c))
  }
}

function StatusLine({ market, loading, onRefresh }: { market: SignalPayload | null; loading: boolean; onRefresh: () => void }) {
  const label = !market ? 'Waiting for the price feed' : market.ok ? `${market.stale ? 'Stale' : 'Live'} · ${market.source}` : 'Price feed down'
  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="rounded-full border border-[var(--hairline)] px-3 py-1 text-xs text-[var(--leah)]">{loading ? 'Refreshing…' : label}</span>
      {market?.ok ? <span className="text-txt-med-contrast text-xs">{formatUtc(market.fetchedAt)}</span> : null}
      <button type="button" onClick={onRefresh} className="inline-flex min-h-11 items-center rounded-full border border-[var(--gold-edge)] px-3 text-xs font-medium text-[var(--leah)]">
        Refresh
      </button>
    </div>
  )
}

function Controls({ prefs, asset, onChange }: { prefs: Prefs; asset: SignalAssetId; onChange: (patch: Partial<Prefs>) => void }) {
  return (
    <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      <Select label="Currency" value={prefs.currency} onChange={value => onChange({ currency: parseCurrency(value) ?? prefs.currency })}>
        {signalAsset(asset).currencies.map(code => (
          <option key={code} value={code}>
            {currencyLabel(code)}
          </option>
        ))}
      </Select>
      <Select label="Risk" value={prefs.risk} onChange={value => onChange({ risk: parseRisk(value) ?? prefs.risk })}>
        {(['conservative', 'normal', 'aggressive'] as const).map(id => (
          <option key={id} value={id}>
            {RISK[id].label}
          </option>
        ))}
      </Select>
      <Select label="Timeframe" value={prefs.timeframe} onChange={value => onChange({ timeframe: parseTimeframe(value) ?? prefs.timeframe })}>
        {(['scalp', 'swing', 'position'] as const).map(id => (
          <option key={id} value={id}>
            {TIMEFRAME[id].label}
          </option>
        ))}
      </Select>
      <Select label="Chart" value={String(prefs.range)} onChange={value => onChange({ range: parseRange(value) ?? prefs.range })}>
        {CHART_RANGES.map(days => (
          <option key={days} value={days}>
            {days === 365 ? '1Y' : `${days}D`}
          </option>
        ))}
      </Select>
      <p className="text-txt-med-contrast text-xs leading-relaxed sm:col-span-2 lg:col-span-4">
        {RISK[prefs.risk].blurb} {TIMEFRAME[prefs.timeframe].blurb} Risk, timeframe, chart range, and the planner stay in this browser. The server is only asked for the currency.
      </p>
    </div>
  )
}

function Select({ label, value, onChange, children }: { label: string; value: string; onChange: (value: string) => void; children: ReactNode }) {
  return (
    <label className="grid gap-1 text-sm">
      <span className="text-txt-med-contrast text-xs font-medium">{label}</span>
      <select
        value={value}
        onChange={event => onChange(event.target.value)}
        className="min-h-11 rounded-xl border border-[var(--hairline)] bg-[var(--lawrence)] px-3 text-sm text-[var(--leah)]"
      >
        {children}
      </select>
    </label>
  )
}

function Reading({
  prefs,
  market,
  news,
  shown,
  model,
  history,
  onChange,
  onClearHistory,
  asset
}: {
  prefs: Prefs
  market: Extract<SignalPayload, { ok: true }>
  news: NewsPayload | null
  shown: SignalReading
  model: { series: ReturnType<typeof seriesFor>; threat: ReturnType<typeof buildThreat>; backtest: ReturnType<typeof backtestSignals> } | null
  history: HistoryRow[]
  onChange: (patch: Partial<Prefs>) => void
  onClearHistory: () => void
  asset: SignalAssetId
}) {
  const copy = signalAsset(asset)
  const chartCandles = sliceRange(model?.series.candles ?? [], prefs.range, model?.series.barHours ?? 24)
  const closes = chartCandles.map(candle => candle.c)
  const ranked = [...shown.reasons].sort((a, b) => Math.abs(b.points) - Math.abs(a.points))
  const raw = shown.reasons.reduce((sum, reason) => sum + reason.points, 0)
  const holdings = parseAmount(prefs.holdings) ?? 0
  const budget = parseAmount(prefs.budget) ?? 0
  const plan = planSpot({ signal: shown.signal, price: shown.price, holdings, budget, risk: prefs.risk, currency: prefs.currency })
  const tf = TIMEFRAME[prefs.timeframe]
  const threat = model?.threat
  const backtest = model?.backtest

  return (
    <>
      {market.stale ? <p className="mt-4 rounded-2xl border border-[var(--gold-edge)] px-3 py-2 text-sm text-[var(--leah)]">{market.note}</p> : null}
      <div className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Price" value={formatPrice(shown.price, prefs.currency)} detail={copy.quoteLabel(currencyLabel(prefs.currency))} />
        <Stat label="24h / 7d" value={formatPercent(shown.change24h)} detail={formatPercent(shown.change7d)} />
        <Stat label="Score" value={String(Math.round(shown.score))} detail="-100 bear · +100 bull" />
        <Stat label="Regime" value={shown.regime} detail={shown.chop ? 'Chop filter is on' : 'Outside the chop band'} />
      </div>

      <section className="mt-4 rounded-3xl border border-[var(--hairline)] bg-[var(--lawrence)] p-4 sm:p-6" aria-live="polite">
        <p className={`text-4xl font-semibold tracking-tight ${callClass(shown.signal)}`}>{shown.signal}</p>
        <p className="text-txt-med-contrast mt-2 text-sm leading-relaxed">
          {shown.signal === 'BUY'
            ? 'The inputs lean toward staged spot buying. This is a reading, not an instruction.'
            : shown.signal === 'SELL'
              ? 'The inputs lean toward holding back or reducing spot. This is a reading, not an instruction.'
              : 'The inputs do not agree enough to leave hold.'}
        </p>
        <div className="mt-4 h-2 overflow-hidden rounded-full bg-[var(--hairline)]">
          <div className="h-full rounded-full bg-[var(--eyebrow)]" style={{ width: `${shown.confidence}%` }} />
        </div>
        <p className="text-txt-high-contrast mt-2 text-sm">
          <b>{Math.round(shown.confidence)}%</b> confidence
        </p>
        {shown.confidenceParts.some(part => part.label === 'Past hit rate') ? (
          <p className="text-txt-med-contrast mt-1 text-xs leading-relaxed">
            The percent is how often a similar past call matched the later move. It is not a promise about the next one.
          </p>
        ) : (
          <p className="text-txt-med-contrast mt-1 text-xs leading-relaxed">
            This gauge measures how strongly the inputs agree. It is not a counted hit rate and it is not a promise.
          </p>
        )}
        {shown.rawSignal !== shown.signal ? (
          <p className="text-txt-med-contrast mt-2 text-sm leading-relaxed">
            The latest close would read {shown.rawSignal} on its own. The published call stays {shown.signal} until consecutive closes agree, so one bar does not flip it.
          </p>
        ) : null}
        <ul className="mt-3 grid gap-1 text-xs text-[var(--ink-muted)] sm:grid-cols-2">
          {shown.confidenceParts.map(part => (
            <li key={part.label}>
              {part.label} {part.points > 0 ? '+' : ''}
              {part.points}: {part.detail}
            </li>
          ))}
        </ul>
        {shown.historyNote ? <p className="text-txt-med-contrast mt-3 text-sm">{shown.historyNote}</p> : null}
        {model?.series.note ? <p className="text-txt-med-contrast mt-2 text-sm">{model.series.note}</p> : null}
      </section>

      <section className="mt-4 rounded-3xl border border-[var(--hairline)] bg-[var(--lawrence)] p-4 sm:p-6">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <h2 className="text-txt-high-contrast text-lg font-semibold">Chart</h2>
          <p className="text-txt-med-contrast text-xs">Gold is price. Green is the fast average. Muted is the slow average.</p>
        </div>
        <SignalChart closes={closes} currency={prefs.currency} fastPeriod={tf.emaFast} slowPeriod={tf.emaSlow} levels={shown.levels} sell={shown.signal === 'SELL'} />
        <p className="text-txt-med-contrast mt-2 text-xs">{market.note}</p>
      </section>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <section className="rounded-3xl border border-[var(--hairline)] bg-[var(--lawrence)] p-4 sm:p-6">
          <h2 className="text-txt-high-contrast text-lg font-semibold">Map</h2>
          <p className="text-txt-med-contrast mt-2 text-sm leading-relaxed">
            Distances use {shown.atrMethod === 'ohlc' ? 'average true range' : 'a close-to-close proxy, because high and low were missing'} ({shown.atrPct.toFixed(2)}%, band width {shown.bandPct.toFixed(2)}%). Spot only. Not an order.
          </p>
          <dl className="mt-4 grid gap-3 text-sm">
            {shown.signal === 'SELL' ? (
              <>
                <Level term="Trim zone" value={formatPrice(shown.price, prefs.currency)} detail="The call is sell, so the map does not stage fresh buys." />
                <Level term="Invalidation" value={formatPrice(shown.levels.stop, prefs.currency)} detail="The sell idea is spent if price trades back through this band." />
                <Level term="Lower bands" value={[shown.levels.tp1, shown.levels.tp2, shown.levels.tp3].map(value => formatPrice(value, prefs.currency)).join(' · ')} detail="Places the map marks under the last price." />
              </>
            ) : (
              <>
                <Level term="Starter" value={formatPrice(shown.levels.entry1, prefs.currency)} detail={shown.signal === 'BUY' ? 'A first spot slice near the last price.' : 'Shown for later. The call is still hold.'} />
                <Level term="Ladder" value={`${formatPrice(shown.levels.entry2, prefs.currency)} · ${formatPrice(shown.levels.entry3, prefs.currency)}`} detail="Two lower rungs. The map never uses borrowed funds." />
                <Level term="Upper bands" value={[shown.levels.tp1, shown.levels.tp2, shown.levels.tp3].map(value => formatPrice(value, prefs.currency)).join(' · ')} detail="Scale-out distances, not targets that have to be hit." />
                <Level term="Invalidation" value={formatPrice(shown.levels.stop, prefs.currency)} detail="Below this, the buy idea on this map is spent." />
                <Level term="No-chase line" value={formatPrice(shown.levels.noChase, prefs.currency)} detail="Above this, the map waits for a pullback." />
              </>
            )}
            <Level term="Window low / high" value={`${formatPrice(shown.levels.support, prefs.currency)} / ${formatPrice(shown.levels.resistance, prefs.currency)}`} detail="The low and high of the lookback window." />
          </dl>
        </section>
        <section className="rounded-3xl border border-[var(--hairline)] bg-[var(--lawrence)] p-4 sm:p-6">
          <h2 className="text-txt-high-contrast text-lg font-semibold">Why</h2>
          <p className="text-txt-med-contrast mt-2 text-sm">
            The score is the sum of these points{Math.abs(raw - shown.score) > 0.05 ? ', capped at ±100' : ''}. A zero-point row is a gate. Check: {readingReasonsSum(shown).toFixed(1)}.
          </p>
          <ul className="mt-4 grid gap-3">
            {ranked.map(reason => (
              <li key={reason.label} className="text-sm">
                <p className={`font-medium ${toneClass(reason.tone)}`}>
                  {reason.label}
                  <span className="text-txt-med-contrast ml-2 font-normal">
                    {reason.points === 0 ? 'gate' : `${reason.points > 0 ? '+' : ''}${reason.points.toFixed(1)}`}
                  </span>
                </p>
                <p className="text-txt-med-contrast text-xs leading-relaxed">{reason.detail}</p>
              </li>
            ))}
          </ul>
        </section>
      </div>

      {backtest ? (
        <section className="mt-4 rounded-3xl border border-[var(--hairline)] bg-[var(--lawrence)] p-4 sm:p-6">
          <h2 className="text-txt-high-contrast text-lg font-semibold">How past calls on this history would have looked</h2>
          <p className="text-txt-med-contrast mt-2 text-sm leading-relaxed">
            Each past bar is scored with only the prices before it, using the same rules as the live call. A hit means price was higher {backtest.horizonLabel} after a buy call, or lower after a sell call. Holds are not counted. A flip is the call changing from one bar to the next. Fees, slippage, and the gap between a close and a fill are not included. This is not a forecast.
          </p>
          <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Stat label="Hit rate" value={backtest.hitRate === null ? '—' : `${backtest.hitRate.toFixed(0)}%`} detail={`${backtest.hits} of ${backtest.calls} calls`} />
            <Stat label="Flips" value={String(backtest.flips)} detail="Times the call changed" />
            <Stat label="Buys / sells" value={`${backtest.buys} / ${backtest.sells}`} detail={`${backtest.holds} holds skipped`} />
            <Stat label="Median buy move" value={formatPercent(backtest.medianBuyMove)} detail={`After ${backtest.horizonLabel}`} />
            <Stat label="Median sell move" value={formatPercent(backtest.medianSellMove)} detail="Price change, not a profit" />
          </div>
          <p className="text-txt-med-contrast mt-3 text-xs">
            {backtest.first ? `${formatDay(backtest.first)} to ${formatDay(backtest.last)}. ` : ''}
            {backtest.smallSample ? 'Fewer than 12 directional calls, so the rate is a small sample.' : 'Sample is large enough to read, and still only this loaded window.'}
          </p>
        </section>
      ) : null}

      <section className="mt-4 rounded-3xl border border-[var(--hairline)] bg-[var(--lawrence)] p-4 sm:p-6">
        <h2 className="text-txt-high-contrast text-lg font-semibold">Spot planner</h2>
        <p className="text-txt-med-contrast mt-2 text-sm leading-relaxed">
          {copy.planner}
        </p>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <label className="grid gap-1 text-sm">
            <span className="text-txt-med-contrast text-xs">{copy.heldLabel}</span>
            <input
              inputMode="decimal"
              value={prefs.holdings}
              maxLength={24}
              onChange={event => onChange({ holdings: event.target.value })}
              className="min-h-11 rounded-xl border border-[var(--hairline)] bg-transparent px-3 text-[var(--leah)]"
              placeholder="0"
            />
          </label>
          <label className="grid gap-1 text-sm">
            <span className="text-txt-med-contrast text-xs">Cash budget ({currencyLabel(prefs.currency)})</span>
            <input
              inputMode="decimal"
              value={prefs.budget}
              maxLength={24}
              onChange={event => onChange({ budget: event.target.value })}
              className="min-h-11 rounded-xl border border-[var(--hairline)] bg-transparent px-3 text-[var(--leah)]"
              placeholder="0"
            />
          </label>
        </div>
        {prefs.holdings && parseAmount(prefs.holdings) === null ? <p className="mt-2 text-xs text-[var(--lucian)]">Holdings need a plain positive number.</p> : null}
        {prefs.budget && parseAmount(prefs.budget) === null ? <p className="mt-2 text-xs text-[var(--lucian)]">Budget needs a plain positive number.</p> : null}
        <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-3">
          <Level term="Held value" value={formatPrice(plan.holdingsValue, prefs.currency)} detail={copy.heldDetail(String(plan.holdings || 0))} />
          <Level term="Cash the map sets aside" value={formatPrice(plan.deploy, prefs.currency)} detail={plan.buysPaused ? 'Sell call: fresh buys are zero.' : `${Math.round(plan.size * 100)}% of the cash budget at the ${RISK[prefs.risk].label.toLowerCase()} setting.`} />
          <Level term="Split" value={`${formatPrice(plan.starter, prefs.currency)} / ${formatPrice(plan.ladder1, prefs.currency)} / ${formatPrice(plan.ladder2, prefs.currency)}`} detail="Starter, then two lower rungs. 40 / 35 / 25." />
        </dl>
      </section>

      {threat ? (
        <section className="mt-4 rounded-3xl border border-[var(--hairline)] bg-[var(--lawrence)] p-4 sm:p-6">
          <h2 className="text-txt-high-contrast text-lg font-semibold">Threat watch · {threat.level}</h2>
          <p className="text-txt-med-contrast mt-2 text-sm leading-relaxed">
            {threat.score} / 100 from headlines and market stats. {copy.threat}
          </p>
          <ul className="mt-4 grid gap-2 text-sm">
            {threat.flags.length ? (
              threat.flags.map(flag => (
                <li key={flag.label}>
                  <span className={toneClass(flag.tone)}>{flag.label}.</span> <span className="text-txt-med-contrast">{flag.detail}</span>
                </li>
              ))
            ) : (
              <li className="text-txt-med-contrast">No exchange-incident wording and no unusual price stat in what loaded.</li>
            )}
          </ul>
          <p className="text-txt-med-contrast mt-3 text-xs">{threat.scanned} headlines scanned.</p>
        </section>
      ) : null}

      <div className={signalAsset(asset).feeds.length ? 'mt-4 grid gap-4 lg:grid-cols-2' : 'mt-4'}>
        <section className="rounded-3xl border border-[var(--hairline)] bg-[var(--lawrence)] p-4 sm:p-6">
          <h2 className="text-txt-high-contrast text-lg font-semibold">Market pulse</h2>
          <dl className="mt-3 grid gap-2 text-sm">
            <Pulse term="Source" value={market.source} />
            <Pulse term="Market cap" value={formatCompact(market.marketCap, prefs.currency)} />
            <Pulse term="24h volume" value={formatCompact(market.volume24h, prefs.currency)} />
            <Pulse term="24h high / low" value={`${formatPrice(market.high24h, prefs.currency)} / ${formatPrice(market.low24h, prefs.currency)}`} />
            <Pulse term="RSI 14" value={shown.rsi.toFixed(1)} />
            {shown.trendFilter && shown.adx !== null ? <Pulse term="ADX 14" value={shown.adx.toFixed(1)} /> : null}
            <Pulse term="Trend slope" value={formatPercent(shown.trendSlope)} />
            <Pulse term="Volume rank" value={shown.volumeRank === null ? '—' : `${shown.volumeRank.toFixed(0)}%`} />
            <Pulse term="Drawdown" value={formatPercent(shown.drawdown)} />
          </dl>
        </section>
        {signalAsset(asset).feeds.length ? <NewsList news={news} heading={copy.newsHeading} /> : null}
      </div>

      <HistoryTable rows={history} onClear={onClearHistory} />
    </>
  )
}

function NewsList({ news, heading }: { news: NewsPayload | null; heading: string }) {
  return (
    <section className="rounded-3xl border border-[var(--hairline)] bg-[var(--lawrence)] p-4 sm:p-6">
      <h2 className="text-txt-high-contrast text-lg font-semibold">{heading}</h2>
      {!news ? <p className="text-txt-med-contrast mt-3 text-sm">Loading headlines…</p> : null}
      {news && !news.ok ? <p className="text-txt-med-contrast mt-3 text-sm">{news.error}</p> : null}
      {news?.stale && news.error ? <p className="text-txt-med-contrast mt-3 text-sm">{news.error}</p> : null}
      <ul className="mt-3 grid gap-3">
        {news?.items.map(item => (
          <li key={item.link || item.title} className="text-sm">
            {item.link ? (
              <a href={item.link} target="_blank" rel="noreferrer noopener" referrerPolicy="no-referrer" className="text-[var(--leah)] underline-offset-2 hover:underline">
                {item.title}
              </a>
            ) : (
              <span className="text-[var(--leah)]">{item.title}</span>
            )}
            <p className="text-txt-med-contrast text-xs">
              {item.source}
              {item.publishedAt ? ` · ${item.publishedAt.slice(0, 10)}` : ''}
            </p>
          </li>
        ))}
      </ul>
    </section>
  )
}

function HistoryTable({ rows, onClear }: { rows: HistoryRow[]; onClear: () => void }) {
  return (
    <section className="mt-4 rounded-3xl border border-[var(--hairline)] bg-[var(--lawrence)] p-4 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-txt-high-contrast text-lg font-semibold">Readings on this device</h2>
        <button type="button" onClick={onClear} className="inline-flex min-h-11 items-center text-sm text-[var(--eyebrow)] underline-offset-2 hover:underline">
          Clear
        </button>
      </div>
      <p className="text-txt-med-contrast mt-2 text-sm">Saved only in this browser, when the call changes or the score moves by more than 5.</p>
      <div className="mt-3 overflow-x-auto">
        <table className="w-full min-w-[32rem] text-left text-sm">
          <thead className="text-txt-med-contrast text-xs">
            <tr>
              <th className="py-2 font-medium">When</th>
              <th className="py-2 font-medium">Call</th>
              <th className="py-2 font-medium">Price</th>
              <th className="py-2 font-medium">Score</th>
              <th className="py-2 font-medium">Regime</th>
            </tr>
          </thead>
          <tbody>
            {rows.length ? (
              rows.map(row => (
                <tr key={`${row.at}-${row.score}`} className="border-t border-[var(--hairline)]">
                  <td className="py-2 pr-3">{row.at.replace('T', ' ').slice(0, 16)} UTC</td>
                  <td className={`py-2 pr-3 ${callClass(row.signal)}`}>{row.signal}</td>
                  <td className="py-2 pr-3">{row.price}</td>
                  <td className="py-2 pr-3">{row.score}</td>
                  <td className="py-2">{row.regime}</td>
                </tr>
              ))
            ) : (
              <tr>
                <td colSpan={5} className="text-txt-med-contrast py-3">
                  No saved readings yet.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </section>
  )
}

function Stat({ label, value, detail }: { label: string; value: string; detail: string }) {
  return (
    <div className="rounded-2xl border border-[var(--hairline)] bg-[var(--lawrence)] px-3 py-3">
      <p className="text-txt-med-contrast text-xs">{label}</p>
      <p className="text-txt-high-contrast mt-1 text-lg font-semibold tracking-tight">{value}</p>
      <p className="text-txt-med-contrast text-xs">{detail}</p>
    </div>
  )
}

function Level({ term, value, detail }: { term: string; value: string; detail: string }) {
  return (
    <div>
      <dt className="text-txt-med-contrast text-xs">{term}</dt>
      <dd className="text-txt-high-contrast font-medium">{value}</dd>
      <p className="text-txt-med-contrast text-xs leading-relaxed">{detail}</p>
    </div>
  )
}

function Pulse({ term, value }: { term: string; value: string }) {
  return (
    <div className="flex items-baseline justify-between gap-3 border-b border-[var(--hairline)] pb-2">
      <dt className="text-txt-med-contrast">{term}</dt>
      <dd className="text-right">{value}</dd>
    </div>
  )
}
