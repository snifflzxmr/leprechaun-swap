'use client'

import Link from 'next/link'
import { useEffect, useRef, useState } from 'react'
import { bazaarGet, bazaarPost, type BazaarNotice } from './api'

export function BazaarNotificationBell() {
  const [open, setOpen] = useState(false)
  const [unread, setUnread] = useState(0)
  const [items, setItems] = useState<BazaarNotice[]>([])
  const box = useRef<HTMLDivElement>(null)

  async function load() {
    try {
      const data = await bazaarGet<{ unread: number; notifications: BazaarNotice[] }>('notifications')
      setUnread(data.unread)
      setItems(data.notifications)
    } catch {
      setUnread(0)
      setItems([])
    }
  }

  useEffect(() => {
    void load()
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') void load()
    }, 20_000)
    return () => window.clearInterval(timer)
  }, [])

  useEffect(() => {
    function onDoc(event: MouseEvent) {
      if (!box.current?.contains(event.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', onDoc)
    return () => document.removeEventListener('mousedown', onDoc)
  }, [])

  return (
    <div className="relative w-full sm:w-auto" ref={box}>
      <button
        type="button"
        className="rounded-full border border-[var(--hairline)] px-3 py-1"
        aria-expanded={open}
        aria-label={unread > 0 ? `Alerts, ${unread} unread` : 'Alerts'}
        onClick={() => {
          setOpen(value => !value)
          void load()
        }}
      >
        Alerts
        {unread > 0 ? (
          <span className="ml-1 rounded-full bg-[var(--lp-emerald)] px-1.5 py-0.5 text-[10px] text-white">{unread}</span>
        ) : null}
      </button>
      {open ? (
        <div className="relative z-30 mt-2 w-full rounded-2xl border border-[var(--hairline)] bg-[var(--body)] p-3 shadow-lg sm:absolute sm:right-0 sm:w-[min(22rem,calc(100vw-2rem))]">
          <div className="flex items-center justify-between gap-2">
            <p className="text-sm font-semibold">Notifications</p>
            <button
              type="button"
              className="text-xs underline"
              onClick={() =>
                void bazaarPost('notifications/read', { all: true }).then(() => load())
              }
            >
              Mark all read
            </button>
          </div>
          {items.length === 0 ? <p className="text-txt-med-contrast mt-3 text-sm">No notifications yet.</p> : null}
          <ul className="mt-2 max-h-80 space-y-2 overflow-auto">
            {items.map(item => (
              <li key={item.id}>
                <Link
                  href={item.href}
                  className={`block rounded-xl border px-3 py-2 text-sm ${item.isRead ? 'border-[var(--hairline)]' : 'border-[var(--lp-gold)] bg-[var(--lp-emerald)]/10'}`}
                  onClick={() => {
                    void bazaarPost('notifications/read', { id: item.id }).then(() => load())
                    setOpen(false)
                  }}
                >
                  <span className="font-medium">{item.title}</span>
                  <span className="text-txt-med-contrast mt-1 block text-xs">{item.body}</span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  )
}
