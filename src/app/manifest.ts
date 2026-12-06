import type { MetadataRoute } from 'next'

const icons = [72, 96, 128, 144, 152, 180, 192, 384, 512].map(size => ({
  src: `/icons/pwa/icon-${size}.png`,
  sizes: `${size}x${size}`,
  type: 'image/png'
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
    background_color: '#071610',
    theme_color: '#071610',
    icons: [
      ...icons,
      { src: '/icons/pwa/maskable-192.png', sizes: '192x192', type: 'image/png', purpose: 'maskable' },
      { src: '/icons/pwa/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }
    ]
  }
}
