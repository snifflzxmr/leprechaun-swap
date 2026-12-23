import type { Metadata } from 'next'
import { BazaarListing } from '@/components/bazaar/listing'
import { listingShareMetadata } from '@/lib/bazaar/metadata'

export const dynamic = 'force-dynamic'

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params
  return listingShareMetadata(id)
}

export default async function ListingPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  return <BazaarListing id={id} />
}
