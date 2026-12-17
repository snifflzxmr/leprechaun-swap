import { NextRequest } from 'next/server'
import { NO_STORE_HEADERS } from '@/lib/cdn-cache'
import { parseSignalAsset } from '@/lib/signals/asset'
import { serveNojsSignals } from '@/lib/nojs/signals-request'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

export async function GET(req: NextRequest, { params }: { params: Promise<{ asset: string }> }) {
  const { asset: raw } = await params
  const asset = parseSignalAsset(raw)
  if (!asset || asset === 'btc') {
    return new Response('Unsupported coin', { status: 404, headers: { 'content-type': 'text/plain; charset=utf-8', ...NO_STORE_HEADERS } })
  }
  return serveNojsSignals(req, asset)
}
