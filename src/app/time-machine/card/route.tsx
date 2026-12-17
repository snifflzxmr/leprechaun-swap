import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { ImageResponse } from 'next/og'
import { NextRequest } from 'next/server'
import { CDN, publicCdnHeaders } from '@/lib/cdn-cache'
import { rateLimit } from '@/lib/rate-limit'
import { samplePoints, type PathPoint } from '@/lib/time-machine/calc'
import { DISCLAIMER, formatPct, formatQty, formatUsd } from '@/lib/time-machine/format'
import { failureMessage, loadComparison } from '@/lib/time-machine/load'
import { rawFromSearch } from '@/lib/time-machine/query'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const size = { width: 1200, height: 630 }

let logo: string | null = null

async function logoSrc(): Promise<string | null> {
  if (logo) return logo
  try {
    const bytes = await readFile(join(process.cwd(), 'public/icon-192.png'))
    logo = `data:image/png;base64,${bytes.toString('base64')}`
    return logo
  } catch {
    return null
  }
}

function bars(points: PathPoint[]) {
  const values = points.flatMap(point => [point.holdUsd, point.swapUsd])
  const low = Math.min(...values)
  const high = Math.max(...values)
  const span = high - low || 1
  const heightOf = (value: number) => 6 + ((value - low) / span) * 118
  return (
    <div style={{ display: 'flex', alignItems: 'flex-end', width: 1072, height: 140, marginTop: 18 }}>
      {points.map(point => (
        <div key={point.date} style={{ display: 'flex', flex: 1, alignItems: 'flex-end', justifyContent: 'center', height: 140, gap: 2 }}>
          <div style={{ width: 6, height: heightOf(point.holdUsd), background: '#9fbfb0' }} />
          <div style={{ width: 6, height: heightOf(point.swapUsd), background: '#f0c85a' }} />
        </div>
      ))}
    </div>
  )
}

function card(lines: { kicker: string; title: string; detail: string; accent: string; foot: string }, mark: string | null, points: PathPoint[] | null) {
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
          padding: '48px 64px',
          fontFamily: 'sans-serif'
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center' }}>
          {mark ? (
            // Satori renders this card. next/image does not run inside ImageResponse.
            // eslint-disable-next-line @next/next/no-img-element
            <img src={mark} alt="" width={56} height={56} style={{ width: 56, height: 56, borderRadius: 14, objectFit: 'cover', objectPosition: 'top' }} />
          ) : null}
          <div style={{ display: 'flex', marginLeft: mark ? 16 : 0, color: '#f0c85a', fontSize: 22, letterSpacing: 2 }}>LEPRECHAUN SWAP</div>
        </div>
        <div style={{ display: 'flex', fontSize: 26, color: '#9fbfb0', marginTop: 22 }}>{lines.kicker}</div>
        <div style={{ display: 'flex', fontSize: 60, fontWeight: 700, marginTop: 4 }}>{lines.title}</div>
        <div style={{ display: 'flex', fontSize: 30, marginTop: 8, color: '#f0c85a' }}>{lines.detail}</div>
        <div style={{ display: 'flex', fontSize: 30, marginTop: 6, color: '#9fbfb0' }}>{lines.accent}</div>
        {points && points.length > 1 ? bars(points) : <div style={{ display: 'flex', flex: 1 }} />}
        <div style={{ display: 'flex', flex: 1 }} />
        <div style={{ display: 'flex', fontSize: 22, color: '#f0c85a' }}>{lines.foot}</div>
        <div style={{ display: 'flex', fontSize: 20, color: '#9fbfb0', marginTop: 8 }}>leprechaunswap.io/time-machine</div>
      </div>
    ),
    {
      ...size,
      headers: {
        ...publicCdnHeaders(CDN.shareCard),
        'content-type': 'image/png',
        'Cross-Origin-Resource-Policy': 'cross-origin',
        'x-content-type-options': 'nosniff'
      }
    }
  )
}

export async function GET(req: NextRequest) {
  const retryAfter = rateLimit(req, 'time-machine-card', 40)
  const mark = await logoSrc()
  if (retryAfter !== null) {
    return card({ kicker: 'Swap time machine', title: 'Slow down', detail: 'Too many card requests.', accent: '', foot: DISCLAIMER }, mark, null)
  }
  const raw = rawFromSearch(req.nextUrl.searchParams)
  if (!raw) {
    return card(
      {
        kicker: 'Swap time machine',
        title: 'Look back',
        detail: 'Pick an amount, two assets, and a past date.',
        accent: 'Fees and slippage ignored.',
        foot: 'Not financial advice.'
      },
      mark,
      null
    )
  }
  const loaded = await loadComparison(raw)
  if (!loaded.ok) {
    return card(
      {
        kicker: 'Swap time machine',
        title: 'No number',
        detail: failureMessage(loaded.failure).slice(0, 180),
        accent: 'Nothing was filled in.',
        foot: DISCLAIMER
      },
      mark,
      null
    )
  }
  const sampled = samplePoints(loaded.result.points, 36)
  const worth = loaded.result.endDate === loaded.result.today ? 'today' : loaded.result.endDate
  return card(
    {
      kicker: `${formatUsd(loaded.result.amountUsd)} of ${loaded.from.ticker} into ${loaded.to.ticker}`,
      title: formatPct(loaded.result.differencePct),
      detail: `${formatQty(loaded.result.toQty)} ${loaded.to.ticker} · ${formatUsd(loaded.result.swapUsd)} ${worth}`,
      accent: `Held ${loaded.from.ticker} · ${formatUsd(loaded.result.holdUsd)}`,
      foot: DISCLAIMER
    },
    mark,
    sampled
  )
}
