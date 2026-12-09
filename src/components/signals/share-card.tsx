'use client'

import { useEffect, useState } from 'react'
import { AppConfig } from '@/config'
import type { CardTheme } from '@/lib/signals/card'
import { shareLines, sharePageUrl, xPostText, type ShareView } from '@/lib/signals/share'

function themeNow(): CardTheme {
  return document.documentElement.classList.contains('plasma') ? 'plasma' : 'forest'
}

function cardUrl(view: ShareView, theme: CardTheme): string {
  const params = new URLSearchParams({
    currency: view.currency,
    timeframe: view.timeframe,
    risk: view.risk,
    theme
  })
  return `/signals/card?${params.toString()}`
}

async function cardFile(view: ShareView, theme: CardTheme): Promise<File> {
  const res = await fetch(cardUrl(view, theme), { cache: 'no-store' })
  if (!res.ok) throw new Error('The card image did not load.')
  const blob = await res.blob()
  const png = blob.type === 'image/png' ? blob : new Blob([blob], { type: 'image/png' })
  return new File([png], 'xmr-signal.png', { type: 'image/png' })
}

export function ShareActions({ view }: { view: ShareView }) {
  const [note, setNote] = useState('')
  const [theme, setTheme] = useState<CardTheme>('forest')
  const [canFileShare, setCanFileShare] = useState(false)
  const pageUrl = sharePageUrl(AppConfig.baseUrl, view.stamp)
  const lines = shareLines(view, pageUrl)
  const post = xPostText(view, pageUrl)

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

  async function shareImage() {
    try {
      const file = await cardFile(view, theme)
      if (!navigator.canShare?.({ files: [file] })) {
        setNote('This browser cannot attach the image. Copy or download it, then paste it into the post.')
        return
      }
      await navigator.share({ files: [file], title: `XMR ${view.signal}`, text: post })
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
      link.download = 'xmr-signal.png'
      link.click()
      URL.revokeObjectURL(url)
      setNote('Image saved. Paste it into the X post. Holdings are not in it.')
    } catch {
      setNote('The card image did not download.')
    }
  }

  function postOnX() {
    const intent = new URL('https://x.com/intent/post')
    intent.searchParams.set('text', post)
    window.open(intent.toString(), '_blank', 'noopener,noreferrer')
    setNote(canFileShare ? 'The X app can take the image from Share image.' : 'X’s website cannot attach the image. Paste the copied or downloaded card into the post.')
  }

  async function copyText() {
    try {
      await navigator.clipboard.writeText(lines.join('\n'))
      setNote('Summary copied. It does not include the planner.')
    } catch {
      setNote('Copy failed. The summary is on this page.')
    }
  }

  const preview = cardUrl(view, theme)

  return (
    <section className="mt-8 rounded-3xl border border-[var(--hairline)] bg-[var(--lawrence)] p-4 sm:p-6">
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,480px)] lg:gap-6">
        <div className="min-w-0">
          <h2 className="text-txt-high-contrast text-lg font-semibold">Share the reading</h2>
          <p className="text-txt-med-contrast mt-2 text-sm leading-relaxed">
            The card is the call, score, price, and a price path. It does not include holdings or the cash budget.
          </p>
        </div>
        {/* Same-origin PNG. The query is currency, risk, timeframe, and theme. This frame only caps the on-page preview; the file stays 1200×630. */}
        <div className="w-full min-w-0 max-w-[480px] lg:col-start-2 lg:row-span-2 lg:row-start-1">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={preview}
            alt={`${view.signal} signal card`}
            width={1200}
            height={630}
            className="aspect-[1200/630] h-auto w-full rounded-2xl border border-[var(--hairline)]"
          />
        </div>
        <div className="min-w-0">
          <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
            <button type="button" onClick={() => void shareImage()} className="inline-flex min-h-11 items-center justify-center rounded-full bg-[var(--eyebrow)] px-4 text-sm font-semibold text-black">
              Share image
            </button>
            <button type="button" onClick={() => void copyImage()} className="inline-flex min-h-11 items-center justify-center rounded-full border border-[var(--gold-edge)] px-4 text-sm font-medium text-[var(--leah)]">
              Copy image
            </button>
            <button type="button" onClick={() => void downloadImage()} className="inline-flex min-h-11 items-center justify-center rounded-full border border-[var(--gold-edge)] px-4 text-sm font-medium text-[var(--leah)]">
              Download image
            </button>
            <button type="button" onClick={postOnX} className="inline-flex min-h-11 items-center justify-center rounded-full border border-[var(--gold-edge)] px-4 text-sm font-medium text-[var(--leah)]">
              Post on X
            </button>
            <button type="button" onClick={() => void copyText()} className="inline-flex min-h-11 items-center justify-center rounded-full border border-[var(--gold-edge)] px-4 text-sm font-medium text-[var(--leah)]">
              Copy summary
            </button>
          </div>
          <p className="text-txt-med-contrast mt-3 text-sm leading-relaxed">
            {canFileShare
              ? 'Share image sends the PNG into apps that accept a picture, including the X app, with the text and link.'
              : 'This browser cannot attach an image to a post. Copy or download the card, open Post on X, and paste the image into the post.'}
          </p>
          {note ? <p className="text-txt-med-contrast mt-2 text-sm">{note}</p> : null}
        </div>
      </div>
    </section>
  )
}
