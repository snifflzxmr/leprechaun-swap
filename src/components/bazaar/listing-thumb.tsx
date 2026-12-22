import { safeListingImageSrc } from './listing-image'

export function ListingThumb({
  image,
  title,
  hero = false,
  photoCount = 0
}: {
  image: string | null | undefined
  title: string
  hero?: boolean
  photoCount?: number
}) {
  const src = safeListingImageSrc(image)
  const frame = hero ? 'h-56 w-full md:h-72' : 'h-36 w-full'
  const badge =
    photoCount > 1 ? (
      <span className="absolute right-2 bottom-2 rounded-full bg-black/65 px-2 py-0.5 text-[11px] font-medium text-white">{photoCount} photos</span>
    ) : null
  if (src) {
    return (
      <div className="relative">
        {/* Data URLs are seller-supplied but already restricted to PNG/JPEG/WebP. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={src} alt={title} className={`${frame} rounded-xl object-cover`} />
        {badge}
      </div>
    )
  }
  return (
    <div className="relative">
      <div
        className={`${frame} flex items-end rounded-xl bg-[linear-gradient(135deg,var(--lp-emerald-deep),var(--lp-gold))] p-3 text-sm font-semibold text-white`}
        aria-hidden="true"
      >
        Leprechaun Bazaar
      </div>
      {badge}
    </div>
  )
}
