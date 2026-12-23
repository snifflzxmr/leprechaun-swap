import { BazaarChat } from '@/components/bazaar/chat'
import { bazaarChatMetadata } from '@/lib/bazaar/metadata'

export const dynamic = 'force-dynamic'

export const metadata = bazaarChatMetadata()

export default function ChatPage() {
  return <BazaarChat />
}
