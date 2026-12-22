import { BazaarListing } from '@/components/bazaar/listing'

export const dynamic = 'force-dynamic'

export default async function ListingPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  return <BazaarListing id={id} />
}
