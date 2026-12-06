'use client'

import { useEffect, useRef } from 'react'
import { useTranslations } from 'next-intl'
import { useSyncTransactions } from '@/hooks/use-sync-transactions'
import { useTransactions, type Transaction } from '@/store/transaction-store'

const told = new Set<string>()

async function ping(channel: 'telegram' | 'nostr', destination: string, from: string, to: string) {
  await fetch('/api/v1/alerts', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ channel, destination, from, to })
  })
}

// Watches swaps saved on this device. A notification stays in the browser. A Telegram or Nostr ping
// is sent only when that channel is configured and the visitor saved a destination locally.
export function SwapWatch() {
  useSyncTransactions()
  const t = useTranslations('tx')
  const transactions = useTransactions()
  const seen = useRef<Map<string, string>>(new Map())
  const primed = useRef(false)

  useEffect(() => {
    if (!primed.current) {
      for (const tx of transactions) seen.current.set(tx.uid, tx.status)
      primed.current = true
      return
    }

    for (const tx of transactions) {
      const before = seen.current.get(tx.uid)
      seen.current.set(tx.uid, tx.status)
      if (!before || before === 'completed' || tx.status !== 'completed' || tx.kind === 'send' || told.has(tx.uid)) continue
      told.add(tx.uid)
      void announce(tx, t('notifyTitle'), t('notifyBody', { amount: tx.amountFrom, from: tx.assetFrom.ticker, to: tx.assetTo.ticker }))
    }
  }, [transactions, t])

  return null
}

async function announce(tx: Transaction, title: string, body: string) {
  if (typeof window === 'undefined') return
  if (localStorage.getItem('ls-notify') === '1' && typeof Notification !== 'undefined' && Notification.permission === 'granted') {
    new Notification(title, { body, icon: '/icons/pwa/icon-192.png' })
  }

  let channels: { telegram?: boolean; nostr?: boolean } = {}
  try {
    const res = await fetch('/api/v1/alerts')
    if (res.ok) channels = await res.json()
  } catch {
    return
  }

  const from = tx.assetFrom.ticker
  const to = tx.assetTo.ticker
  if (channels.telegram) {
    const destination = localStorage.getItem('ls-telegram-chat')?.trim()
    if (destination) void ping('telegram', destination, from, to)
  }
  if (channels.nostr) {
    const destination = localStorage.getItem('ls-nostr-pub')?.trim()
    if (destination) void ping('nostr', destination, from, to)
  }
}
