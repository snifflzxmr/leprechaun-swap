import { NextRequest } from 'next/server'
import { NO_STORE_HEADERS } from '@/lib/cdn-cache'
import { parseSignalAsset } from '@/lib/signals/asset'
import { handleSignalCard } from '@/lib/signals/card-handler'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(req: NextRequest) {
  const requested = req.nextUrl.searchParams.get('asset')
  if (!requested) return handleSignalCard(req, 'xmr')
  const asset = parseSignalAsset(requested)
  if (!asset) return new Response('Unsupported coin', { status: 404, headers: { 'content-type': 'text/plain; charset=utf-8', ...NO_STORE_HEADERS } })
  return handleSignalCard(req, asset)
}
