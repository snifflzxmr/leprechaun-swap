import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { ImageResponse } from 'next/og'
import { publicCdnHeaders, type CdnPolicy } from '@/lib/cdn-cache'
import type { SignalAssetId } from '@/lib/signals/asset'
import { signalAsset } from '@/lib/signals/asset'
import { cardPalette, type CardModel } from '@/lib/signals/card'

export const CARD_WIDTH = 1200
export const CARD_HEIGHT = 630

const LOGO_W = 168
const LOGO_H = Math.round((LOGO_W * 1712) / 1152)
const MONERO_SIZE = 152

type Assets = {
  logo: string
  medium: Buffer
  bold: Buffer
  display: Buffer
}

let assets: Assets | null = null
const marks = new Map<SignalAssetId, string>()

async function loadAssets(): Promise<Assets> {
  if (assets) return assets
  const root = process.cwd()
  const [logo, medium, bold, display] = await Promise.all([
    readFile(join(root, 'public/logo.png')),
    readFile(join(root, 'public/fonts/DMSans-Medium.ttf')),
    readFile(join(root, 'public/fonts/DMSans-Bold.ttf')),
    readFile(join(root, 'public/fonts/Fraunces-Bold.ttf'))
  ])
  assets = {
    logo: `data:image/png;base64,${logo.toString('base64')}`,
    medium,
    bold,
    display
  }
  return assets
}

async function markFor(asset: SignalAssetId): Promise<string> {
  const saved = marks.get(asset)
  if (saved) return saved
  const root = process.cwd()
  const file =
    asset === 'xmr'
      ? await readFile(join(root, 'public/monero-symbol.png'))
      : asset === 'btc'
        ? await readFile(join(root, 'public/bitcoin-symbol.png'))
        : await readFile(join(root, 'public/signals', `${asset}.png`))
  const url = `data:image/png;base64,${file.toString('base64')}`
  marks.set(asset, url)
  return url
}

function sparkline(values: number[], color: string) {
  if (values.length < 2) return null
  const low = Math.min(...values)
  const high = Math.max(...values)
  const span = high - low || 1
  return (
    <div style={{ display: 'flex', alignItems: 'flex-end', height: 84, width: 680 }}>
      {values.map((value, index) => {
        const height = Math.max(6, Math.round(((value - low) / span) * 78))
        return (
          <div
            key={index}
            style={{
              display: 'flex',
              width: 12,
              marginRight: index === values.length - 1 ? 0 : 4,
              height,
              borderRadius: 3,
              background: color
            }}
          />
        )
      })}
    </div>
  )
}

export async function renderSignalCard(model: CardModel, policy: CdnPolicy, asset: SignalAssetId = 'xmr'): Promise<ImageResponse> {
  const [{ logo, medium, bold, display }, mark] = await Promise.all([loadAssets(), markFor(asset)])
  const copy = signalAsset(asset)
  const palette = cardPalette(model.theme, model.signal, asset)
  const call = model.signal === 'NONE' ? 'No data' : model.signal
  const spark = sparkline(model.spark, palette.spark)
  const changeColor = model.changeUp === true ? palette.up : model.changeUp === false ? palette.down : palette.muted

  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          background: `linear-gradient(145deg, ${palette.wash} 0%, ${palette.bg} 46%)`,
          color: palette.ink,
          padding: '40px 48px 32px',
          fontFamily: 'DM Sans'
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', alignItems: 'center', color: palette.gold, fontSize: 22, letterSpacing: 3 }}>
            {copy.cardKicker}
          </div>
          <div style={{ display: 'flex', color: palette.muted, fontSize: 20 }}>{model.stale ? 'Stale reading' : 'Educational'}</div>
        </div>
        <div style={{ display: 'flex', marginTop: 22, alignItems: 'center' }}>
          {/* The header logo, scaled. next/image does not run inside ImageResponse. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={logo}
            alt=""
            width={LOGO_W}
            height={LOGO_H}
            style={{ width: LOGO_W, height: LOGO_H, borderRadius: 28, objectFit: 'cover', objectPosition: 'top' }}
          />
          <div style={{ display: 'flex', flexDirection: 'column', marginLeft: 36, width: 700 }}>
            <div style={{ display: 'flex', fontFamily: 'Fraunces', fontSize: 108, fontWeight: 700, color: palette.call, lineHeight: 1 }}>{call}</div>
            <div style={{ display: 'flex', alignItems: 'flex-end', marginTop: 6 }}>
              <div style={{ display: 'flex', fontSize: 54, fontWeight: 700 }}>{model.scoreLabel}</div>
              <div style={{ display: 'flex', marginLeft: 14, marginBottom: 8, fontSize: 24, color: palette.muted }}>score, -100 to +100</div>
            </div>
            <div style={{ display: 'flex', alignItems: 'flex-end', marginTop: 10 }}>
              <div style={{ display: 'flex', fontSize: 40, fontWeight: 700 }}>{model.priceLabel}</div>
              <div style={{ display: 'flex', marginLeft: 18, marginBottom: 4, fontSize: 28, color: changeColor }}>{model.changeLabel} 24h</div>
            </div>
            <div style={{ display: 'flex', marginTop: 10, fontSize: 26, color: palette.muted }}>
              {model.regime} · {model.confidenceLabel}
            </div>
            {model.setting ? <div style={{ display: 'flex', marginTop: 6, fontSize: 22, color: palette.gold }}>{model.setting}</div> : null}
            {spark ? <div style={{ display: 'flex', marginTop: 18 }}>{spark}</div> : null}
          </div>
          {/* Raster mark. Satori does not paint SVG radialGradient, so Zano's card uses public/signals/zano.png. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={mark}
            alt=""
            width={MONERO_SIZE}
            height={MONERO_SIZE}
            style={{ width: MONERO_SIZE, height: MONERO_SIZE, marginLeft: 28, objectFit: 'contain' }}
          />
        </div>
        <div style={{ display: 'flex', flex: 1 }} />
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', borderTop: `1px solid ${palette.line}`, paddingTop: 16 }}>
          <div style={{ display: 'flex', fontSize: 24, color: palette.ink }}>{copy.cardFoot}</div>
          <div style={{ display: 'flex', fontSize: 22, color: palette.muted }}>Educational, not financial advice.</div>
        </div>
      </div>
    ),
    {
      width: CARD_WIDTH,
      height: CARD_HEIGHT,
      fonts: [
        { name: 'DM Sans', data: medium, weight: 500 },
        { name: 'DM Sans', data: bold, weight: 700 },
        { name: 'Fraunces', data: display, weight: 700 }
      ],
      headers: { ...publicCdnHeaders(policy), 'content-type': 'image/png' }
    }
  )
}
