'use client'

import { useState } from 'react'
import { safeListingImageSrc } from './listing-image'

export function ListingThumb({
  image,
  title,
  hero = false,
  compact = false,
  photoCount = 0
}: {
  image: string | null | undefined
  title: string
  hero?: boolean
  compact?: boolean
  photoCount?: number
}) {
  const allowed = safeListingImageSrc(image)
  const [failed, setFailed] = useState<string | null>(null)
  const src = allowed && failed !== allowed ? allowed : null
  const frame = compact
    ? 'size-16 shrink-0 rounded-lg p-1'
    : hero
      ? 'aspect-[4/3] max-h-[520px] w-full rounded-xl p-3'
      : 'aspect-[4/3] w-full rounded-xl p-2'
  const badge =
    photoCount > 1 && !compact ? (
      <span className="absolute right-2 bottom-2 rounded-full bg-black/65 px-2 py-0.5 text-[11px] font-medium text-white">{photoCount} photos</span>
    ) : null
  if (src) {
    return (
      <div className={`relative flex items-center justify-center overflow-hidden bg-[var(--lp-night)] ${frame}`}>
        {/* Data URLs are seller-supplied but already restricted to PNG/JPEG/WebP. Cover URLs stay on this origin. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={src} alt={title} className="max-h-full max-w-full object-contain" onError={() => setFailed(src)} />
        {badge}
      </div>
    )
  }
  return (
    <div className={`relative overflow-hidden ${compact ? 'size-16 shrink-0 rounded-lg' : hero ? 'aspect-[4/3] max-h-[520px] w-full rounded-xl' : 'aspect-[4/3] w-full rounded-xl'}`}>
      <div
        className="flex h-full w-full items-end bg-[linear-gradient(135deg,var(--lp-emerald-deep),var(--lp-gold))] p-3 text-sm font-semibold text-white"
        aria-hidden="true"
      >
        {compact ? '' : 'Leprechaun Bazaar'}
      </div>
      {badge}
    </div>
  )
}
