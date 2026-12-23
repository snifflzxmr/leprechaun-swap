import { Suspense } from 'react'
import { BazaarMessages } from '@/components/bazaar/messages'

export const dynamic = 'force-dynamic'

export default function MessagesPage() {
  return (
    <Suspense fallback={<p>Loading messages…</p>}>
      <BazaarMessages />
    </Suspense>
  )
}
