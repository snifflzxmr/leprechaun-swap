'use client'

import { useState } from 'react'
import { AppConfig } from '@/config'
import { shareLines, type ShareView } from '@/lib/signals/share'

function paint(view: ShareView, pageUrl: string): string | null {
  const canvas = document.createElement('canvas')
  canvas.width = 1200
  canvas.height = 630
  const ctx = canvas.getContext('2d')
  if (!ctx) return null
  ctx.fillStyle = '#06110d'
  ctx.fillRect(0, 0, 1200, 630)
  ctx.fillStyle = '#f0c85a'
  ctx.font = '600 22px sans-serif'
  ctx.fillText('LEPRECHAUN SWAP  ·  EDUCATIONAL', 64, 78)
  ctx.fillStyle = '#f4fbf6'
  ctx.font = '700 84px sans-serif'
  ctx.fillText(view.signal, 64, 190)
  ctx.font = '600 36px sans-serif'
  ctx.fillText(`Score ${Math.round(view.score)}   ·   ${view.regime}`, 64, 250)
  ctx.font = '28px sans-serif'
  ctx.fillStyle = '#d5eee2'
  ctx.fillText(`${view.priceLabel}   ·   24h ${view.change24h}   ·   confidence ${Math.round(view.confidence)}%`, 64, 310)
  ctx.font = '24px sans-serif'
  ctx.fillStyle = '#9fbfb0'
  const setting = `${view.riskLabel} · ${view.timeframeLabel} · ${view.currency.toUpperCase()}${view.stale ? ' · stale data' : ''}`
  ctx.fillText(setting, 64, 360)
  view.reasons.slice(0, 3).forEach((reason, index) => {
    ctx.fillStyle = '#f4fbf6'
    ctx.fillText(reason.label.slice(0, 78), 64, 420 + index * 40)
  })
  ctx.fillStyle = '#f0c85a'
  ctx.font = '22px sans-serif'
  ctx.fillText('Not financial advice. This site cannot swap XMR.', 64, 560)
  ctx.fillStyle = '#9fbfb0'
  ctx.fillText(pageUrl.replace('https://', ''), 64, 596)
  return canvas.toDataURL('image/png')
}

export function ShareActions({ view }: { view: ShareView }) {
  const [note, setNote] = useState('')
  const pageUrl = `${AppConfig.baseUrl}/signals`
  const lines = shareLines(view, pageUrl)

  async function copyText() {
    try {
      await navigator.clipboard.writeText(lines.join('\n'))
      setNote('Summary copied. It does not include the planner.')
    } catch {
      setNote('Copy failed. The summary is on this page.')
    }
  }

  function download() {
    const url = paint(view, pageUrl)
    if (!url) {
      setNote('This browser could not draw the card.')
      return
    }
    const link = document.createElement('a')
    link.href = url
    link.download = 'xmr-signal.png'
    link.click()
    setNote('Card saved. It leaves out holdings and the cash budget.')
  }

  return (
    <section className="mt-8 rounded-3xl border border-[var(--hairline)] bg-[var(--lawrence)] p-4 sm:p-6">
      <h2 className="text-txt-high-contrast text-lg font-semibold">Share the reading</h2>
      <p className="text-txt-med-contrast mt-2 text-sm leading-relaxed">
        The card and the copied text carry the signal, score, price, and reasons. They do not carry holdings or the cash budget.
      </p>
      <div className="mt-4 flex flex-col gap-2 sm:flex-row">
        <button type="button" onClick={download} className="inline-flex min-h-11 items-center justify-center rounded-full bg-[var(--eyebrow)] px-4 text-sm font-semibold text-[#06110d]">
          Download card
        </button>
        <button type="button" onClick={() => void copyText()} className="inline-flex min-h-11 items-center justify-center rounded-full border border-[var(--gold-edge)] px-4 text-sm font-medium text-[var(--leah)]">
          Copy summary
        </button>
      </div>
      {note ? <p className="text-txt-med-contrast mt-3 text-sm">{note}</p> : null}
    </section>
  )
}
