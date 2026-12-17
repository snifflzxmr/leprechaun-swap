'use client'

import { useEffect, useState } from 'react'

export function CopyCommands({ text }: { text: string }) {
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    if (!copied) return
    const timer = window.setTimeout(() => setCopied(false), 1500)
    return () => window.clearTimeout(timer)
  }, [copied])

  return (
    <button
      type="button"
      className="text-txt-high-contrast mt-2 text-sm underline underline-offset-2"
      onClick={() => {
        const write = navigator.clipboard?.writeText(text)
        if (!write) return
        write.then(
          () => setCopied(true),
          () => setCopied(false)
        )
      }}
    >
      {copied ? 'Copied' : 'Copy commands'}
    </button>
  )
}
