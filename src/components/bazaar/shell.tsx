'use client'

import Image from 'next/image'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { useEffect, useState } from 'react'
import { bazaarGet, bazaarPost, type Me } from './api'
import { BazaarNotificationBell } from './notifications'

export function BazaarShell({ children }: { children: React.ReactNode }) {
  const [me, setMe] = useState<Me | null>(null)
  const [unread, setUnread] = useState(0)
  const [node, setNode] = useState<string>('Checking Leprechaun Monero Node…')
  const router = useRouter()
  const pathname = usePathname()

  useEffect(() => {
    void bazaarGet<Me>('me')
      .then(data => {
        setMe(data)
        if (!data.user) {
          setUnread(0)
          return
        }
        return bazaarGet<{ unread: number }>('dm/unread').then(count => setUnread(count.unread))
      })
      .catch(() => {
        setMe({ user: null })
        setUnread(0)
      })
  }, [pathname])

  useEffect(() => {
    void bazaarGet<{ node: { online: boolean; height: number | null; network: string | null; rpc: string } }>('node')
      .then(data => {
        setNode(
          data.node.online
            ? `${data.node.rpc} · ${data.node.network ?? 'monero'} · height ${data.node.height?.toLocaleString('en-US') ?? '—'}`
            : 'Monero node did not answer. Payment proofs cannot be checked until a node is reachable.'
        )
      })
      .catch(() => setNode('Monero node did not answer. Payment proofs cannot be checked until a node is reachable.'))
  }, [])

  return (
    <div className="mx-auto w-full max-w-[1100px] px-4 py-8 pb-32">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex min-w-0 flex-col items-start gap-3 sm:flex-row sm:items-center sm:gap-4">
          <Link href="/bazaar" className="shrink-0">
            <Image
              src="/bazaar-logo.png"
              alt="Leprechaun Bazaar"
              width={512}
              height={512}
              sizes="(min-width: 768px) 168px, 120px"
              quality={80}
              priority
              className="size-[120px] object-contain md:size-[168px]"
            />
          </Link>
          <div className="min-w-0">
            <p className="text-xs tracking-[0.18em] text-[var(--lp-gold)] uppercase">Leprechaun Swap</p>
            <h1 className="text-txt-high-contrast text-3xl font-bold">Leprechaun Bazaar</h1>
            <p className="text-txt-med-contrast mt-2 max-w-2xl text-sm">
              A non-custodial Monero marketplace. Payment goes to the seller. No KYC and no email.
            </p>
          </div>
        </div>
        <Link className="text-sm underline" href="/">
          Need XMR? Swap on Leprechaun Swap
        </Link>
      </div>
      <p className="text-txt-med-contrast mt-3 text-xs">{node}</p>
      <nav className="mt-5 flex flex-wrap gap-2 text-sm">
        <Link className="rounded-full border border-[var(--hairline)] px-3 py-1" href="/bazaar">
          Browse
        </Link>
        <Link className="rounded-full border border-[var(--hairline)] px-3 py-1" href="/bazaar/mediators">
          Mediators
        </Link>
        <Link className="rounded-full border border-[var(--hairline)] px-3 py-1" href="/bazaar/sell">
          Sell
        </Link>
        <Link className="rounded-full border border-[var(--hairline)] px-3 py-1" href="/bazaar/account">
          Account
        </Link>
        {me?.user ? (
          <Link className="rounded-full border border-[var(--hairline)] px-3 py-1" href="/bazaar/account#saved">
            Saved
          </Link>
        ) : null}
        {me?.user ? (
          <Link className="rounded-full border border-[var(--hairline)] px-3 py-1" href={`/bazaar/seller/${encodeURIComponent(me.user.username)}`}>
            Profile
          </Link>
        ) : null}
        <Link className="rounded-full border border-[var(--hairline)] px-3 py-1" href="/bazaar/messages">
          Messages
          {unread > 0 ? (
            <span className="ml-1 rounded-full bg-[var(--lp-emerald)] px-1.5 py-0.5 text-[10px] text-white" aria-label={`${unread} unread messages`}>
              {unread}
            </span>
          ) : null}
        </Link>
        <Link className="rounded-full border border-[var(--hairline)] px-3 py-1" href="/bazaar/chat">
          Chat
        </Link>
        {me?.user ? <BazaarNotificationBell /> : null}
        <Link className="rounded-full border border-[var(--hairline)] px-3 py-1" href="/bazaar/settings">
          XMRPay
        </Link>
        {me?.user ? (
          <button
            className="rounded-full border border-[var(--hairline)] px-3 py-1"
            onClick={() => {
              void bazaarPost('auth/logout').then(() => {
                router.push('/bazaar')
                router.refresh()
              })
            }}
          >
            Sign out {me.user.username}
          </button>
        ) : (
          <Link className="rounded-full border border-[var(--hairline)] px-3 py-1" href="/bazaar/login">
            Sign in
          </Link>
        )}
      </nav>
      <div className="mt-6">{children}</div>
    </div>
  )
}
