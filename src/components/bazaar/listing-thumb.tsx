import { safeListingImageSrc } from './listing-image'

export function ListingThumb({ image, title, hero = false }: { image: string | null | undefined; title: string; hero?: boolean }) {
  const src = safeListingImageSrc(image)
  const frame = hero ? 'h-56 w-full md:h-72' : 'h-36 w-full'
  if (src) {
    return (
      // Data URLs are seller-supplied but already restricted to PNG/JPEG/WebP.
      // eslint-disable-next-line @next/next/no-img-element
      <img src={src} alt={title} className={`${frame} rounded-xl object-cover`} />
    )
  }
  return (
    <div
      className={`${frame} flex items-end rounded-xl bg-[linear-gradient(135deg,var(--lp-emerald-deep),var(--lp-gold))] p-3 text-sm font-semibold text-white`}
      aria-hidden="true"
    >
      Leprechaun Bazaar
    </div>
  )
}
