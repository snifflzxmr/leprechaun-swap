'use client'

import { safeListingImageSrc } from './listing-image'

function initials(username: string): string {
  const clean = username.trim()
  if (!clean) return '?'
  return clean.slice(0, 2).toUpperCase()
}

export function BazaarAvatar({
  username,
  avatarUrl,
  size = 40
}: {
  username: string
  avatarUrl?: string | null
  size?: number
}) {
  const src = safeListingImageSrc(avatarUrl)
  const label = `${username} profile picture`
  if (src) {
    return (
      // Data URLs are already validated as PNG/JPEG/WebP. next/image is a poor fit for inline avatars.
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={src}
        alt={label}
        width={size}
        height={size}
        className="shrink-0 rounded-full object-cover"
        style={{ width: size, height: size }}
      />
    )
  }
  return (
    <span
      aria-label={label}
      className="inline-flex shrink-0 items-center justify-center rounded-full bg-[var(--lp-emerald)]/20 text-xs font-semibold text-[var(--lp-gold)]"
      style={{ width: size, height: size }}
    >
      {initials(username)}
    </span>
  )
}
