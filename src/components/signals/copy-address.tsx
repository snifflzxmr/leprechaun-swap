'use client'

import { useState } from 'react'

export function CopyAddress({ address }: { address: string }) {
  const [state, setState] = useState<'idle' | 'copied' | 'failed'>('idle')

  async function onCopy() {
    try {
      await navigator.clipboard.writeText(address)
      setState('copied')
    } catch {
      setState('failed')
    }
  }

  const label = state === 'copied' ? 'Copied' : state === 'failed' ? 'Select the address' : 'Copy address'

  return (
    <button
      type="button"
      onClick={() => void onCopy()}
      className="inline-flex min-h-11 items-center justify-center rounded-full border border-[var(--gold-edge)] px-4 text-sm font-medium text-[var(--leah)] hover:bg-[color-mix(in_oklab,var(--eyebrow)_12%,transparent)]"
    >
      {label}
    </button>
  )
}
