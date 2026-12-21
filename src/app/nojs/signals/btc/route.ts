import { NextRequest } from 'next/server'
import { serveNojsSignals } from '@/lib/nojs/signals-request'

export const runtime = 'nodejs'

export async function GET(req: NextRequest) {
  return serveNojsSignals(req, 'btc')
}
