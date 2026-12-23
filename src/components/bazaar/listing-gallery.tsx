'use client'

import { useEffect, useState } from 'react'
import * as DialogPrimitive from '@radix-ui/react-dialog'
import { XIcon } from 'lucide-react'
import { safeListingImageSrc } from './listing-image'
import { ListingThumb } from './listing-thumb'

export function ListingGallery({ images, title }: { images: string[]; title: string }) {
  const photos = images.map(safeListingImageSrc).filter((src): src is string => Boolean(src))
  const [active, setActive] = useState(0)
  const [open, setOpen] = useState(false)
  const currentIndex = Math.min(active, Math.max(photos.length - 1, 0))
  const current = photos[currentIndex] ?? null

  useEffect(() => {
    if (!open) return
    function onKey(event: KeyboardEvent) {
      if (event.key === 'ArrowRight') setActive(index => (photos.length ? (index + 1) % photos.length : 0))
      if (event.key === 'ArrowLeft') setActive(index => (photos.length ? (index - 1 + photos.length) % photos.length : 0))
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, photos.length])

  if (photos.length === 0) return <ListingThumb image={null} title={title} hero />

  return (
    <div>
      <button
        type="button"
        className="block w-full cursor-zoom-in text-left"
        onClick={() => setOpen(true)}
        aria-label={`View full-size photo of ${title}`}
      >
        <ListingThumb image={current} title={title} hero photoCount={photos.length} />
      </button>
      {photos.length > 1 ? (
        <div className="mt-2 flex gap-2 overflow-x-auto pb-1">
          {photos.map((src, index) => (
            <button
              key={`${index}-${src.slice(-12)}`}
              type="button"
              className={`flex size-16 shrink-0 items-center justify-center overflow-hidden rounded-lg border bg-[var(--lp-night)] p-1 ${index === active ? 'border-[var(--lp-gold)]' : 'border-[var(--hairline)]'}`}
              onClick={() => setActive(index)}
              aria-label={`Show photo ${index + 1} of ${photos.length}`}
              aria-pressed={index === active}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={src} alt="" className="max-h-full max-w-full object-contain" />
            </button>
          ))}
        </div>
      ) : null}
      <DialogPrimitive.Root open={open} onOpenChange={setOpen}>
        <DialogPrimitive.Portal>
          <DialogPrimitive.Overlay className="fixed inset-0 z-[90] bg-black/80" />
          <DialogPrimitive.Content
            className="fixed inset-0 z-[91] flex items-center justify-center p-4 outline-none"
            onClick={event => {
              if (event.target === event.currentTarget) setOpen(false)
            }}
          >
            <DialogPrimitive.Title className="sr-only">{title} photo</DialogPrimitive.Title>
            <DialogPrimitive.Description className="sr-only">
              Full-size listing photo {currentIndex + 1} of {photos.length}. Press Escape or click outside to close.
            </DialogPrimitive.Description>
            {current ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={current} alt={title} className="max-h-[90vh] max-w-[min(96vw,1100px)] object-contain" />
            ) : null}
            {photos.length > 1 ? (
              <>
                <button
                  type="button"
                  className="absolute top-1/2 left-3 -translate-y-1/2 rounded-full bg-black/65 px-3 py-2 text-sm text-white"
                  onClick={() => setActive(index => (index - 1 + photos.length) % photos.length)}
                  aria-label="Previous photo"
                >
                  Prev
                </button>
                <button
                  type="button"
                  className="absolute top-1/2 right-3 -translate-y-1/2 rounded-full bg-black/65 px-3 py-2 text-sm text-white"
                  onClick={() => setActive(index => (index + 1) % photos.length)}
                  aria-label="Next photo"
                >
                  Next
                </button>
              </>
            ) : null}
            <DialogPrimitive.Close
              className="absolute top-3 right-3 rounded-full bg-black/65 p-2 text-white"
              aria-label="Close photo"
            >
              <XIcon className="size-5" />
            </DialogPrimitive.Close>
          </DialogPrimitive.Content>
        </DialogPrimitive.Portal>
      </DialogPrimitive.Root>
    </div>
  )
}
