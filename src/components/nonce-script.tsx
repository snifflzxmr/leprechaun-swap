import { headers } from 'next/headers'

// Inline scripts must carry the per-request nonce or the CSP blocks them.
export async function NonceScript({ id, type, html }: { id?: string; type?: string; html: string }) {
  const nonce = (await headers()).get('x-nonce') ?? undefined
  return <script id={id} type={type} nonce={nonce} dangerouslySetInnerHTML={{ __html: html }} />
}
