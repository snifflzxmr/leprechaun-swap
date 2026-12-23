export function StarRating({ rating, count }: { rating: string | number | null | undefined; count?: number }) {
  const value = rating == null || rating === '' ? null : Number(rating)
  if (value == null || !Number.isFinite(value) || value <= 0) {
    return count ? <span className="text-txt-med-contrast">{count} reviews</span> : null
  }
  const filled = Math.round(value)
  return (
    <span className="inline-flex items-center gap-1" aria-label={`${value.toFixed(1)} stars${count != null ? ` from ${count} reviews` : ''}`}>
      <span className="text-[var(--lp-gold)]" aria-hidden="true">
        {'★'.repeat(Math.min(5, Math.max(0, filled)))}
        {'☆'.repeat(Math.max(0, 5 - filled))}
      </span>
      <span>
        {value.toFixed(1)}
        {count != null ? ` (${count})` : ''}
      </span>
    </span>
  )
}
