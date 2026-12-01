import type { MetadataRoute } from 'next'

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'Leprechaun Swap',
    short_name: 'Leprechaun Swap',
    description: 'Native cross-chain swaps. No account, no KYC, your keys.',
    start_url: '/',
    display: 'standalone',
    background_color: '#ffffff',
    theme_color: '#111111',
    icons: [
      { src: '/apple-touch-icon.png', sizes: '180x180', type: 'image/png' },
      { src: '/clover.png', type: 'image/png' }
    ]
  }
}
