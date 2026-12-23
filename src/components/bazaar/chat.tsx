'use client'

import Link from 'next/link'
import { useEffect, useRef, useState } from 'react'
import { bazaarDelete, bazaarGet, bazaarPost, type Me } from './api'
import { AdminBadge } from './admin-badge'
import { BazaarAvatar } from './avatar'

const CHAT_BODY_MAX = 1000
const POLL_MS = 5000

type ChatMessage = {
  id: string
  username: string
  body: string
  createdAt: string
  pgpVerified: boolean
  pgpFingerprint: string | null
  avatarUrl: string | null
  isMediator: boolean
  isAdmin: boolean
  mine: boolean
}

function formatTime(value: string): string {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  return date.toLocaleString()
}

export function BazaarChat() {
  const [me, setMe] = useState<Me | null>(null)
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [draft, setDraft] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [sending, setSending] = useState(false)
  const feedRef = useRef<HTMLDivElement>(null)
  const stickToBottom = useRef(true)

  async function loadMessages(silent = false) {
    if (!silent) setLoading(true)
    try {
      const data = await bazaarGet<{ messages: ChatMessage[] }>('chat')
      setMessages(data.messages)
      setError('')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load chat')
    } finally {
      if (!silent) setLoading(false)
    }
  }

  useEffect(() => {
    void bazaarGet<Me>('me')
      .then(data => {
        setMe(data)
        if (data.user) void loadMessages()
      })
      .catch(() => setMe({ user: null }))
  }, [])

  useEffect(() => {
    if (!me?.user) return
    const tick = () => {
      if (document.visibilityState === 'visible') void loadMessages(true)
    }
    const timer = window.setInterval(tick, POLL_MS)
    const onVisible = () => {
      if (document.visibilityState === 'visible') void loadMessages(true)
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [me?.user])

  useEffect(() => {
    const feed = feedRef.current
    if (!feed || !stickToBottom.current) return
    feed.scrollTop = feed.scrollHeight
  }, [messages])

  async function send() {
    const body = draft.trim()
    if (!body || sending) return
    setSending(true)
    setError('')
    try {
      await bazaarPost<{ message: ChatMessage }>('chat', { body })
      setDraft('')
      stickToBottom.current = true
      await loadMessages()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not send message')
    } finally {
      setSending(false)
    }
  }

  async function remove(id: string) {
    setError('')
    try {
      if (me?.user?.isAdmin) await bazaarDelete(`admin/chat/${id}`)
      else await bazaarPost('chat/delete', { id })
      await loadMessages()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not delete message')
    }
  }

  if (!me) return <p>Loading chat…</p>
  if (!me.user) {
    return (
      <div className="max-w-xl rounded-2xl border border-[var(--hairline)] p-5">
        <h2 className="text-xl font-semibold">Bazaar Chat</h2>
        <p className="text-txt-med-contrast mt-2 text-sm">
          Bazaar Chat is for signed-in members only. Sign in with a password or PGP key to read and post.
        </p>
        <p className="mt-4 text-sm">
          <Link className="underline" href="/bazaar/login">
            Sign in or register
          </Link>
          {' · '}
          Password and PGP login are both available on the sign-in page.
        </p>
      </div>
    )
  }

  const remaining = CHAT_BODY_MAX - draft.length

  return (
    <div className="grid min-w-0 gap-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold">Bazaar Chat</h2>
          <p className="text-txt-med-contrast mt-1 text-sm">Members-only community chat. Messages refresh while this page is open.</p>
          <p className="mt-2 text-sm">
            Signed in as {me.user.username}
            {' · '}
            <Link className="underline" href={`/bazaar/seller/${encodeURIComponent(me.user.username)}`}>
              View Profile
            </Link>
          </p>
        </div>
        <button className="rounded-full border border-[var(--hairline)] px-3 py-1 text-sm" onClick={() => void loadMessages()} disabled={loading}>
          {loading ? 'Refreshing…' : 'Refresh'}
        </button>
      </div>
      <div
        ref={feedRef}
        className="max-h-[28rem] min-h-64 overflow-y-auto rounded-2xl border border-[var(--hairline)] p-3"
        onScroll={event => {
          const node = event.currentTarget
          stickToBottom.current = node.scrollHeight - node.scrollTop - node.clientHeight < 48
        }}
      >
        {messages.length === 0 ? <p className="text-txt-med-contrast text-sm">No messages yet. Say hello.</p> : null}
        <ul className="space-y-3">
          {messages.map(message => (
            <li key={message.id} className="rounded-xl border border-[var(--hairline)] p-3">
              <div className="flex flex-wrap items-center gap-2 text-sm">
                <BazaarAvatar username={message.username} avatarUrl={message.avatarUrl} size={28} />
                <Link className="font-medium underline" href={`/bazaar/seller/${encodeURIComponent(message.username)}`}>
                  {message.username}
                </Link>
                {message.isAdmin ? <AdminBadge size="sm" /> : null}
                {message.pgpVerified ? (
                  <span className="rounded-full border border-[var(--lp-gold)] px-2 py-0.5 text-[10px] tracking-wide text-[var(--lp-gold)] uppercase">
                    PGP{message.pgpFingerprint ? ` ${message.pgpFingerprint}` : ''}
                  </span>
                ) : null}
                {message.isMediator ? (
                  <span className="rounded-full border border-[var(--lp-emerald)] px-2 py-0.5 text-[10px] tracking-wide text-[var(--lp-emerald)] uppercase">
                    Mediator
                  </span>
                ) : null}
                <span className="text-txt-med-contrast text-xs">{formatTime(message.createdAt)}</span>
                {message.mine || me.user?.isAdmin ? (
                  <button className="text-txt-med-contrast ml-auto text-xs underline" onClick={() => void remove(message.id)}>
                    Delete
                  </button>
                ) : null}
              </div>
              <p className="mt-2 text-sm whitespace-pre-wrap break-words">{message.body}</p>
            </li>
          ))}
        </ul>
      </div>
      <form
        className="grid gap-2"
        onSubmit={event => {
          event.preventDefault()
          void send()
        }}
      >
        <label className="grid gap-1 text-sm">
          Message
          <textarea
            className="min-h-24 w-full rounded-xl border border-[var(--hairline)] bg-transparent px-3 py-2 text-sm"
            maxLength={CHAT_BODY_MAX}
            placeholder="Write a community message"
            value={draft}
            onChange={event => setDraft(event.target.value)}
            onKeyDown={event => {
              if (event.key === 'Enter' && !event.shiftKey) {
                event.preventDefault()
                void send()
              }
            }}
          />
        </label>
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <p className="text-txt-med-contrast">
            Do not post private keys, seed phrases, or shipping addresses. Use encrypted DMs for private info.
          </p>
          <p className={remaining < 40 ? 'text-[var(--lp-gold)]' : 'text-txt-med-contrast'}>{draft.length}/{CHAT_BODY_MAX}</p>
        </div>
        <button className="w-fit rounded-xl bg-[var(--lp-emerald)] px-3 py-2 text-sm text-white" disabled={sending || !draft.trim()}>
          {sending ? 'Sending…' : 'Send'}
        </button>
      </form>
      {error ? <p className="text-sm">{error}</p> : null}
    </div>
  )
}
