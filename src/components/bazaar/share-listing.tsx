'use client'

import { useEffect, useRef, useState, type MouseEvent } from 'react'
import { listingSharePayload } from '@/lib/bazaar/share'

type ShareState = 'idle' | 'copied' | 'failed'

async function writeClipboard(value: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(value)
      return true
    }
  } catch {
    // Fall through to the selection copy below.
  }
  try {
    const field = document.createElement('textarea')
    field.value = value
    field.setAttribute('readonly', '')
    field.style.position = 'fixed'
    field.style.left = '-9999px'
    document.body.appendChild(field)
    field.select()
    const ok = document.execCommand('copy')
    field.remove()
    return ok
  } catch {
    return false
  }
}

function shareAborted(error: unknown): boolean {
  return error instanceof DOMException && error.name === 'AbortError'
}

export function ShareListingButton({
  id,
  title,
  priceXmr,
  compact = false
}: {
  id: string
  title: string
  priceXmr?: string | null
  compact?: boolean
}) {
  const [state, setState] = useState<ShareState>('idle')
  const timer = useRef<number | null>(null)

  useEffect(() => {
    return () => {
      if (timer.current != null) window.clearTimeout(timer.current)
    }
  }, [])

  function flash(next: ShareState) {
    setState(next)
    if (timer.current != null) window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => setState('idle'), 1800)
  }

  async function copyLink(url: string) {
    const ok = await writeClipboard(url)
    flash(ok ? 'copied' : 'failed')
  }

  async function onShare(event: MouseEvent<HTMLButtonElement>) {
    event.preventDefault()
    event.stopPropagation()
    const payload = listingSharePayload({
      id,
      title,
      priceXmr,
      origin: window.location.origin
    })
    if (!payload) {
      flash('failed')
      return
    }
    if (typeof navigator.share === 'function') {
      try {
        await navigator.share({ title: payload.title, text: payload.text, url: payload.url })
        return
      } catch (error) {
        if (shareAborted(error)) return
      }
    }
    await copyLink(payload.url)
  }

  const label = state === 'copied' ? 'Copied link' : state === 'failed' ? 'Could not copy' : 'Share'
  const className = compact
    ? 'underline'
    : 'w-full rounded-xl border border-[var(--hairline)] px-3 py-2 text-sm'

  return (
    <button type="button" className={className} onClick={event => void onShare(event)} aria-live="polite">
      {label}
    </button>
  )
}
