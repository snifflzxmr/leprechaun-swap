'use client'

import { useEffect, useState } from 'react'
import { AppConfig } from '@/config'
import { browsingOrigin } from '@/lib/onion'
import { signalAsset } from '@/lib/signals/asset'
import type { CardTheme } from '@/lib/signals/card'
import { shareLines, sharePageUrl, xPostText, type ShareView } from '@/lib/signals/share'

function themeNow(): CardTheme {
  return document.documentElement.classList.contains('plasma') ? 'plasma' : 'forest'
}

async function cardFile(view: ShareView, theme: CardTheme): Promise<File> {
  const res = await fetch('/api/signals/card', {
    method: 'POST',
    cache: 'no-store',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      asset: view.asset ?? 'xmr',
      currency: view.currency,
      timeframe: view.timeframe,
      risk: view.risk,
      theme,
      signal: view.signal,
      score: view.score,
      price: view.price,
      priceLabel: view.priceLabel,
      change24h: view.change24h,
      changeUp: view.changeUp ?? null,
      confidence: view.confidence,
      regime: view.regime,
      stale: view.stale,
      spark: view.spark ?? []
    })
  })
  if (!res.ok) throw new Error('The card image did not load.')
  const blob = await res.blob()
  const png = blob.type === 'image/png' ? blob : new Blob([blob], { type: 'image/png' })
  return new File([png], `${signalAsset(view.asset ?? 'xmr').fileSlug}.png`, { type: 'image/png' })
}

function copiedPageUrl(view: ShareView): string {
  const origin = typeof window === 'undefined' ? AppConfig.baseUrl : browsingOrigin(window.location.host, AppConfig.baseUrl)
  return sharePageUrl(origin, view.stamp, view.asset ?? 'xmr')
}

function postedPageUrl(view: ShareView): string {
  return sharePageUrl(AppConfig.baseUrl, view.stamp, view.asset ?? 'xmr')
}

export function ShareActions({ view }: { view: ShareView }) {
  const [note, setNote] = useState('')
  const [theme, setTheme] = useState<CardTheme>('forest')
  const [canFileShare, setCanFileShare] = useState(false)
  const [preview, setPreview] = useState('')

  useEffect(() => {
    const read = () => setTheme(themeNow())
    read()
    const observer = new MutationObserver(read)
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] })
    try {
      const probe = new File([new Uint8Array([1])], 'x.png', { type: 'image/png' })
      setCanFileShare(typeof navigator.canShare === 'function' && navigator.canShare({ files: [probe] }))
    } catch {
      setCanFileShare(false)
    }
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    let gone = false
    let objectUrl = ''
    void cardFile(view, theme)
      .then(file => {
        if (gone) return
        objectUrl = URL.createObjectURL(file)
        setPreview(objectUrl)
      })
      .catch(() => {
        if (!gone) setPreview('')
      })
    return () => {
      gone = true
      if (objectUrl) URL.revokeObjectURL(objectUrl)
    }
  }, [view, theme])

  async function shareImage() {
    try {
      const file = await cardFile(view, theme)
      if (!navigator.canShare?.({ files: [file] })) {
        setNote('This browser cannot attach the image. Copy or download it, then paste it into the post.')
        return
      }
      await navigator.share({ files: [file], title: `${signalAsset(view.asset ?? 'xmr').ticker} ${view.signal}`, text: xPostText(view, postedPageUrl(view)) })
      setNote('Shared the card image. Holdings are not in it.')
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return
      setNote('Share failed. Download the image and attach it yourself.')
    }
  }

  async function copyImage() {
    try {
      const file = await cardFile(view, theme)
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': file })])
      setNote('Image copied. Paste it into the X post.')
    } catch {
      setNote('This browser did not copy the image. Download it instead.')
    }
  }

  async function downloadImage() {
    try {
      const file = await cardFile(view, theme)
      const url = URL.createObjectURL(file)
      const link = document.createElement('a')
      link.href = url
      link.download = `${signalAsset(view.asset ?? 'xmr').fileSlug}.png`
      link.click()
      URL.revokeObjectURL(url)
      setNote('Image saved. Paste it into the X post. Holdings are not in it.')
    } catch {
      setNote('The card image did not download.')
    }
  }

  function postOnX() {
    const intent = new URL('https://x.com/intent/post')
    intent.searchParams.set('text', xPostText(view, postedPageUrl(view)))
    window.open(intent.toString(), '_blank', 'noopener,noreferrer')
    setNote(canFileShare ? 'The X app can take the image from Share image.' : 'X’s website cannot attach the image. Paste the copied or downloaded card into the post.')
  }

  async function copyText() {
    try {
      await navigator.clipboard.writeText(shareLines(view, copiedPageUrl(view)).join('\n'))
      setNote('Summary copied. It does not include the planner.')
    } catch {
      setNote('Copy failed. The summary is on this page.')
    }
  }

  return (
    <section aria-label="Share the reading" className="mx-auto w-full max-w-[480px] text-center">
      {/* The preview is rendered from the reading already on this page, so the card cannot drift from that price. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={preview || undefined}
        alt={`${view.signal} signal card`}
        width={1200}
        height={630}
        className="aspect-[1200/630] h-auto w-full rounded-2xl border border-[var(--hairline)]"
      />
      <div className="mt-4 flex flex-col items-center gap-2 sm:flex-row sm:flex-wrap sm:justify-center">
        <button type="button" onClick={() => void shareImage()} className="inline-flex min-h-11 w-full items-center justify-center rounded-full bg-[var(--eyebrow)] px-4 text-sm font-semibold text-black sm:w-auto">
          Share image
        </button>
        <button type="button" onClick={() => void copyImage()} className="inline-flex min-h-11 w-full items-center justify-center rounded-full border border-[var(--gold-edge)] px-4 text-sm font-medium text-[var(--leah)] sm:w-auto">
          Copy image
        </button>
        <button type="button" onClick={() => void downloadImage()} className="inline-flex min-h-11 w-full items-center justify-center rounded-full border border-[var(--gold-edge)] px-4 text-sm font-medium text-[var(--leah)] sm:w-auto">
          Download image
        </button>
        <button type="button" onClick={postOnX} className="inline-flex min-h-11 w-full items-center justify-center rounded-full border border-[var(--gold-edge)] px-4 text-sm font-medium text-[var(--leah)] sm:w-auto">
          Post on X
        </button>
        <button type="button" onClick={() => void copyText()} className="inline-flex min-h-11 w-full items-center justify-center rounded-full border border-[var(--gold-edge)] px-4 text-sm font-medium text-[var(--leah)] sm:w-auto">
          Copy summary
        </button>
      </div>
      <p className="text-txt-med-contrast mt-3 text-sm leading-relaxed">
        The card is the call, score, price, and a price path. It does not include holdings or the cash budget.
      </p>
      <p className="text-txt-med-contrast mt-2 text-sm leading-relaxed">
        {canFileShare
          ? 'Share image sends the PNG into apps that accept a picture, including the X app, with the text and link.'
          : 'This browser cannot attach an image to a post. Copy or download the card, open Post on X, and paste the image into the post.'}
      </p>
      {note ? <p className="text-txt-med-contrast mt-2 text-sm">{note}</p> : null}
    </section>
  )
}

/** Reserves the hero box until a reading exists, so the card stays at the top. */
export function SharePreviewSlot() {
  return (
    <div className="mx-auto w-full max-w-[480px]" aria-hidden="true">
      <div className="aspect-[1200/630] w-full rounded-2xl border border-dashed border-[var(--hairline)] bg-[var(--lawrence)]" />
    </div>
  )
}
