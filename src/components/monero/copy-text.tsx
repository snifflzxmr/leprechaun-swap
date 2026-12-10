'use client'

import { useEffect, useRef, useState } from 'react'

type CopyState = 'idle' | 'copied' | 'failed'

async function writeText(value: string): Promise<boolean> {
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

export function CopyText({ text, label }: { text: string; label: string }) {
  const [state, setState] = useState<CopyState>('idle')
  const timer = useRef<number | null>(null)

  useEffect(() => {
    return () => {
      if (timer.current != null) window.clearTimeout(timer.current)
    }
  }, [])

  async function onCopy() {
    const ok = await writeText(text)
    setState(ok ? 'copied' : 'failed')
    if (timer.current != null) window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => setState('idle'), 1500)
  }

  const shown = state === 'copied' ? 'Copied' : state === 'failed' ? 'Could not copy' : label

  return (
    <button
      type="button"
      onClick={() => void onCopy()}
      aria-live="polite"
      className="inline-flex min-h-11 w-full shrink-0 items-center justify-center rounded-2xl border border-[var(--gold-edge)] bg-[var(--inset)] px-4 text-sm font-semibold text-[var(--txt-high-contrast)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--eyebrow)] sm:w-auto"
    >
      {shown}
    </button>
  )
}
