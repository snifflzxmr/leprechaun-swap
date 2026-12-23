export async function bazaarGet<T>(path: string): Promise<T> {
  const response = await fetch(`/api/bazaar/${path}`, { credentials: 'same-origin', cache: 'no-store' })
  const data = (await response.json()) as T & { error?: string }
  if (!response.ok) throw new Error(data.error || 'Request failed')
  return data
}

export async function bazaarPost<T>(path: string, body: unknown = {}): Promise<T> {
  const response = await fetch(`/api/bazaar/${path}`, {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body)
  })
  const data = (await response.json()) as T & { error?: string }
  if (!response.ok) throw new Error(data.error || 'Request failed')
  return data
}

export async function bazaarDelete<T>(path: string): Promise<T> {
  const response = await fetch(`/api/bazaar/${path}`, {
    method: 'DELETE',
    credentials: 'same-origin'
  })
  const data = (await response.json()) as T & { error?: string }
  if (!response.ok) throw new Error(data.error || 'Request failed')
  return data
}

export async function bazaarPatch<T>(path: string, body: unknown = {}): Promise<T> {
  const response = await fetch(`/api/bazaar/${path}`, {
    method: 'PATCH',
    credentials: 'same-origin',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body)
  })
  const data = (await response.json()) as T & { error?: string }
  if (!response.ok) throw new Error(data.error || 'Request failed')
  return data
}

export type Me = {
  user: null | {
    id: string
    username: string
    bonded: boolean
    completedTrades: number
    xmrAddress: string | null
    pgpFingerprint: string | null
    pgpPublicKey: string | null
    bio: string
    avatarUrl: string | null
    passwordEnabled: boolean
    isAdmin: boolean
    isBanned?: boolean
    isMuted?: boolean
  }
}

export type BazaarCategory = {
  slug: string
  name: string
  isDefault: boolean
  listingCount: number
}

export type ListingCard = {
  id: string
  title: string
  summary: string
  category: string
  priceXmr: string
  seller: string
  sellerIsAdmin: boolean
  sellerAvatarUrl: string | null
  bonded: boolean
  escrowEnabled: boolean
  pgpVerified: boolean
  completedTrades: number
  rating: string | null
  reviewCount: number
  sellerAvgRating?: string | null
  sellerReviewCount?: number
  deliveryType: string
  image: string | null
  photoCount: number
  stock: number
  hiddenByAdmin?: boolean
  saved?: boolean
}

export type BazaarNotice = {
  id: string
  type: string
  title: string
  body: string
  href: string
  isRead: boolean
  createdAt: string
}

export type BazaarOffer = {
  id: string
  listingId: string
  listingTitle: string
  buyer: string
  seller: string
  quantity: number
  offeredXmr: string
  note: string
  status: string
  createdAt: string
  updatedAt: string
  direction: 'incoming' | 'outgoing'
}
