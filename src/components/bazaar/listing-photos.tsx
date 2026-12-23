'use client'

import { compressListingImage, safeListingImageSrc } from './listing-image'

const MAX_PHOTOS = 5

export function ListingPhotos({
  images,
  onChange,
  onError
}: {
  images: string[]
  onChange: (images: string[]) => void
  onError: (message: string) => void
}) {
  async function addFiles(fileList: FileList | null) {
    if (!fileList?.length) return
    const room = MAX_PHOTOS - images.length
    if (room <= 0) {
      onError('A listing can have at most 5 photos.')
      return
    }
    const files = Array.from(fileList).slice(0, room)
    try {
      const next = [...images]
      for (const file of files) next.push(await compressListingImage(file))
      onChange(next)
      onError('')
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Could not use that photo')
    }
  }

  return (
    <div className="grid gap-2">
      <label className="grid gap-1 text-sm">
        Listing photos (optional PNG, JPEG, or WebP, up to 5)
        <input
          type="file"
          accept="image/png,image/jpeg,image/webp"
          multiple
          disabled={images.length >= MAX_PHOTOS}
          onChange={event => {
            void addFiles(event.target.files)
            event.target.value = ''
          }}
        />
      </label>
      <p className="text-txt-med-contrast text-xs">
        {images.length} / {MAX_PHOTOS} photos
        {images.length > 0 ? ' · Photo 1 is the cover' : ''}
      </p>
      {images.length > 0 ? (
        <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {images.map((image, index) => {
            const src = safeListingImageSrc(image)
            if (!src) return null
            return (
              <li key={`${index}-${src.slice(-16)}`} className="relative overflow-hidden rounded-xl border border-[var(--hairline)]">
                <div className="flex aspect-square items-center justify-center bg-[var(--lp-night)] p-2">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={src} alt={index === 0 ? 'Cover photo' : `Photo ${index + 1}`} className="max-h-full max-w-full object-contain" />
                </div>
                <div className="flex flex-wrap gap-2 p-2 text-xs">
                  {index === 0 ? <span className="rounded-full bg-black/65 px-2 py-0.5 text-[11px] text-white">Cover</span> : null}
                  {index > 0 ? (
                    <button
                      type="button"
                      className="underline"
                      onClick={() => {
                        const next = [...images]
                        const [picked] = next.splice(index, 1)
                        next.unshift(picked)
                        onChange(next)
                      }}
                    >
                      Set as cover
                    </button>
                  ) : null}
                  <button type="button" className="underline" onClick={() => onChange(images.filter((_, item) => item !== index))}>
                    Remove
                  </button>
                </div>
              </li>
            )
          })}
        </ul>
      ) : null}
    </div>
  )
}
