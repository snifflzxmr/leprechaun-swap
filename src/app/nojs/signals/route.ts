import { NextRequest } from 'next/server'
import { parseSignalAsset } from '@/lib/signals/asset'
import { serveNojsSignals } from '@/lib/nojs/signals-request'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

export async function GET(req: NextRequest) {
  const requested = req.nextUrl.searchParams.get('asset')
  if (!requested) return serveNojsSignals(req, 'xmr')
  const asset = parseSignalAsset(requested)
  if (!asset) return new Response('Unsupported coin', { status: 404, headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' } })
  return serveNojsSignals(req, asset)
}
