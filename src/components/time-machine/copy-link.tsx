'use client'

import { useState } from 'react'

export function CopyLink({ url }: { url: string }) {
  const [note, setNote] = useState('')

  return (
    <div className="mt-3">
      <div className="flex flex-col gap-2 sm:flex-row">
        <input
          readOnly
          value={url}
          aria-label="Result link"
          onFocus={event => event.currentTarget.select()}
          className="border-[var(--gold-edge)] bg-[var(--inset)] text-txt-high-contrast min-h-11 w-full rounded-full border px-4 text-sm"
        />
        <button
          type="button"
          onClick={() => {
            void navigator.clipboard.writeText(url).then(
              () => setNote('Link copied.'),
              () => setNote('Select the link and copy it.')
            )
          }}
          className="inline-flex min-h-11 shrink-0 items-center justify-center rounded-full border border-[var(--gold-edge)] px-4 text-sm font-medium text-[var(--leah)]"
        >
          Copy link
        </button>
      </div>
      {note ? <p className="text-txt-med-contrast mt-2 text-sm">{note}</p> : null}
    </div>
  )
}
