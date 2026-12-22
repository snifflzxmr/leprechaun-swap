'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { bazaarPost } from './api'

export function BazaarLogin() {
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [pgp, setPgp] = useState('')
  const [fingerprint, setFingerprint] = useState('')
  const [mode, setMode] = useState<'login' | 'signup'>('login')
  const [error, setError] = useState('')
  const router = useRouter()

  async function submit() {
    try {
      if (mode === 'signup') {
        await bazaarPost('auth/signup', { username, password, pgpPublicKey: pgp, pgpFingerprint: fingerprint })
      } else {
        await bazaarPost('auth/login', { username, password })
      }
      router.push('/bazaar/account')
      router.refresh()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign in failed')
    }
  }

  return (
    <div className="max-w-md rounded-2xl border border-[var(--hairline)] p-5">
      <h2 className="text-xl font-semibold">{mode === 'login' ? 'Sign in' : 'Create a pseudonymous account'}</h2>
      <p className="text-txt-med-contrast mt-2 text-sm">Username and password only. No email, no KYC.</p>
      <form
        className="mt-4 grid gap-2"
        onSubmit={event => {
          event.preventDefault()
          void submit()
        }}
      >
        <label className="grid gap-1 text-sm">
          Username
          <input className="rounded-xl border border-[var(--hairline)] bg-transparent px-3 py-2 text-sm" autoComplete="username" value={username} onChange={event => setUsername(event.target.value)} />
        </label>
        <label className="grid gap-1 text-sm">
          Password
          <input className="rounded-xl border border-[var(--hairline)] bg-transparent px-3 py-2 text-sm" type="password" autoComplete={mode === 'login' ? 'current-password' : 'new-password'} value={password} onChange={event => setPassword(event.target.value)} />
        </label>
        {mode === 'signup' ? (
          <>
            <input className="rounded-xl border border-[var(--hairline)] bg-transparent px-3 py-2 text-sm" placeholder="PGP fingerprint (optional)" value={fingerprint} onChange={event => setFingerprint(event.target.value)} />
            <textarea className="rounded-xl border border-[var(--hairline)] bg-transparent px-3 py-2 text-sm" placeholder="PGP public key (optional)" value={pgp} onChange={event => setPgp(event.target.value)} />
          </>
        ) : null}
        <button className="rounded-xl bg-[var(--lp-emerald)] px-3 py-2 text-sm text-white">{mode === 'login' ? 'Sign in' : 'Create account'}</button>
        <button type="button" className="text-sm underline" onClick={() => setMode(mode === 'login' ? 'signup' : 'login')}>
          {mode === 'login' ? 'Need an account?' : 'Already have an account?'}
        </button>
        {error ? <p className="text-sm">{error}</p> : null}
      </form>
    </div>
  )
}
