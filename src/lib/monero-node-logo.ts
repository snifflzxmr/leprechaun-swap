import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { MONERO_NODE_LOGO_PNG, MONERO_NODE_LOGO_WEBP } from '@/lib/monero-node'

export function moneroNodeLogo(root = process.cwd()): { webp: string; png: string } | null {
  const webp = join(root, 'public', MONERO_NODE_LOGO_WEBP.slice(1))
  const png = join(root, 'public', MONERO_NODE_LOGO_PNG.slice(1))
  if (!existsSync(webp) || !existsSync(png)) return null
  return { webp: MONERO_NODE_LOGO_WEBP, png: MONERO_NODE_LOGO_PNG }
}
