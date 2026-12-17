import type { MetadataRoute } from 'next'

// Android draws the installed-app splash from these icons, inside a circle,
// and shrinks the artwork a second time when the file already has padding.
// Both purposes are the full logo plus the LEPRECHAUN SWAP wordmark.
// `any` files fill about 95% of the canvas height. Maskable files keep every
// opaque pixel of that poster inside a centered circle of about 84.5% of the
// canvas, on background_color, so a round mask does not crop the hat, the
// coin, or the wordmark.
const icons = [72, 96, 128, 144, 152, 180, 192, 384, 512].map(size => ({
  src: `/icons/pwa/icon-${size}.png`,
  sizes: `${size}x${size}`,
  type: 'image/png',
  purpose: 'any' as const
}))

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'Leprechaun Swap',
    short_name: 'Leprechaun',
    description: 'Native cross-chain swaps. No account, no KYC, your keys.',
    id: '/',
    start_url: '/',
    scope: '/',
    display: 'standalone',
    background_color: '#06110d',
    theme_color: '#06110d',
    icons: [
      ...icons,
      { src: '/icons/pwa/maskable-192.png', sizes: '192x192', type: 'image/png', purpose: 'maskable' },
      { src: '/icons/pwa/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }
    ]
  }
}
