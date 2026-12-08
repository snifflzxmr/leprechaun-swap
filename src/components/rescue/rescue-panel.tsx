'use client'

import { FormEvent, useEffect, useState } from 'react'
import { useTranslations } from 'next-intl'
import type { RescueView } from '@/lib/rescue/types'

const HASH = /^(?:0x)?[0-9a-fA-F]{64}$/

function safeHref(href: string): string | undefined {
  try {
    const url = new URL(href)
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return undefined
    return url.toString()
  } catch {
    return undefined
  }
}

const toneClass: Record<RescueView['tone'], string> = {
  ok: 'border-green-default',
  wait: 'border-[var(--gold-edge)]',
  warn: 'border-[var(--gold-edge)]',
  bad: 'border-lucian',
  unknown: 'border-[var(--hairline)]'
}

export function RescuePanel() {
  const t = useTranslations('rescue')
  const [hash, setHash] = useState('')
  const [destination, setDestination] = useState('')
  const [memo, setMemo] = useState('')
  const [asset, setAsset] = useState('')
  const [amount, setAmount] = useState('')
  const [sentFromExchange, setSentFromExchange] = useState(false)
  const [evmReverted, setEvmReverted] = useState(false)
  const [noMemo, setNoMemo] = useState(false)
  const [view, setView] = useState<RescueView | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [copied, setCopied] = useState(false)

  async function diagnose(payload: Record<string, unknown>) {
    setBusy(true)
    setError('')
    try {
      const res = await fetch('/api/rescue', {
        method: 'POST',
        headers: { 'content-type': 'application/json', accept: 'application/json' },
        body: JSON.stringify(payload)
      })
      const data = (await res.json()) as Partial<RescueView> & { hint?: string; error?: string }
      if (data.caseId && data.title && Array.isArray(data.paragraphs)) {
        setView(data as RescueView)
        return
      }
      setView(null)
      setError(data.hint || data.error || t('errorGeneric'))
    } catch {
      setView(null)
      setError(t('errorGeneric'))
    } finally {
      setBusy(false)
    }
  }

  useEffect(() => {
    const raw = decodeURIComponent(window.location.hash.replace(/^#/, '')).trim()
    if (!raw) return
    setHash(raw)
    if (HASH.test(raw) || raw.startsWith('https://') || raw.startsWith('http://')) {
      void diagnose({ hash: raw })
    }
    // The fragment is not sent to the server. Read it once on open.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const payload = {
      hash: hash.trim(),
      destination: destination.trim(),
      memo: memo.trim(),
      asset: asset.trim(),
      amount: amount.trim(),
      sentFromExchange,
      evmReverted,
      noMemo
    }
    if (!payload.hash && !payload.destination && !payload.memo && !payload.asset && !payload.amount && !payload.noMemo && !payload.evmReverted) {
      setError(t('errorEmpty'))
      return
    }
    void diagnose(payload)
  }

  async function copyTemplate(body: string) {
    try {
      await navigator.clipboard.writeText(body)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1500)
    } catch {
      setCopied(false)
    }
  }

  return (
    <div className="mt-6 space-y-4">
      <form method="post" action="/nojs/rescue" onSubmit={onSubmit} className="bg-modal space-y-4 rounded-2xl border p-4">
        <div>
          <label htmlFor="rescue-hash" className="text-txt-high-contrast mb-2 block text-sm font-medium">
            {t('hashLabel')}
          </label>
          <input
            id="rescue-hash"
            name="hash"
            value={hash}
            maxLength={300}
            autoComplete="off"
            spellCheck={false}
            placeholder={t('hashPlaceholder')}
            onChange={event => setHash(event.target.value)}
            className="text-txt-high-contrast bg-body w-full rounded-xl border p-3 text-base outline-none"
          />
          <p className="text-txt-label-small mt-2 text-xs leading-relaxed">{t('hashHint')}</p>
        </div>
        <div>
          <label htmlFor="rescue-destination" className="text-txt-high-contrast mb-2 block text-sm font-medium">
            {t('destinationLabel')}
          </label>
          <textarea
            id="rescue-destination"
            name="destination"
            value={destination}
            maxLength={200}
            autoComplete="off"
            spellCheck={false}
            placeholder={t('destinationPlaceholder')}
            onChange={event => setDestination(event.target.value)}
            className="text-txt-high-contrast bg-body min-h-20 w-full rounded-xl border p-3 text-base outline-none"
          />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="rescue-asset" className="text-txt-high-contrast mb-2 block text-sm font-medium">
              {t('assetLabel')}
            </label>
            <input
              id="rescue-asset"
              name="asset"
              value={asset}
              maxLength={120}
              autoComplete="off"
              spellCheck={false}
              placeholder="BTC.BTC"
              onChange={event => setAsset(event.target.value)}
              className="text-txt-high-contrast bg-body w-full rounded-xl border p-3 text-base outline-none"
            />
          </div>
          <div>
            <label htmlFor="rescue-amount" className="text-txt-high-contrast mb-2 block text-sm font-medium">
              {t('amountLabel')}
            </label>
            <input
              id="rescue-amount"
              name="amount"
              value={amount}
              inputMode="decimal"
              maxLength={40}
              autoComplete="off"
              spellCheck={false}
              placeholder="0.00"
              onChange={event => setAmount(event.target.value)}
              className="text-txt-high-contrast bg-body w-full rounded-xl border p-3 text-base outline-none"
            />
          </div>
        </div>
        <div>
          <label htmlFor="rescue-memo" className="text-txt-high-contrast mb-2 block text-sm font-medium">
            {t('memoLabel')}
          </label>
          <textarea
            id="rescue-memo"
            name="memo"
            value={memo}
            maxLength={300}
            autoComplete="off"
            spellCheck={false}
            placeholder="=:ETH.ETH:0x…"
            onChange={event => setMemo(event.target.value)}
            className="text-txt-high-contrast bg-body min-h-20 w-full rounded-xl border p-3 font-mono text-base outline-none"
          />
        </div>
        <label className="text-txt-high-contrast flex items-start gap-3 text-sm">
          <input type="checkbox" name="noMemo" value="1" className="mt-1 size-4" checked={noMemo} onChange={event => setNoMemo(event.target.checked)} />
          <span>{t('noMemo')}</span>
        </label>
        <label className="text-txt-high-contrast flex items-start gap-3 text-sm">
          <input type="checkbox" name="sentFromExchange" value="1" className="mt-1 size-4" checked={sentFromExchange} onChange={event => setSentFromExchange(event.target.checked)} />
          <span>{t('exchange')}</span>
        </label>
        <label className="text-txt-high-contrast flex items-start gap-3 text-sm">
          <input type="checkbox" name="evmReverted" value="1" className="mt-1 size-4" checked={evmReverted} onChange={event => setEvmReverted(event.target.checked)} />
          <span>{t('reverted')}</span>
        </label>
        <button type="submit" disabled={busy} className="bg-green-default text-txt-green-default min-h-12 w-full rounded-full px-4 py-2 text-sm font-semibold disabled:opacity-60">
          {busy ? t('working') : t('submit')}
        </button>
        <p className="text-txt-label-small text-xs leading-relaxed">{t('privacy')}</p>
      </form>

      {error && (
        <p role="alert" className="text-lucian text-sm">
          {error}
        </p>
      )}

      {view && (
        <section aria-live="polite" data-case={view.caseId} className={`bg-modal space-y-4 rounded-2xl border p-4 ${toneClass[view.tone]}`}>
          <h2 className="text-txt-high-contrast text-xl font-semibold">{view.title}</h2>
          {view.paragraphs.map(paragraph => (
            <p key={paragraph} className="text-txt-med-contrast text-sm leading-relaxed">
              {paragraph}
            </p>
          ))}
          {view.eta && <p className="bg-body rounded-xl border px-3 py-2 text-sm leading-relaxed">{view.eta}</p>}
          {view.steps.length > 0 && (
            <ol className="list-decimal space-y-2 ps-5 text-sm leading-relaxed">
              {view.steps.map(step => (
                <li key={step}>{step}</li>
              ))}
            </ol>
          )}
          {view.evidence.length > 0 && (
            <ul className="space-y-2 text-sm">
              {view.evidence.map(link => {
                const href = safeHref(link.href)
                if (!href) return null
                return (
                  <li key={href}>
                    <a className="text-green-contrast break-all underline underline-offset-2" href={href} target="_blank" rel="noopener noreferrer">
                      {link.label}
                    </a>
                  </li>
                )
              })}
            </ul>
          )}
          {view.template && (
            <div className="space-y-2">
              <h3 className="text-txt-high-contrast text-sm font-semibold">{t('templateTitle')}</h3>
              <p className="text-txt-label-small text-xs">{view.template.subject}</p>
              <textarea readOnly value={view.template.body} className="text-txt-high-contrast bg-body min-h-48 w-full rounded-xl border p-3 font-mono text-xs leading-relaxed" />
              <button type="button" className="min-h-11 rounded-full border px-4 text-sm font-semibold" onClick={() => void copyTemplate(`${view.template?.subject}\n\n${view.template?.body}`)}>
                {copied ? t('copied') : t('copy')}
              </button>
            </div>
          )}
          {view.checks.length > 0 && (
            <div>
              <h3 className="text-txt-high-contrast text-sm font-semibold">{t('checksTitle')}</h3>
              <ul className="mt-2 list-disc space-y-2 ps-5 text-sm leading-relaxed">
                {view.checks.map(check => (
                  <li key={check}>{check}</li>
                ))}
              </ul>
            </div>
          )}
        </section>
      )}
    </div>
  )
}
