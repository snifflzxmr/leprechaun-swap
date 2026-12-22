'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { bazaarGet, bazaarPost } from './api'

export function BazaarLogin() {
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [pgp, setPgp] = useState('')
  const [fingerprint, setFingerprint] = useState('')
  const [mode, setMode] = useState<'login' | 'signup'>('login')
  const [error, setError] = useState('')
  const [sandbox, setSandbox] = useState(false)
  const router = useRouter()

  useEffect(() => {
    void bazaarGet<{ sandbox: boolean }>('me')
      .then(data => setSandbox(Boolean(data.sandbox)))
      .catch(() => setSandbox(false))
  }, [])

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
    <div className="max-w-md">
      <h2 className="text-xl font-semibold">{mode === 'login' ? 'Sign in' : 'Create a pseudonymous account'}</h2>
      <p className="text-txt-med-contrast mt-2 text-sm">Username and password only. No email.</p>
      {sandbox ? (
        <>
          <div className="mt-4 flex flex-wrap gap-2">
            {(['buyer', 'seller', 'mediator'] as const).map(role => (
              <button
                key={role}
                className="rounded-xl border border-[var(--hairline)] px-3 py-2 text-sm"
                onClick={() => {
                  void bazaarPost('auth/demo', { role }).then(() => {
                    router.push('/bazaar/account')
                    router.refresh()
                  })
                }}
              >
                Demo {role}
              </button>
            ))}
          </div>
          <p className="text-txt-med-contrast mt-2 text-xs">Demo password for seeded accounts: bazaar-demo</p>
        </>
      ) : null}
      <div className="mt-4 grid gap-2">
        <input className="rounded-xl border border-[var(--hairline)] bg-transparent px-3 py-2 text-sm" placeholder="Username" value={username} onChange={event => setUsername(event.target.value)} />
        <input className="rounded-xl border border-[var(--hairline)] bg-transparent px-3 py-2 text-sm" placeholder="Password" type="password" value={password} onChange={event => setPassword(event.target.value)} />
        {mode === 'signup' ? (
          <>
            <input className="rounded-xl border border-[var(--hairline)] bg-transparent px-3 py-2 text-sm" placeholder="PGP fingerprint (optional)" value={fingerprint} onChange={event => setFingerprint(event.target.value)} />
            <textarea className="rounded-xl border border-[var(--hairline)] bg-transparent px-3 py-2 text-sm" placeholder="PGP public key (optional)" value={pgp} onChange={event => setPgp(event.target.value)} />
          </>
        ) : null}
        <button className="rounded-xl bg-[var(--lp-emerald)] px-3 py-2 text-sm text-white" onClick={() => void submit()}>
          {mode === 'login' ? 'Sign in' : 'Create account'}
        </button>
        <button className="text-sm underline" onClick={() => setMode(mode === 'login' ? 'signup' : 'login')}>
          {mode === 'login' ? 'Need an account?' : 'Already have an account?'}
        </button>
        {error ? <p className="text-sm">{error}</p> : null}
      </div>
    </div>
  )
}
