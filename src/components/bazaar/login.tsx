'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { bazaarPost } from './api'

type Challenge = {
  challengeId: string
  fingerprint: string
  encryptedChallenge: string
  cleartextChallenge: string
}

export function BazaarLogin() {
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [pgp, setPgp] = useState('')
  const [proof, setProof] = useState('')
  const [mode, setMode] = useState<'login' | 'signup'>('login')
  const [loginMethod, setLoginMethod] = useState<'password' | 'pgp'>('password')
  const [signupMethod, setSignupMethod] = useState<'password' | 'pgp'>('password')
  const [challenge, setChallenge] = useState<Challenge | null>(null)
  const [error, setError] = useState('')
  const [copied, setCopied] = useState('')
  const router = useRouter()

  async function copy(label: string, value: string) {
    await navigator.clipboard.writeText(value)
    setCopied(label)
  }

  async function submitPassword() {
    if (mode === 'signup') {
      await bazaarPost('auth/signup', { username, password })
    } else {
      await bazaarPost('auth/login', { username, password })
    }
    router.push('/bazaar/account')
    router.refresh()
  }

  async function startPgp() {
    const purpose = mode === 'signup' ? 'register' : 'login'
    const issued = await bazaarPost<Challenge>('auth/pgp/start', {
      purpose,
      username,
      password: mode === 'signup' ? password : undefined,
      pgpPublicKey: mode === 'signup' ? pgp : undefined
    })
    setChallenge(issued)
    setProof('')
  }

  async function finishPgp() {
    if (!challenge) return
    await bazaarPost('auth/pgp/finish', {
      purpose: mode === 'signup' ? 'register' : 'login',
      challengeId: challenge.challengeId,
      proof
    })
    router.push('/bazaar/account')
    router.refresh()
  }

  async function submit() {
    setError('')
    try {
      const usingPgp = mode === 'login' ? loginMethod === 'pgp' : signupMethod === 'pgp'
      if (!usingPgp) {
        await submitPassword()
        return
      }
      if (!challenge) await startPgp()
      else await finishPgp()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign in failed')
    }
  }

  const usingPgp = mode === 'login' ? loginMethod === 'pgp' : signupMethod === 'pgp'

  return (
    <div className="max-w-xl rounded-2xl border border-[var(--hairline)] p-5">
      <h2 className="text-xl font-semibold">{mode === 'login' ? 'Sign in' : 'Create a pseudonymous account'}</h2>
      <p className="text-txt-med-contrast mt-2 text-sm">No email and no KYC. Password accounts stay available. PGP accounts prove key ownership.</p>
      <div className="mt-4 flex flex-wrap gap-2 text-sm">
        {mode === 'login' ? (
          <>
            <button type="button" className={`rounded-full border px-3 py-1 ${loginMethod === 'password' ? 'border-[var(--lp-emerald)]' : 'border-[var(--hairline)]'}`} onClick={() => { setLoginMethod('password'); setChallenge(null) }}>
              Password
            </button>
            <button type="button" className={`rounded-full border px-3 py-1 ${loginMethod === 'pgp' ? 'border-[var(--lp-emerald)]' : 'border-[var(--hairline)]'}`} onClick={() => { setLoginMethod('pgp'); setChallenge(null) }}>
              PGP key
            </button>
          </>
        ) : (
          <>
            <button type="button" className={`rounded-full border px-3 py-1 ${signupMethod === 'password' ? 'border-[var(--lp-emerald)]' : 'border-[var(--hairline)]'}`} onClick={() => { setSignupMethod('password'); setChallenge(null) }}>
              Password
            </button>
            <button type="button" className={`rounded-full border px-3 py-1 ${signupMethod === 'pgp' ? 'border-[var(--lp-emerald)]' : 'border-[var(--hairline)]'}`} onClick={() => { setSignupMethod('pgp'); setChallenge(null) }}>
              PGP key
            </button>
          </>
        )}
      </div>
      <form
        className="mt-4 grid gap-2"
        onSubmit={event => {
          event.preventDefault()
          void submit()
        }}
      >
        {!challenge ? (
          <>
            <label className="grid gap-1 text-sm">
              {usingPgp && mode === 'login' ? 'Username or PGP fingerprint' : 'Username'}
              <input className="rounded-xl border border-[var(--hairline)] bg-transparent px-3 py-2 text-sm" autoComplete="username" value={username} onChange={event => setUsername(event.target.value)} />
            </label>
            {!usingPgp || mode === 'signup' ? (
              <label className="grid gap-1 text-sm">
                Password{usingPgp ? ' (optional)' : ''}
                <input className="rounded-xl border border-[var(--hairline)] bg-transparent px-3 py-2 text-sm" type="password" autoComplete={mode === 'login' ? 'current-password' : 'new-password'} value={password} onChange={event => setPassword(event.target.value)} />
              </label>
            ) : null}
            {usingPgp && mode === 'signup' ? (
              <label className="grid gap-1 text-sm">
                Armored PGP public key
                <textarea className="min-h-40 rounded-xl border border-[var(--hairline)] bg-transparent px-3 py-2 font-mono text-xs" placeholder="-----BEGIN PGP PUBLIC KEY BLOCK-----" value={pgp} onChange={event => setPgp(event.target.value)} />
              </label>
            ) : null}
          </>
        ) : (
          <div className="grid gap-3 text-sm">
            <p>Prove you hold the private key for fingerprint {challenge.fingerprint}. Private keys never leave your device.</p>
            <div>
              <p className="font-medium">Encrypted one-time code</p>
              <p className="text-txt-med-contrast mt-1 text-xs">Decrypt with <code>gpg -d</code>, then paste the code or the decrypted block.</p>
              <pre className="mt-2 max-w-full overflow-auto break-all rounded-xl border border-[var(--hairline)] p-3 text-xs whitespace-pre-wrap">{challenge.encryptedChallenge}</pre>
              <button type="button" className="mt-1 underline" onClick={() => void copy('encrypted challenge', challenge.encryptedChallenge)}>
                Copy encrypted challenge
              </button>
            </div>
            <div>
              <p className="font-medium">Or cleartext-sign this challenge</p>
              <p className="text-txt-med-contrast mt-1 text-xs">Run <code>gpg --clearsign</code> and paste the signed block.</p>
              <pre className="mt-2 max-w-full overflow-auto break-all rounded-xl border border-[var(--hairline)] p-3 text-xs whitespace-pre-wrap">{challenge.cleartextChallenge}</pre>
              <button type="button" className="mt-1 underline" onClick={() => void copy('cleartext challenge', challenge.cleartextChallenge)}>
                Copy cleartext challenge
              </button>
            </div>
            <label className="grid gap-1">
              Decrypted code or signed challenge
              <textarea className="min-h-32 rounded-xl border border-[var(--hairline)] bg-transparent px-3 py-2 font-mono text-xs" value={proof} onChange={event => setProof(event.target.value)} />
            </label>
            {copied ? <p className="text-xs">Copied {copied}.</p> : null}
          </div>
        )}
        <button className="rounded-xl bg-[var(--lp-emerald)] px-3 py-2 text-sm text-white">
          {usingPgp ? (challenge ? 'Verify PGP proof' : 'Continue with PGP') : mode === 'login' ? 'Sign in' : 'Create account'}
        </button>
        {challenge ? (
          <button type="button" className="text-sm underline" onClick={() => setChallenge(null)}>
            Start over
          </button>
        ) : null}
        <button type="button" className="text-sm underline" onClick={() => { setMode(mode === 'login' ? 'signup' : 'login'); setChallenge(null); setError('') }}>
          {mode === 'login' ? 'Need an account?' : 'Already have an account?'}
        </button>
        {error ? <p className="text-sm">{error}</p> : null}
      </form>
    </div>
  )
}
