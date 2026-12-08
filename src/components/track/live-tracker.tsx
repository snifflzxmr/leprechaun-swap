'use client'

import { FormEvent, useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { DownloadReceipt } from '@/components/swap/download-receipt'
import type { TrackSnapshot } from '@/lib/track-stages'

const LABELS: Record<string, string> = {
  observed: 'Inbound observed',
  confirmations: 'Confirmations',
  finalised: 'Inbound final',
  swap: 'Swap',
  outbound_signed: 'Outbound signed',
  outbound_sent: 'Outbound sent',
  refund: 'Refund'
}

export function LiveTracker({ hash }: { hash?: string }) {
  const router = useRouter()
  const [draft, setDraft] = useState(hash ?? '')
  const [fragment, setFragment] = useState('')
  const [snap, setSnap] = useState<TrackSnapshot | null>(null)
  const [down, setDown] = useState(false)
  const active = hash || fragment

  useEffect(() => {
    if (hash) return
    const raw = decodeURIComponent(window.location.hash.replace(/^#/, '')).trim()
    if (/^(?:0x)?[0-9a-fA-F]{64}$/.test(raw)) {
      setFragment(raw)
      setDraft(raw)
    }
  }, [hash])

  useEffect(() => {
    if (!active) return
    let live = true
    const pull = () => {
      void fetch(`/api/track/${encodeURIComponent(active)}`)
        .then(res => (res.ok ? res.json() : null))
        .then(data => {
          if (!live || !data) return
          setSnap(data as TrackSnapshot)
          setDown(false)
        })
        .catch(() => {
          if (live) setDown(true)
        })
    }
    pull()
    const timer = window.setInterval(pull, snap?.complete || snap?.refunded ? 30_000 : 8_000)
    return () => {
      live = false
      window.clearInterval(timer)
    }
  }, [active, snap?.complete, snap?.refunded])

  const submit = (event: FormEvent) => {
    event.preventDefault()
    const next = draft.trim()
    if (!next) return
    router.push(`/track/${encodeURIComponent(next)}`)
  }

  return (
    <div className="space-y-4">
      <form onSubmit={submit} className="bg-modal space-y-3 rounded-2xl border p-4">
        <label htmlFor="track-hash" className="text-txt-high-contrast block text-sm font-medium">
          THORChain inbound hash
        </label>
        <input
          id="track-hash"
          value={draft}
          maxLength={80}
          autoComplete="off"
          spellCheck={false}
          placeholder="64 character transaction hash"
          onChange={event => setDraft(event.target.value)}
          className="text-txt-high-contrast bg-body w-full rounded-xl border p-3 text-sm outline-none"
        />
        <button type="submit" className="bg-green-default text-txt-green-default rounded-full px-4 py-2 text-sm font-semibold" disabled={!draft.trim()}>
          Track
        </button>
      </form>

      {active && down && <p className="text-txt-med-contrast text-sm">The status feed did not answer. This page will try again.</p>}
      {active && snap && !snap.found && <p className="text-txt-med-contrast text-sm">Not observed yet. The page keeps checking.</p>}
      {active && (
        <p className="text-sm">
          <a className="text-green-contrast underline underline-offset-2" href={`/rescue#${encodeURIComponent(active)}`}>
            Diagnose a stuck swap
          </a>
        </p>
      )}
      {snap?.found && (
        <section className="bg-modal space-y-4 rounded-2xl border p-4" aria-label="Swap progress">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="text-txt-high-contrast text-lg font-semibold">{snap.refunded ? 'Refund' : snap.complete ? 'Complete' : 'In progress'}</h2>
            <p className="text-txt-label-small text-xs">This address is only in the URL. Nothing is saved.</p>
          </div>
          {(snap.sent || snap.received) && (
            <p className="text-txt-high-contrast text-sm">
              {snap.sent ? `${snap.sent.amount} ${snap.sent.asset}` : '—'} → {snap.received ? `${snap.received.amount} ${snap.received.asset}` : '—'}
              {snap.received?.estimated ? ' (estimated)' : ''}
            </p>
          )}
          <ol className="space-y-2">
            {snap.stages.map(stage => (
              <li key={stage.id} className="flex items-start justify-between gap-3 text-sm" data-state={stage.state}>
                <span>
                  <span className="text-txt-high-contrast font-medium">{LABELS[stage.id] || stage.id}</span>
                  {stage.detail && <span className="text-txt-label-small block text-xs">{stage.detail}</span>}
                  {stage.href && stage.hash && (
                    <a className="text-green-contrast block text-xs underline" href={stage.href} target="_blank" rel="noopener noreferrer">
                      {stage.hash.slice(0, 10)}…{stage.hash.slice(-6)}
                    </a>
                  )}
                </span>
                <span className="text-txt-label-small text-xs capitalize">{stage.state}</span>
              </li>
            ))}
          </ol>
          {snap.complete && (
            <DownloadReceipt
              input={{
                fromAsset: snap.sent?.asset || '',
                fromAmount: snap.sent?.amount || '',
                toAsset: snap.received?.asset || '',
                toAmount: snap.received?.amount || '',
                inbound: snap.inbound?.hash,
                inboundUrl: snap.inbound?.href,
                outbound: snap.outbound?.hash,
                outboundUrl: snap.outbound?.href,
                route: 'THORChain',
                when: ''
              }}
            />
          )}
        </section>
      )}
    </div>
  )
}
