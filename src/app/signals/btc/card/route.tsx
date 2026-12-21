import { NextRequest } from 'next/server'
import { handleSignalCard } from '@/lib/signals/card-handler'

export const runtime = 'nodejs'

export async function GET(req: NextRequest) {
  return handleSignalCard(req, 'btc')
}
