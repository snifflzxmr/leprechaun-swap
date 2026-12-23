export function AdminBadge({ size = 'sm' }: { size?: 'sm' | 'md' }) {
  const sizeClass = size === 'md' ? 'bazaar-admin-badge-md' : 'bazaar-admin-badge-sm'
  return (
    <span className={`bazaar-admin-badge ${sizeClass}`} aria-label="Admin">
      <svg className="bazaar-admin-badge-icon" viewBox="0 0 20 20" aria-hidden="true" focusable="false">
        <path
          className="bazaar-admin-badge-crown"
          d="M3.1 8.15 5.35 4.4 8.05 7.05 10 3.25l1.95 3.8 2.7-2.65 2.25 3.75-1.35 1.85H4.45L3.1 8.15Z"
        />
        <path
          className="bazaar-admin-badge-shield"
          d="M4.7 10.35h10.6v1.2c0 2.85-2.28 5.05-5.3 5.05s-5.3-2.2-5.3-5.05v-1.2Z"
        />
        <path
          className="bazaar-admin-badge-star"
          d="M10 11.15 10.62 12.5l1.48.16-1.1 1.02.32 1.46L10 14.4l-1.32.74.32-1.46-1.1-1.02 1.48-.16L10 11.15Z"
        />
      </svg>
      <span className="bazaar-admin-badge-label">Admin</span>
    </span>
  )
}
