'use client'

import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useTheme } from 'next-themes'
import { useTranslations } from 'next-intl'
import { noteFlag } from '@/lib/achievements'
import { FORTUNE_LINE_COUNT, fortuneIndex, fortuneSeed, paintFortuneCard } from '@/lib/fortune'

export type FortuneFields = {
  amountFrom: string
  tickerFrom: string
  chainFrom: string
  amountTo: string
  tickerTo: string
  chainTo: string
}

const LINES = ['line1', 'line2', 'line3', 'line4', 'line5', 'line6'] as const

export function FortuneButton({ fields, className }: { fields: FortuneFields; className?: string }) {
  const t = useTranslations('fortune')
  const { theme } = useTheme()
  const [open, setOpen] = useState(false)
  const canvas = useRef<HTMLCanvasElement>(null)
  const line = t(LINES[fortuneIndex(fortuneSeed(fields), FORTUNE_LINE_COUNT)] ?? 'line1')

  useEffect(() => {
    if (!open || !canvas.current) return
    paintFortuneCard(canvas.current, {
      ...fields,
      line,
      brand: t('brand'),
      caption: t('hint'),
      theme: theme === 'plasma' ? 'plasma' : 'forest'
    })
    noteFlag('fortune')
  }, [open, fields, line, theme, t])

  const blob = async () => {
    const node = canvas.current
    if (!node) return null
    return new Promise<Blob | null>(resolve => node.toBlob(resolve, 'image/png'))
  }

  const onDownload = async () => {
    const file = await blob()
    if (!file) return
    const url = URL.createObjectURL(file)
    const link = document.createElement('a')
    link.href = url
    link.download = 'leprechaun-fortune.png'
    document.body.appendChild(link)
    link.click()
    link.remove()
    // Revoking in the same turn cancels the download in Firefox and Safari.
    window.setTimeout(() => URL.revokeObjectURL(url), 1500)
  }

  useEffect(() => {
    if (!open) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false)
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [open])

  const onShare = async () => {
    const file = await blob()
    if (!file) return
    const image = new File([file], 'leprechaun-fortune.png', { type: 'image/png' })
    const canShare = typeof navigator.share === 'function' && (!navigator.canShare || navigator.canShare({ files: [image] }))
    if (canShare) {
      try {
        await navigator.share({ files: [image], title: t('brand') })
        return
      } catch (error) {
        // A cancelled share sheet is the visitor choosing not to send the card.
        if (error instanceof DOMException && error.name === 'AbortError') return
      }
    }
    await onDownload()
  }

  const dialog = open ? (
    <div className="fixed inset-0 z-[80] flex items-end justify-center overflow-y-auto bg-black/60 p-4 sm:items-center" role="presentation" onClick={() => setOpen(false)}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="fortune-title"
        className="bg-modal my-auto max-h-[92vh] w-full max-w-md overflow-auto rounded-3xl border p-4"
        onClick={event => event.stopPropagation()}
      >
            <h2 id="fortune-title" className="text-txt-high-contrast text-lg font-semibold">
              {t('title')}
            </h2>
            <p className="text-txt-label-small mt-1 text-xs leading-relaxed">{t('hint')}</p>
            <canvas ref={canvas} className="mt-3 h-auto w-full rounded-2xl" />
            <div className="mt-3 flex gap-2">
              <button type="button" className="bg-green-default text-txt-green-default flex-1 rounded-full px-4 py-2 text-sm font-semibold" onClick={onDownload}>
                {t('download')}
              </button>
              <button type="button" className="text-txt-high-contrast flex-1 rounded-full border border-[var(--surface-border)] px-4 py-2 text-sm font-semibold" onClick={onShare}>
                {t('share')}
              </button>
            </div>
      </div>
    </div>
  ) : null

  return (
    <>
      <button type="button" className={className ?? 'text-txt-high-contrast text-xs font-semibold underline underline-offset-2'} onClick={() => setOpen(true)}>
        {t('button')}
      </button>
      {dialog && createPortal(dialog, document.body)}
    </>
  )
}
