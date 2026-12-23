'use client'

import { useEffect, useState } from 'react'
import { bazaarGet, bazaarPost, type Me } from './api'
import { encryptInBrowser, looksLikePgpCiphertext } from './pgp-browser'
import { ListingThumb } from './listing-thumb'
import { UsdEstimate } from './usd-estimate'

type Order = {
  id: string
  status: string
  paymentMode: string
  amountXmr: string
  payAddress: string
  uri: string
  qr: string
  awaitingMultisig?: boolean
  multisigAddress?: string | null
  listingId?: string
  listingTitle: string
  listingImage?: string | null
  deliveryType: string
  quantity?: number
  buyer: string
  seller: string
  buyerPgpPublicKey?: string | null
  sellerPgpPublicKey?: string | null
  counterpartyPgpPublicKey?: string | null
  role: string
  digital: string | null
  shippingNote?: string | null
  messages: Array<{ id: string; body: string; username: string; pgp_armored: number }>
  escrow: null | {
    stage: string
    buyer_payload: string
    seller_payload: string
    mediator_payload: string
    buyer_signoff: number
    seller_signoff: number
    mediator_signoff: number
    decision: string | null
    multisig_address: string | null
  }
  review: null | { rating: number; body: string }
}

const STEPS = [
  ['pending_payment', 'Invoice Created'],
  ['payment_verified', 'Paid on-chain'],
  ['fulfilled', 'Fulfilled'],
  ['completed', 'Completed']
] as const

function stepIndex(status: string) {
  if (status === 'fulfilled' || status === 'completed') return status === 'completed' ? 3 : 2
  if (status === 'payment_verified') return 1
  if (status === 'pending_payment') return 0
  if (status === 'disputed') return 1
  return -1
}

function stepComplete(status: string, index: number) {
  if (status === 'completed') return index <= 3
  if (status === 'fulfilled') return index <= 2
  if (status === 'payment_verified' || status === 'disputed') return index <= 1
  if (status === 'pending_payment') return index < 0
  return false
}

function safeQr(svg: string) {
  return svg.startsWith('<svg ') && svg.endsWith('</svg>') && !svg.includes('<script') && !svg.includes('javascript:')
}

function disputable(status: string) {
  return status === 'payment_verified' || status === 'fulfilled'
}

