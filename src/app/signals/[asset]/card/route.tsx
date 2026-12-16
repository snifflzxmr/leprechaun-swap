import { NextRequest } from 'next/server'
import { notFound } from 'next/navigation'
import { parseSignalAsset } from '@/lib/signals/asset'
import { handleSignalCard } from '@/lib/signals/card-handler'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(req: NextRequest, { params }: { params: Promise<{ asset: string }> }) {
  const { asset: raw } = await params
  const asset = parseSignalAsset(raw)
  if (!asset || asset === 'xmr' || asset === 'btc') {
    notFound()
  }
  return handleSignalCard(req, asset)
}
