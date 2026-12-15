import { NextRequest } from 'next/server'
import { handleSignalCard } from '@/lib/signals/card-handler'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(req: NextRequest) {
  return handleSignalCard(req, 'btc')
}
