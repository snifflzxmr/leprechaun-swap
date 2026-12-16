import { signalFeedResponse } from '@/lib/signals/feed-route'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

export function GET(_req: Request, context: { params: Promise<{ asset: string }> }) {
  return context.params.then(params => signalFeedResponse(params.asset, 'atom'))
}
