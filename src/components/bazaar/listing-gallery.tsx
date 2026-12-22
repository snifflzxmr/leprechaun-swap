'use client'

import { useState } from 'react'
import { safeListingImageSrc } from './listing-image'
import { ListingThumb } from './listing-thumb'

export function ListingGallery({ images, title }: { images: string[]; title: string }) {
  const photos = images.map(safeListingImageSrc).filter((src): src is string => Boolean(src))
  const [active, setActive] = useState(0)
  const current = photos[Math.min(active, Math.max(photos.length - 1, 0))] ?? null

  if (photos.length === 0) return <ListingThumb image={null} title={title} hero />

  return (
    <div>
      <ListingThumb image={current} title={title} hero photoCount={photos.length} />
      {photos.length > 1 ? (
        <div className="mt-2 flex gap-2 overflow-x-auto pb-1">
          {photos.map((src, index) => (
            <button
              key={`${index}-${src.slice(-12)}`}
              type="button"
              className={`shrink-0 overflow-hidden rounded-lg border ${index === active ? 'border-[var(--lp-gold)]' : 'border-[var(--hairline)]'}`}
              onClick={() => setActive(index)}
              aria-label={`Show photo ${index + 1} of ${photos.length}`}
              aria-pressed={index === active}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={src} alt="" className="h-14 w-14 object-cover" />
            </button>
          ))}
        </div>
      ) : null}
    </div>
  )
}
