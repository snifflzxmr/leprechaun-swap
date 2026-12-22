import { BazaarSeller } from '@/components/bazaar/seller'

export const dynamic = 'force-dynamic'

export default async function SellerPage({ params }: { params: Promise<{ username: string }> }) {
  const { username } = await params
  return <BazaarSeller username={username} />
}
