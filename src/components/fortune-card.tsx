'use client'

import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useTheme } from 'next-themes'
import { useTranslations } from 'next-intl'
import {
  FORTUNE_CARD_THEMES,
  FORTUNE_HEIGHT,
  FORTUNE_LINE_COUNT,
  FORTUNE_LINE_KEYS,
  FORTUNE_WIDTH,
  fortuneIndex,
  fortuneSeed,
  fortuneTheme,
  nextFortuneTheme,
  paintFortuneCard,
  type FortuneThemeName
} from '@/lib/fortune'
import {
  canShareFiles,
  canvasToPngBlob,
  downloadPng,
  fortuneFileName,
  fortuneShareText,
  FORTUNE_SHARE_HOST,
  isAppleTouchDevice,
  isShareAbort
} from '@/lib/fortune-export'

export type FortuneFields = {
  amountFrom: string
  tickerFrom: string
  chainFrom: string
  amountTo: string
  tickerTo: string
  chainTo: string
}

function canvasFonts() {
  const body = getComputedStyle(document.body).fontFamily || 'sans-serif'
  const display = getComputedStyle(document.documentElement).getPropertyValue('--font-fraunces').trim()
  return { font: body, displayFont: display ? `${display}, ${body}` : body }
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image()
    image.onload = () => resolve(image)
    image.onerror = () => reject(new Error(src))
    image.src = src
  })
}

async function loadEmblem(theme: FortuneThemeName): Promise<HTMLImageElement | null> {
  try {
    if (theme === 'cannabis') return await loadImage('/cannabis-leaf.png')
    return null
  } catch {
    return null
  }
}

