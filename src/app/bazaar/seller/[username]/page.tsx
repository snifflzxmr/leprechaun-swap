import type { Metadata } from 'next'
import { BazaarSeller } from '@/components/bazaar/seller'
import { sellerShareMetadata } from '@/lib/bazaar/metadata'

export const dynamic = 'force-dynamic'

export async function generateMetadata({ params }: { params: Promise<{ username: string }> }): Promise<Metadata> {
  const { username } = await params
  return sellerShareMetadata(decodeURIComponent(username))
}

export default async function SellerPage({ params }: { params: Promise<{ username: string }> }) {
  const { username } = await params
  return <BazaarSeller username={username} />
}
