'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { bazaarGet, type Me } from './api'

export function BazaarAccount() {
  const [me, setMe] = useState<Me | null>(null)
  const [orders, setOrders] = useState<Array<{ id: string; title: string; status: string; amount_xmr: string }>>([])
  const [error, setError] = useState('')

  useEffect(() => {
    void bazaarGet<Me>('me').then(data => {
      setMe(data)
      if (!data.user) setError('Sign in to see orders.')
    })
    void bazaarGet<{ orders: Array<{ id: string; title: string; status: string; amount_xmr: string }> }>('orders')
      .then(data => setOrders(data.orders))
      .catch(() => undefined)
  }, [])

  return (
    <div>
      <h2 className="text-xl font-semibold">Account</h2>
      {me?.user ? (
        <p className="mt-2 text-sm">
          {me.user.username} · {me.user.completedTrades} completed trades
          {me.user.bonded ? ' · Bonded' : ''}
        </p>
      ) : (
        <p className="mt-2 text-sm">
          <Link className="underline" href="/bazaar/login">
            Sign in
          </Link>
        </p>
      )}
      {error ? <p className="mt-2 text-sm">{error}</p> : null}
      {me?.user && orders.length === 0 ? <p className="text-txt-med-contrast mt-4 text-sm">No orders yet. Browse listings to start a trade.</p> : null}
      <ul className="mt-4 space-y-2">
        {orders.map(order => (
          <li key={order.id}>
            <Link className="underline" href={`/bazaar/orders/${order.id}`}>
              {order.title}
            </Link>{' '}
            · {order.amount_xmr} XMR · {order.status.replaceAll('_', ' ')}
          </li>
        ))}
      </ul>
    </div>
  )
}
