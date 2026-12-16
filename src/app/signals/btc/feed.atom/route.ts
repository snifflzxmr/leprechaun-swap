import { signalFeedResponse } from '@/lib/signals/feed-route'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

export function GET() {
  return signalFeedResponse('btc', 'atom')
}
