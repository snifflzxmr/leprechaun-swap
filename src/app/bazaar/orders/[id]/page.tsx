import { BazaarOrder } from '@/components/bazaar/order'

export const dynamic = 'force-dynamic'

export default async function OrderPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  return <BazaarOrder id={id} />
}
