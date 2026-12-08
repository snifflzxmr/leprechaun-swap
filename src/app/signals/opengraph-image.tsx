import { ImageResponse } from 'next/og'
import { formatPercent, formatPrice } from '@/lib/signals/format'
import { getSignalMarket } from '@/lib/signals/market'
import { computeSignal } from '@/lib/signals/score'
import { seriesFor } from '@/lib/signals/series'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const alt = 'Educational XMR signal. Not financial advice.'
export const size = { width: 1200, height: 630 }
export const contentType = 'image/png'

export default async function Image() {
  let call = 'XMR signals'
  let detail = 'Educational reading. Not financial advice.'
  let sub = 'Leprechaun Swap cannot swap XMR.'
  try {
    const market = await getSignalMarket('usd')
    if (market.ok) {
      const series = seriesFor(market, 'swing')
      const reading = computeSignal({
        candles: series.candles,
        risk: 'normal',
        timeframe: 'swing',
        change24h: market.change24h,
        change7d: market.change7d,
        stale: market.stale,
        barHours: series.barHours
      })
      if (reading) {
        call = reading.signal
        detail = `Score ${Math.round(reading.score)} · ${reading.regime} · ${formatPrice(reading.price, 'usd')} · 24h ${formatPercent(reading.change24h)}`
        sub = `${market.stale ? 'Stale data. ' : ''}Normal risk, swing, USD. Not financial advice.`
      } else {
        detail = 'The price history was too short to score.'
      }
    } else {
      detail = 'Live price data is unavailable. No number is invented.'
    }
  } catch {
    detail = 'Live price data is unavailable. No number is invented.'
  }

  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          background: '#06110d',
          color: '#f4fbf6',
          padding: '64px',
          fontFamily: 'sans-serif'
        }}
      >
        <div style={{ display: 'flex', color: '#f0c85a', fontSize: 22, letterSpacing: 2 }}>LEPRECHAUN SWAP · EDUCATIONAL</div>
        <div style={{ display: 'flex', fontSize: 84, fontWeight: 700, marginTop: 28 }}>{call}</div>
        <div style={{ display: 'flex', fontSize: 32, marginTop: 18, color: '#d5eee2' }}>{detail}</div>
        <div style={{ display: 'flex', flex: 1 }} />
        <div style={{ display: 'flex', fontSize: 24, color: '#f0c85a' }}>{sub}</div>
        <div style={{ display: 'flex', fontSize: 22, color: '#9fbfb0', marginTop: 12 }}>leprechaunswap.io/signals</div>
      </div>
    ),
    { ...size }
  )
}