export function FortuneButton({ fields, className }: { fields: FortuneFields; className?: string }) {
  const t = useTranslations('fortune')
  const { theme } = useTheme()
  const [open, setOpen] = useState(false)
  const [cardTheme, setCardTheme] = useState<FortuneThemeName>(() => fortuneTheme(theme))
  const [lineOffset, setLineOffset] = useState(0)
  const [note, setNote] = useState('')
  const [ready, setReady] = useState(false)
  const canvas = useRef<HTMLCanvasElement>(null)
  const png = useRef<Blob | null>(null)
  const seed = fortuneSeed(fields)
  const lineKey = FORTUNE_LINE_KEYS[cardTheme][(fortuneIndex(seed, FORTUNE_LINE_COUNT) + lineOffset) % FORTUNE_LINE_COUNT] ?? FORTUNE_LINE_KEYS[cardTheme][0]
  const line = t(lineKey)
  const amountFrom = fields.amountFrom
  const tickerFrom = fields.tickerFrom
  const chainFrom = fields.chainFrom
  const amountTo = fields.amountTo
  const tickerTo = fields.tickerTo
  const chainTo = fields.chainTo

  useEffect(() => {
    if (!open) return
    setCardTheme(fortuneTheme(theme))
    setLineOffset(0)
    setNote('')
  }, [open, theme])

  useEffect(() => {
    if (!open || !canvas.current) return
    const node = canvas.current
    let cancel = false
    setReady(false)
    png.current = null
    const paint = async () => {
      try {
        await document.fonts?.ready
      } catch {
        // Canvas can still draw with the fallback family.
      }
      const emblem = await loadEmblem(cardTheme)
      if (cancel || !node) return
      const fonts = canvasFonts()
      paintFortuneCard(node, {
        amountFrom,
        tickerFrom,
        chainFrom,
        amountTo,
        tickerTo,
        chainTo,
        line,
        brand: t('brand'),
        caption: t('hint'),
        kicker: t(cardTheme),
        theme: cardTheme,
        emblem,
        ...fonts
      })
      try {
        const blob = await canvasToPngBlob(node)
        if (cancel) return
        png.current = blob
        setReady(true)
      } catch {
        if (!cancel) {
          png.current = null
          setReady(false)
          setNote(t('exportFailed'))
        }
      }
    }
    void paint()
    return () => {
      cancel = true
    }
  }, [open, amountFrom, tickerFrom, chainFrom, amountTo, tickerTo, chainTo, line, cardTheme, t])

  useEffect(() => {
    if (!open) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      event.preventDefault()
      event.stopPropagation()
      setOpen(false)
    }
    document.addEventListener('keydown', onKey, true)
    return () => document.removeEventListener('keydown', onKey, true)
  }, [open])

  const fileOf = () => {
    const blob = png.current
    if (!blob) return null
    return new File([blob], fortuneFileName(cardTheme), { type: 'image/png' })
  }

  const shareText = () =>
    fortuneShareText({
      line,
      amountFrom,
      tickerFrom,
      amountTo,
      tickerTo
    })

  const onDownload = () => {
    const file = fileOf()
    if (!file) {
      setNote(t('exportFailed'))
      return
    }
    downloadPng(file, file.name)
    if (isAppleTouchDevice() && canShareFiles(file)) {
      void navigator.share({ files: [file], title: t('brand'), text: shareText() }).catch(error => {
        if (!isShareAbort(error)) setNote(t('downloaded'))
      })
    }
    setNote(t('downloaded'))
  }

  const copyImage = async (file: File) => {
    const item = new ClipboardItem({ 'image/png': Promise.resolve(file) })
    await navigator.clipboard.write([item])
  }

  const onShare = async () => {
    const file = fileOf()
    if (!file) {
      setNote(t('exportFailed'))
      return
    }
    const text = shareText()
    if (canShareFiles(file)) {
      try {
        await navigator.share({ files: [file], title: t('brand'), text, url: FORTUNE_SHARE_HOST })
        setNote(t('shared'))
        return
      } catch (error) {
        if (isShareAbort(error)) return
      }
    }
    if (typeof navigator.share === 'function') {
      try {
        await navigator.share({ title: t('brand'), text, url: FORTUNE_SHARE_HOST })
        setNote(t('shared'))
        return
      } catch (error) {
        if (isShareAbort(error)) return
      }
    }
    try {
      await copyImage(file)
      setNote(t('copiedImage'))
      return
    } catch {
      // Clipboard image writes are blocked in some desktop browsers.
    }
    try {
      await navigator.clipboard.writeText(text)
      setNote(t('copiedText'))
      return
    } catch {
      // Text copy can fail without clipboard permission.
    }
    downloadPng(file, file.name)
    setNote(t('downloaded'))
  }

  const dialog = open ? (
    <div
      className="pointer-events-auto fixed inset-0 z-[100] flex items-end justify-center overflow-y-auto bg-black/60 p-3 sm:items-center sm:p-4"
      role="presentation"
      onClick={() => setOpen(false)}
      onPointerDown={event => event.stopPropagation()}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="fortune-title"
        className="bg-modal pointer-events-auto my-auto max-h-[92vh] w-full max-w-md overflow-auto rounded-3xl border p-4"
        onClick={event => event.stopPropagation()}
      >
        <h2 id="fortune-title" className="text-txt-high-contrast text-lg font-semibold">
          {t('title')}
        </h2>
        <p className="text-txt-label-small mt-1 text-xs leading-relaxed">{t('hint')}</p>
        <div className="mt-3 grid grid-cols-3 gap-2">
          {FORTUNE_CARD_THEMES.map(name => (
            <button
              key={name}
              type="button"
              className={`rounded-full px-3 py-2 text-xs font-semibold ${cardTheme === name ? 'bg-green-default text-txt-green-default' : 'text-txt-high-contrast border border-[var(--surface-border)]'}`}
              onClick={() => {
                setCardTheme(name)
                setLineOffset(0)
                setNote('')
              }}
            >
              {t(name)}
            </button>
          ))}
        </div>
        <canvas ref={canvas} className="mt-3 h-auto w-full rounded-2xl" style={{ aspectRatio: `${FORTUNE_WIDTH} / ${FORTUNE_HEIGHT}` }} />
        <div className="mt-3 grid grid-cols-2 gap-2">
          <button
            type="button"
            className="bg-green-default text-txt-green-default rounded-full px-3 py-2 text-sm font-semibold disabled:opacity-50"
            onClick={onDownload}
            disabled={!ready}
          >
            {t('download')}
          </button>
          <button
            type="button"
            className="text-txt-high-contrast rounded-full border border-[var(--surface-border)] px-3 py-2 text-sm font-semibold disabled:opacity-50"
            onClick={() => void onShare()}
            disabled={!ready}
          >
            {t('share')}
          </button>
        </div>
        <button
          type="button"
          className="text-txt-high-contrast mt-2 w-full rounded-full border border-[var(--surface-border)] px-3 py-2 text-sm font-semibold"
          onClick={() => {
            setLineOffset(offset => offset + 1)
            if ((lineOffset + 1) % FORTUNE_LINE_COUNT === 0) setCardTheme(current => nextFortuneTheme(current))
            setNote('')
          }}
        >
          {t('next')}
        </button>
        <p className="text-txt-label-small mt-2 min-h-5 text-center text-xs" aria-live="polite">
          {note || (ready ? '' : t('preparing'))}
        </p>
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
