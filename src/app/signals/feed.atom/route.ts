import { NextRequest } from 'next/server'
import { signalFeedResponse } from '@/lib/signals/feed-route'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

export function GET(req: NextRequest) {
  return signalFeedResponse(req.nextUrl.searchParams.get('asset'), 'atom')
}
