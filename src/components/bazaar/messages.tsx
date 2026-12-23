'use client'

import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { useEffect, useMemo, useState } from 'react'
import { bazaarGet, bazaarPost, type Me } from './api'

type Thread = {
  username: string
  lastAt: string
  lastListingId: string | null
  unread: number
  pgpFingerprint: string | null
}

type ThreadMessage = {
  id: string
  sender: string
  recipient: string
  ciphertext: string
  createdAt: string
  listingId: string | null
  mine: boolean
}

type ThreadView = {
  peer: { username: string; pgpPublicKey: string | null; pgpFingerprint: string | null }
  messages: ThreadMessage[]
}

async function encryptInBrowser(plaintext: string, recipientKey: string, senderKey: string | null): Promise<string> {
  const openpgp = await import('openpgp')
  const keys = [await openpgp.readKey({ armoredKey: recipientKey })]
  if (senderKey) keys.push(await openpgp.readKey({ armoredKey: senderKey }))
  const encrypted = await openpgp.encrypt({
    message: await openpgp.createMessage({ text: plaintext }),
    encryptionKeys: keys,
    format: 'armored'
  })
  return String(encrypted)
}

export function BazaarMessages() {
  const params = useSearchParams()
  const initialTo = (params.get('to') ?? '').trim().toLowerCase()
  const listingId = (params.get('listing') ?? '').trim()
  const [me, setMe] = useState<Me | null>(null)
  const [threads, setThreads] = useState<Thread[]>([])
  const [to, setTo] = useState(initialTo)
  const [thread, setThread] = useState<ThreadView | null>(null)
  const [mode, setMode] = useState<'browser' | 'paste'>('browser')
  const [plaintext, setPlaintext] = useState('')
  const [ciphertext, setCiphertext] = useState('')
  const [error, setError] = useState('')
  const [copied, setCopied] = useState('')

  const peerReady = Boolean(thread?.peer.pgpPublicKey)

  async function loadThreads() {
    const data = await bazaarGet<{ threads: Thread[] }>('dm')
    setThreads(data.threads)
  }

  async function openThread(username: string) {
    const name = username.trim().toLowerCase()
    if (!name) return
    setTo(name)
    setError('')
    try {
      const data = await bazaarGet<ThreadView>(`dm/${encodeURIComponent(name)}`)
      setThread(data)
      await loadThreads()
    } catch (err) {
      setThread(null)
      setError(err instanceof Error ? err.message : 'Could not load conversation')
    }
  }

  useEffect(() => {
    void bazaarGet<Me>('me').then(data => {
      setMe(data)
      if (!data.user) setError('Sign in to read encrypted messages.')
      else {
        void loadThreads().catch(err => setError(err instanceof Error ? err.message : 'Could not load messages'))
        if (initialTo) void openThread(initialTo)
      }
    })
    // The first load uses the query string once.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const composeHint = useMemo(() => {
    if (!thread) return ''
    if (!thread.peer.pgpPublicKey) return `${thread.peer.username} needs to register a PGP key before receiving encrypted messages.`
    return 'The server stores only PGP ciphertext. Private keys never leave your device.'
  }, [thread])

  async function send() {
    if (!thread) return
    setError('')
    try {
      let block = ciphertext.trim()
      if (mode === 'browser') {
        if (!thread.peer.pgpPublicKey) throw new Error(`${thread.peer.username} needs to register a PGP key before receiving encrypted messages.`)
        if (!plaintext.trim()) throw new Error('Write a message first.')
        block = await encryptInBrowser(plaintext, thread.peer.pgpPublicKey, me?.user?.pgpPublicKey ?? null)
      }
      await bazaarPost('dm', { to: thread.peer.username, ciphertext: block, listingId: listingId || undefined })
      setPlaintext('')
      setCiphertext('')
      await openThread(thread.peer.username)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not send message')
    }
  }

  async function copyBlock(id: string, value: string) {
    await navigator.clipboard.writeText(value)
    setCopied(id)
  }

  if (!me) return <p>Loading messages…</p>
  if (!me.user) {
    return (
      <p className="text-sm">
        <Link className="underline" href="/bazaar/login">
          Sign in
        </Link>{' '}
        to send encrypted messages.
      </p>
    )
  }

  return (
    <div className="grid min-w-0 gap-6 md:grid-cols-[0.8fr_1.2fr]">
      <aside className="min-w-0">
        <h2 className="text-xl font-semibold">Messages</h2>
        <p className="text-txt-med-contrast mt-2 text-sm">End-to-end encrypted with PGP. The bazaar never sees plaintext.</p>
        <form
          className="mt-4 flex min-w-0 flex-wrap gap-2"
          onSubmit={event => {
            event.preventDefault()
            void openThread(to)
          }}
        >
          <input className="min-w-0 flex-1 rounded-xl border border-[var(--hairline)] bg-transparent px-3 py-2 text-sm" placeholder="Username" value={to} onChange={event => setTo(event.target.value)} />
          <button className="rounded-xl border border-[var(--hairline)] px-3 py-2 text-sm">Open</button>
        </form>
        <ul className="mt-4 space-y-2 text-sm">
          {threads.length === 0 ? <li className="text-txt-med-contrast">No conversations yet.</li> : null}
          {threads.map(item => (
            <li key={item.username}>
              <button className="underline" onClick={() => void openThread(item.username)}>
                {item.username}
              </button>
              {item.unread ? ` · ${item.unread} new` : ''}
            </li>
          ))}
        </ul>
      </aside>
      <section className="min-w-0 rounded-2xl border border-[var(--hairline)] p-4">
        {thread ? (
          <>
            <h3 className="font-semibold">{thread.peer.username}</h3>
            {thread.peer.pgpFingerprint ? <p className="text-txt-med-contrast mt-1 break-all text-xs">PGP {thread.peer.pgpFingerprint}</p> : null}
            {listingId ? (
              <p className="mt-2 text-sm">
                About listing{' '}
                <Link className="underline" href={`/bazaar/listing/${listingId}`}>
                  {listingId}
                </Link>
              </p>
            ) : null}
            <ul className="mt-4 space-y-3">
              {thread.messages.length === 0 ? <li className="text-txt-med-contrast text-sm">No messages yet.</li> : null}
              {thread.messages.map(message => (
                <li key={message.id} className="rounded-xl border border-[var(--hairline)] p-3">
                  <p className="text-sm">
                    {message.sender} · {new Date(message.createdAt).toUTCString()}
                  </p>
                  <pre className="mt-2 max-w-full overflow-auto break-all text-xs whitespace-pre-wrap">{message.ciphertext}</pre>
                  <button className="mt-2 text-sm underline" onClick={() => void copyBlock(message.id, message.ciphertext)}>
                    Copy PGP block
                  </button>
                  {copied === message.id ? <span className="ml-2 text-xs">Copied. Decrypt with gpg -d.</span> : null}
                </li>
              ))}
            </ul>
            <p className="text-txt-med-contrast mt-4 text-sm">{composeHint}</p>
            {peerReady ? (
              <div className="mt-3 grid gap-2">
                <div className="flex flex-wrap gap-2 text-sm">
                  <button type="button" className={`rounded-full border px-3 py-1 ${mode === 'browser' ? 'border-[var(--lp-emerald)]' : 'border-[var(--hairline)]'}`} onClick={() => setMode('browser')}>
                    Encrypt in browser
                  </button>
                  <button type="button" className={`rounded-full border px-3 py-1 ${mode === 'paste' ? 'border-[var(--lp-emerald)]' : 'border-[var(--hairline)]'}`} onClick={() => setMode('paste')}>
                    Paste PGP ciphertext
                  </button>
                </div>
                {mode === 'browser' ? (
                  <textarea className="min-h-28 w-full rounded-xl border border-[var(--hairline)] bg-transparent px-3 py-2 text-sm" placeholder="Write a message. It is encrypted in this browser before it is sent." value={plaintext} onChange={event => setPlaintext(event.target.value)} />
                ) : (
                  <textarea className="min-h-36 w-full rounded-xl border border-[var(--hairline)] bg-transparent px-3 py-2 font-mono text-xs" placeholder="-----BEGIN PGP MESSAGE-----" value={ciphertext} onChange={event => setCiphertext(event.target.value)} />
                )}
                <p className="text-txt-med-contrast text-xs">Private keys never leave your device. Decrypt received blocks with gpg -d.</p>
                <button className="rounded-xl bg-[var(--lp-emerald)] px-3 py-2 text-sm text-white" onClick={() => void send()}>
                  Send encrypted message
                </button>
              </div>
            ) : null}
          </>
        ) : (
          <p className="text-sm">Choose a conversation or enter a username.</p>
        )}
        {error ? <p className="mt-3 text-sm">{error}</p> : null}
      </section>
    </div>
  )
}