export function BazaarOrder({ id }: { id: string }) {
  const [order, setOrder] = useState<Order | null>(null)
  const [me, setMe] = useState<Me | null>(null)
  const [txid, setTxid] = useState('')
  const [proof, setProof] = useState('')
  const [message, setMessage] = useState('')
  const [chatMode, setChatMode] = useState<'plain' | 'encrypt' | 'paste'>('plain')
  const [payload, setPayload] = useState('')
  const [multisigAddress, setMultisigAddress] = useState('')
  const [shippingNote, setShippingNote] = useState('')
  const [rating, setRating] = useState(5)
  const [review, setReview] = useState('')
  const [error, setError] = useState('')
  const [note, setNote] = useState('')
  const [copied, setCopied] = useState('')

  async function reload() {
    const data = await bazaarGet<{ order: Order }>(`orders/${id}`)
    setOrder(data.order)
    setMultisigAddress(data.order.escrow?.multisig_address ?? '')
  }

  async function copy(label: string, value: string) {
    await navigator.clipboard.writeText(value)
    setCopied(label)
  }

  useEffect(() => {
    void bazaarGet<Me>('me').then(setMe).catch(() => setMe({ user: null }))
    void bazaarGet<{ order: Order }>(`orders/${id}`)
      .then(data => {
        setOrder(data.order)
        setMultisigAddress(data.order.escrow?.multisig_address ?? '')
        if (data.order.counterpartyPgpPublicKey) setChatMode('encrypt')
      })
      .catch(err => setError(err instanceof Error ? err.message : 'Could not load order'))
  }, [id])

  if (!order) return <p>{error || 'Loading order…'}</p>

  const current = stepIndex(order.status)
  const signedOff = Boolean(order.escrow?.buyer_signoff || order.escrow?.seller_signoff || order.escrow?.mediator_signoff)
  const multisigLocked = order.status !== 'pending_payment' || (signedOff && Boolean(order.escrow?.multisig_address))
  const canCancel = (order.role === 'buyer' || order.role === 'seller') && order.status === 'pending_payment'

  async function sendChat() {
    if (!order) return
    setError('')
    try {
      let body = message.trim()
      let pgp = false
      if (chatMode === 'encrypt') {
        if (!order.counterpartyPgpPublicKey) throw new Error('The other party needs a PGP key before encrypted chat.')
        if (!body) throw new Error('Write a message first.')
        body = await encryptInBrowser(body, order.counterpartyPgpPublicKey, me?.user?.pgpPublicKey ?? null)
        pgp = true
      } else if (chatMode === 'paste' || looksLikePgpCiphertext(body)) {
        if (!looksLikePgpCiphertext(body)) throw new Error('Paste an armored PGP message.')
        pgp = true
      }
      await bazaarPost('messages', { orderId: order.id, body, pgp })
      setMessage('')
      await reload()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not send message')
    }
  }

  return (
    <div className="grid gap-6 md:grid-cols-2">
      <section>
        <div className="mb-3 max-w-sm">
          <ListingThumb image={order.listingImage} title={order.listingTitle} />
        </div>
        <h2 className="text-xl font-semibold">{order.listingTitle}</h2>
        <p className="text-txt-med-contrast mt-1 text-sm">
          {order.buyer} → {order.seller} · {order.paymentMode} · qty {order.quantity ?? 1}
        </p>
        <ol className="mt-4 grid gap-2 sm:grid-cols-4">
          {STEPS.map(([status, label], index) => (
            <li
              key={status}
              className={`rounded-xl border px-3 py-2 text-xs ${
                stepComplete(order.status, index) || current === index ? 'border-[var(--lp-gold)] bg-[var(--lp-emerald)]/10' : 'border-[var(--hairline)]'
              }`}
            >
              <span className="block font-semibold">{index + 1}</span>
              {label}
              {stepComplete(order.status, index) ? <span className="text-txt-med-contrast mt-1 block">Done</span> : null}
            </li>
          ))}
        </ol>
        {order.status === 'disputed' ? <p className="mt-2 text-sm">This order is disputed.</p> : null}
        {order.status === 'cancelled' ? <p className="mt-2 text-sm">This order was cancelled before payment.</p> : null}
        {order.status === 'expired' ? <p className="mt-2 text-sm">This unpaid order expired.</p> : null}
        {order.status === 'pending_payment' ? (
          <div className="mt-4 rounded-2xl border border-[var(--hairline)] p-4">
            <p className="text-sm font-semibold">{order.amountXmr} XMR</p>
            <UsdEstimate amount={order.amountXmr} suffix=" reference estimate" className="text-txt-med-contrast text-xs" />
            {order.awaitingMultisig ? (
              <p className="mt-3 text-sm">
                Finish Preparation and save the shared 2-of-3 multisig address before depositing. Do not send XMR to the seller&apos;s direct address
                for this escrow order.
              </p>
            ) : (
              <>
                {safeQr(order.qr) ? (
                  // SVG is generated on this origin and already stripped of scripts.
                  // eslint-disable-next-line @next/next/no-img-element
                  <img alt="Monero payment QR" className="mt-3 max-w-[240px] rounded-xl bg-white p-2" src={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(order.qr)}`} />
                ) : null}
                <p className="mt-3 break-all text-xs">{order.payAddress}</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  <button className="text-sm underline" onClick={() => void copy('address', String(order.payAddress))}>
                    Copy address
                  </button>
                  <button className="text-sm underline" onClick={() => void copy('amount', order.amountXmr)}>
                    Copy amount
                  </button>
                  <button className="text-sm underline" onClick={() => void copy('URI', order.uri)}>
                    Copy monero: URI
                  </button>
                </div>
                {copied ? <p className="mt-1 text-xs">Copied {copied}.</p> : null}
                <p className="mt-2 break-all text-xs">{order.uri}</p>
                <div className="mt-4 grid gap-2">
                  <input className="rounded-xl border border-[var(--hairline)] bg-transparent px-3 py-2 text-sm" placeholder="txid" value={txid} onChange={event => setTxid(event.target.value)} />
                  <textarea className="rounded-xl border border-[var(--hairline)] bg-transparent px-3 py-2 text-sm" placeholder="tx key or tx proof" value={proof} onChange={event => setProof(event.target.value)} />
                  <button
                    className="rounded-xl bg-[var(--lp-emerald)] px-3 py-2 text-sm text-white"
                    onClick={() => {
                      void fetch('/api/xmrpay/verify', {
                        method: 'POST',
                        credentials: 'same-origin',
                        headers: { 'content-type': 'application/json' },
                        body: JSON.stringify({ order_id: order.id, txid, proof })
                      })
                        .then(async response => {
                          const data = (await response.json()) as { paid?: boolean; reason?: string; error?: string }
                          if (!response.ok || !data.paid) throw new Error(data.reason || data.error || 'Not paid')
                          setError('')
                          setNote(data.reason || 'Payment verified')
                          await reload()
                        })
                        .catch(err => setError(err instanceof Error ? err.message : 'Verify failed'))
                    }}
                  >
                    Verify payment
                  </button>
                  <p className="text-txt-med-contrast text-xs">A real txid and proof are checked on the Leprechaun Monero Node.</p>
                </div>
              </>
            )}
          </div>
        ) : null}
        {order.digital ? (
          <pre className="mt-4 overflow-auto rounded-2xl border border-[var(--hairline)] p-3 text-xs whitespace-pre-wrap">{order.digital}</pre>
        ) : null}
        {order.shippingNote ? (
          <div className="mt-4 rounded-2xl border border-[var(--hairline)] p-3 text-sm">
            <p className="font-semibold">Shipping / tracking note</p>
            <pre className="mt-2 whitespace-pre-wrap text-xs">{order.shippingNote}</pre>
          </div>
        ) : null}
        <div className="mt-4 flex flex-wrap gap-2">
          {order.role === 'seller' && order.status === 'payment_verified' ? (
            <div className="grid w-full gap-2">
              <textarea
                className="rounded-xl border border-[var(--hairline)] bg-transparent px-3 py-2 text-sm"
                placeholder="Optional shipping or tracking note. PGP ciphertext is fine. Never paste a seed phrase."
                value={shippingNote}
                onChange={event => setShippingNote(event.target.value)}
              />
              <button
                className="rounded-xl border border-[var(--hairline)] px-3 py-2 text-sm"
                onClick={() =>
                  void bazaarPost('orders/fulfill', { orderId: order.id, shippingNote })
                    .then(reload)
                    .catch(err => setError(err instanceof Error ? err.message : 'Could not mark fulfilled'))
                }
              >
                Mark Shipped / Fulfilled
              </button>
            </div>
          ) : null}
          {order.role === 'buyer' && order.status === 'fulfilled' ? (
            <button className="rounded-xl border border-[var(--hairline)] px-3 py-2 text-sm" onClick={() => void bazaarPost('orders/complete', { orderId: order.id }).then(reload)}>
              Mark completed
            </button>
          ) : null}
          {canCancel ? (
            <button
              className="rounded-xl border border-[var(--hairline)] px-3 py-2 text-sm"
              onClick={() => {
                if (!window.confirm('Cancel this unpaid order?')) return
                void bazaarPost('orders/cancel', { orderId: order.id })
                  .then(reload)
                  .catch(err => setError(err instanceof Error ? err.message : 'Could not cancel'))
              }}
            >
              Cancel order
            </button>
          ) : null}
          {disputable(order.status) && (order.role === 'buyer' || order.role === 'seller') ? (
            <button className="rounded-xl border border-[var(--hairline)] px-3 py-2 text-sm" onClick={() => void bazaarPost('orders/dispute', { orderId: order.id }).then(reload)}>
              Dispute
            </button>
          ) : null}
        </div>
        {(order.status === 'payment_verified' || order.status === 'fulfilled' || order.status === 'completed') &&
        order.role === 'buyer' &&
        !order.review ? (
          <div className="mt-4 grid gap-2">
            <p className="text-sm font-semibold">Leave a Review</p>
            <div className="flex gap-1">
              {[1, 2, 3, 4, 5].map(star => (
                <button
                  key={star}
                  type="button"
                  className={`text-xl ${star <= rating ? 'text-[var(--lp-gold)]' : 'text-txt-med-contrast'}`}
                  onClick={() => setRating(star)}
                  aria-label={`${star} stars`}
                >
                  ★
                </button>
              ))}
            </div>
            <textarea
              className="rounded-xl border border-[var(--hairline)] bg-transparent px-3 py-2 text-sm"
              maxLength={500}
              value={review}
              onChange={event => setReview(event.target.value)}
              placeholder="How did the trade go?"
            />
            <button
              className="rounded-xl border border-[var(--hairline)] px-3 py-2 text-sm"
              onClick={() =>
                void bazaarPost(`orders/${order.id}/review`, { rating, comment: review })
                  .then(reload)
                  .catch(err => setError(err instanceof Error ? err.message : 'Could not submit review'))
              }
            >
              Submit review
            </button>
          </div>
        ) : null}
        {order.review ? (
          <p className="mt-4 text-sm">
            Your review: {order.review.rating}/5 · {order.review.body}
          </p>
        ) : null}
      </section>
      <section>
        <h3 className="font-semibold">Messages</h3>
        <ul className="mt-2 space-y-2 text-sm">
          {order.messages.map(item => (
            <li key={item.id} className="rounded-xl border border-[var(--hairline)] p-2">
              <strong>{item.username}</strong>
              {item.pgp_armored ? ' · PGP' : ''}
              <pre className="whitespace-pre-wrap">{item.body}</pre>
            </li>
          ))}
        </ul>
        <div className="mt-2 flex flex-wrap gap-2 text-sm">
          <button type="button" className={`rounded-full border px-3 py-1 ${chatMode === 'plain' ? 'border-[var(--lp-emerald)]' : 'border-[var(--hairline)]'}`} onClick={() => setChatMode('plain')}>
            Plain message
          </button>
          {order.counterpartyPgpPublicKey ? (
            <button type="button" className={`rounded-full border px-3 py-1 ${chatMode === 'encrypt' ? 'border-[var(--lp-emerald)]' : 'border-[var(--hairline)]'}`} onClick={() => setChatMode('encrypt')}>
              Encrypt in browser
            </button>
          ) : null}
          <button type="button" className={`rounded-full border px-3 py-1 ${chatMode === 'paste' ? 'border-[var(--lp-emerald)]' : 'border-[var(--hairline)]'}`} onClick={() => setChatMode('paste')}>
            Paste PGP ciphertext
          </button>
        </div>
        <textarea
          className="mt-2 w-full rounded-xl border border-[var(--hairline)] bg-transparent px-3 py-2 text-sm"
          value={message}
          onChange={event => setMessage(event.target.value)}
          placeholder={chatMode === 'paste' ? '-----BEGIN PGP MESSAGE-----' : chatMode === 'encrypt' ? 'Encrypted in this browser to the other party PGP key.' : 'Order message'}
        />
        <p className="text-txt-med-contrast mt-1 text-xs">
          {chatMode === 'encrypt'
            ? 'The browser encrypts to the counterparty key, and to your key when you have one. Private keys never leave your device.'
            : chatMode === 'paste'
              ? 'Paste ciphertext you already encrypted. Fake PGP headers around plaintext are rejected.'
              : 'Plain order messages stay readable to order participants. Use PGP when the note is sensitive.'}
        </p>
        <button className="mt-2 rounded-xl border border-[var(--hairline)] px-3 py-2 text-sm" onClick={() => void sendChat()}>
          Send
        </button>
        {order.escrow ? (
          <div className="mt-6 rounded-2xl border border-[var(--hairline)] p-4">
            <h3 className="font-semibold">2-of-3 escrow · {order.escrow.stage}</h3>
            <p className="text-txt-med-contrast mt-1 text-xs">Exchange multisig sync payloads only. Never paste a seed, mnemonic, or spend key.</p>
            <ul className="mt-2 text-xs">
              <li>Buyer signoff: {order.escrow.buyer_signoff ? 'signed' : 'waiting'}</li>
              <li>Seller signoff: {order.escrow.seller_signoff ? 'signed' : 'waiting'}</li>
              <li>Mediator signoff: {order.escrow.mediator_signoff ? 'signed' : 'waiting'}</li>
            </ul>
            <ol className="mt-2 text-xs">
              <li>Preparation</li>
              <li>Deposit</li>
              <li>Decision</li>
              <li>Payout</li>
            </ol>
            <label className="mt-3 grid gap-1 text-xs">
              Shared 2-of-3 multisig deposit address
              <input
                className="rounded-xl border border-[var(--hairline)] bg-transparent px-3 py-2 text-xs"
                value={multisigAddress}
                onChange={event => setMultisigAddress(event.target.value)}
                placeholder="Mainnet multisig address"
                disabled={multisigLocked}
              />
            </label>
            {multisigLocked ? (
              <p className="text-txt-med-contrast mt-2 text-xs">
                The deposit address is locked after a participant signs off or payment starts. Clear your signoff while the order is still unpaid to change it.
              </p>
            ) : (
              <button
                className="mt-2 rounded-xl border px-3 py-1 text-sm"
                onClick={() =>
                  void bazaarPost('escrow', { orderId: order.id, multisigAddress })
                    .then(() => {
                      setError('')
                      setNote('Multisig deposit address saved.')
                      return reload()
                    })
                    .catch(err => setError(err instanceof Error ? err.message : 'Could not save multisig address'))
                }
              >
                Save multisig address
              </button>
            )}
            {order.escrow.multisig_address ? <p className="mt-2 break-all text-xs">{order.escrow.multisig_address}</p> : null}
            <textarea className="mt-2 w-full rounded-xl border border-[var(--hairline)] bg-transparent px-3 py-2 text-xs" value={payload} onChange={event => setPayload(event.target.value)} placeholder="Multisig sync payload" />
            <div className="mt-2 flex flex-wrap gap-2">
              <button className="rounded-xl border px-3 py-1 text-sm" onClick={() => void bazaarPost('escrow', { orderId: order.id, payload, signoff: true }).then(reload)}>
                Save payload and sign off
              </button>
              {order.status === 'pending_payment' ? (
                <button className="rounded-xl border px-3 py-1 text-sm" onClick={() => void bazaarPost('escrow', { orderId: order.id, clearSignoff: true }).then(reload)}>
                  Clear my signoff
                </button>
              ) : null}
              {order.role === 'mediator'
                ? (['preparation', 'deposit', 'decision', 'payout'] as const).map(stage => (
                    <button key={stage} className="rounded-xl border px-3 py-1 text-sm" onClick={() => void bazaarPost('escrow', { orderId: order.id, stage }).then(reload)}>
                      {stage}
                    </button>
                  ))
                : null}
              {order.role === 'mediator' ? (
                <>
                  <button className="rounded-xl border px-3 py-1 text-sm" onClick={() => void bazaarPost('escrow', { orderId: order.id, decision: 'release' }).then(reload)}>
                    Release
                  </button>
                  <button className="rounded-xl border px-3 py-1 text-sm" onClick={() => void bazaarPost('escrow', { orderId: order.id, decision: 'refund' }).then(reload)}>
                    Refund
                  </button>
                </>
              ) : null}
            </div>
            {order.escrow.decision ? <p className="mt-2 text-sm">Decision: {order.escrow.decision}</p> : null}
          </div>
        ) : null}
        {note ? <p className="mt-3 text-sm">{note}</p> : null}
        {error ? <p className="mt-3 text-sm">{error}</p> : null}
      </section>
    </div>
  )
}
