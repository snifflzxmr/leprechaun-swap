'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { bazaarDelete, bazaarGet, bazaarPost } from './api'
import { AdminBadge } from './admin-badge'
import { BazaarAvatar } from './avatar'

type Mediator = {
  id: string
  display_name: string
  blurb: string
  fee_note: string
  region: string
  languages: string
  username: string
  isAdmin?: boolean
  pgp_fingerprint: string | null
  avatarUrl?: string | null
  avatar_url?: string | null
}

type ProfileForm = {
  displayName: string
  blurb: string
  feeNote: string
  region: string
  languages: string
}

const EMPTY_FORM: ProfileForm = {
  displayName: '',
  blurb: '',
  feeNote: '',
  region: '',
  languages: ''
}

function formFromProfile(profile: Mediator | null, username: string): ProfileForm {
  if (!profile) {
    return { ...EMPTY_FORM, displayName: username }
  }
  return {
    displayName: profile.display_name,
    blurb: profile.blurb,
    feeNote: profile.fee_note,
    region: profile.region,
    languages: profile.languages
  }
}

export function BazaarMediators() {
  const [mediators, setMediators] = useState<Mediator[]>([])
  const [mine, setMine] = useState<Mediator | null>(null)
  const [signedIn, setSignedIn] = useState(false)
  const [form, setForm] = useState<ProfileForm>(EMPTY_FORM)
  const [open, setOpen] = useState(false)
  const [loaded, setLoaded] = useState(false)
  const [error, setError] = useState('')
  const [note, setNote] = useState('')

  async function reload() {
    const [directory, me] = await Promise.all([
      bazaarGet<{ mediators: Mediator[]; mine: Mediator | null; signedIn: boolean }>('mediators'),
      bazaarGet<{ user: { username: string } | null }>('me')
    ])
    setMediators(directory.mediators)
    setMine(directory.mine)
    setSignedIn(Boolean(directory.signedIn && me.user))
    setForm(formFromProfile(directory.mine, me.user?.username ?? ''))
    setLoaded(true)
  }

  useEffect(() => {
    void reload().catch(err => {
      setError(err instanceof Error ? err.message : 'Could not load mediators')
      setLoaded(true)
    })
  }, [])

  function field(name: keyof ProfileForm, label: string, multiline = false) {
    const value = form[name]
    const onChange = (next: string) => setForm(current => ({ ...current, [name]: next }))
    return (
      <label className="grid gap-1 text-sm">
        {label}
        {multiline ? (
          <textarea className="rounded-xl border border-[var(--hairline)] bg-transparent px-3 py-2 text-sm" value={value} onChange={event => onChange(event.target.value)} />
        ) : (
          <input className="rounded-xl border border-[var(--hairline)] bg-transparent px-3 py-2 text-sm" value={value} onChange={event => onChange(event.target.value)} />
        )}
      </label>
    )
  }

  return (
    <div>
      <h2 className="text-xl font-semibold">Mediator directory</h2>
      <p className="text-txt-med-contrast mt-2 text-sm">Independent 2-of-3 escrow mediators. They never receive a seed or spend key.</p>
      {signedIn ? (
        <details className="mt-4 rounded-2xl border border-[var(--hairline)] p-4" open={open} onToggle={event => setOpen(event.currentTarget.open)}>
          <summary className="cursor-pointer text-sm font-semibold">{mine ? 'Edit your mediator profile' : 'Register as a mediator'}</summary>
          <form
            className="mt-3 grid gap-2"
            onSubmit={event => {
              event.preventDefault()
              void bazaarPost('mediators', form)
                .then(() => {
                  setError('')
                  setNote(mine ? 'Mediator profile saved.' : 'You are listed as a mediator.')
                  return reload()
                })
                .catch(err => setError(err instanceof Error ? err.message : 'Could not save mediator profile'))
            }}
          >
            {field('displayName', 'Display name')}
            {field('blurb', 'Blurb', true)}
            {field('feeNote', 'Fee note')}
            {field('region', 'Region')}
            {field('languages', 'Languages')}
            <div className="mt-1 flex flex-wrap gap-2">
              <button className="rounded-xl bg-[var(--lp-emerald)] px-3 py-2 text-sm text-white">{mine ? 'Save profile' : 'Register'}</button>
              {mine ? (
                <button
                  type="button"
                  className="rounded-xl border border-[var(--hairline)] px-3 py-2 text-sm"
                  onClick={() => {
                    void bazaarDelete('mediators')
                      .then(() => {
                        setError('')
                        setNote('You are no longer listed as a mediator.')
                        setOpen(true)
                        return reload()
                      })
                      .catch(err => setError(err instanceof Error ? err.message : 'Could not unregister'))
                  }}
                >
                  Unregister
                </button>
              ) : null}
            </div>
          </form>
        </details>
      ) : loaded ? (
        <p className="text-txt-med-contrast mt-4 text-sm">Sign in to register as a mediator or edit your own profile.</p>
      ) : null}
      {note ? <p className="mt-3 text-sm">{note}</p> : null}
      {error ? <p className="mt-4 text-sm">{error}</p> : null}
      {loaded && mediators.length === 0 && !error ? (
        <p className="text-txt-med-contrast mt-4 text-sm">No mediators are listed yet. Escrow checkout stays unavailable until a mediator registers.</p>
      ) : null}
      <div className="mt-4 grid gap-3">
        {mediators.map(mediator => (
          <article key={mediator.id} className="rounded-2xl border border-[var(--hairline)] p-4">
            <div className="flex items-center gap-3">
              <BazaarAvatar username={mediator.username} avatarUrl={mediator.avatarUrl ?? mediator.avatar_url} size={40} />
              <h3 className="font-semibold">{mediator.display_name}</h3>
              {mediator.isAdmin ? <AdminBadge size="sm" /> : null}
            </div>
            <p className="mt-1 text-sm">{mediator.blurb}</p>
            <p className="text-txt-med-contrast mt-2 text-xs">
              {mediator.fee_note} · {mediator.region} · {mediator.languages} ·{' '}
              <Link className="underline" href={`/bazaar/seller/${mediator.username}`}>
                {mediator.username}
              </Link>
              {mediator.pgp_fingerprint ? ` · PGP ${mediator.pgp_fingerprint}` : ''}
            </p>
          </article>
        ))}
      </div>
    </div>
  )
}
