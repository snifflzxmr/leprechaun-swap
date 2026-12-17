import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { ImageResponse } from 'next/og'
import { publicCdnHeaders, type CdnPolicy } from '@/lib/cdn-cache'
import type { MoneroCardModel, StageState } from '@/lib/monero-launch'

export const CARD_WIDTH = 1200
export const CARD_HEIGHT = 630

const LOGO_W = 168
const LOGO_H = Math.round((LOGO_W * 1712) / 1152)
const MONERO_SIZE = 152

type Palette = {
  bg: string
  wash: string
  ink: string
  muted: string
  gold: string
  line: string
  call: string
}

// Same forest and plasma inks as the signals share card.
const FOREST: Palette = {
  bg: '#06110d',
  wash: '#123528',
  ink: '#f4fbf6',
  muted: '#9fbfb0',
  gold: '#f0c85a',
  line: '#245443',
  call: '#f0c85a'
}

const PLASMA: Palette = {
  bg: '#100c09',
  wash: '#3a1c0e',
  ink: '#fff6ee',
  muted: '#f0d2c0',
  gold: '#ffb067',
  line: '#6a3a22',
  call: '#ffb067'
}

type Assets = { logo: string; monero: string; medium: Buffer; bold: Buffer; display: Buffer }

let assets: Assets | null = null

async function loadAssets(): Promise<Assets> {
  if (assets) return assets
  const root = process.cwd()
  const [logo, monero, medium, bold, display] = await Promise.all([
    readFile(join(root, 'public/logo.png')),
    readFile(join(root, 'public/monero-symbol.png')),
    readFile(join(root, 'public/fonts/DMSans-Medium.ttf')),
    readFile(join(root, 'public/fonts/DMSans-Bold.ttf')),
    readFile(join(root, 'public/fonts/Fraunces-Bold.ttf'))
  ])
  assets = {
    logo: `data:image/png;base64,${logo.toString('base64')}`,
    monero: `data:image/png;base64,${monero.toString('base64')}`,
    medium,
    bold,
    display
  }
  return assets
}

function pipColor(state: StageState, palette: Palette): string {
  if (state === 'done') return palette.gold
  if (state === 'current') return palette.ink
  return 'transparent'
}

export async function renderMoneroCard(model: MoneroCardModel, policy: CdnPolicy): Promise<ImageResponse> {
  const { logo, monero, medium, bold, display } = await loadAssets()
  const palette = model.theme === 'plasma' ? PLASMA : FOREST
  const headlineSize = model.headline.length > 16 ? 58 : 84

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
          <div style={{ display: 'flex', color: palette.gold, fontSize: 22, letterSpacing: 3 }}>{model.kicker}</div>
          <div style={{ display: 'flex', color: palette.muted, fontSize: 22 }}>{model.note}</div>
        </div>
        <div style={{ display: 'flex', marginTop: 28, alignItems: 'center' }}>
          {/* The header logo, scaled. next/image does not run inside ImageResponse. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={logo} alt="" width={LOGO_W} height={LOGO_H} style={{ width: LOGO_W, height: LOGO_H, borderRadius: 28, objectFit: 'cover', objectPosition: 'top' }} />
          <div style={{ display: 'flex', flexDirection: 'column', marginLeft: 36, width: 700 }}>
            <div style={{ display: 'flex', fontFamily: 'Fraunces', fontSize: headlineSize, fontWeight: 700, color: palette.call, lineHeight: 1 }}>{model.headline}</div>
            <div style={{ display: 'flex', marginTop: 14, fontSize: 28, color: palette.ink }}>{model.detail}</div>
            <div style={{ display: 'flex', marginTop: 28 }}>
              {model.pips.map((state, index) => (
                <div key={model.pipLabels[index]} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', width: 108 }}>
                  <div
                    style={{
                      width: 22,
                      height: 22,
                      borderRadius: 11,
                      background: pipColor(state, palette),
                      border: `3px solid ${state === 'unknown' ? palette.muted : palette.gold}`
                    }}
                  />
                  <div style={{ display: 'flex', marginTop: 8, fontSize: 18, color: state === 'done' || state === 'current' ? palette.ink : palette.muted }}>
                    {model.pipLabels[index]}
                  </div>
                </div>
              ))}
            </div>
            <div style={{ display: 'flex', marginTop: 22, fontSize: 22, color: palette.muted }}>{model.days}</div>
            <div style={{ display: 'flex', marginTop: 6, fontSize: 20, color: palette.muted }}>{model.checked}</div>
          </div>
          {/* Official Monero press-kit mark, already stored at public/monero-symbol.png. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={monero} alt="" width={MONERO_SIZE} height={MONERO_SIZE} style={{ width: MONERO_SIZE, height: MONERO_SIZE, marginLeft: 20 }} />
        </div>
        <div style={{ display: 'flex', flex: 1 }} />
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', borderTop: `1px solid ${palette.line}`, paddingTop: 16 }}>
          <div style={{ display: 'flex', fontSize: 24, color: palette.ink }}>{model.foot}</div>
          <div style={{ display: 'flex', fontSize: 22, color: palette.muted }}>Powered by THORChain</div>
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
