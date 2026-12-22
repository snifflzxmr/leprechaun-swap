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

export type Me = {
  user: null | {
    username: string
    bonded: boolean
    completedTrades: number
    xmrAddress: string | null
    pgpFingerprint: string | null
  }
  sandbox: boolean
}
