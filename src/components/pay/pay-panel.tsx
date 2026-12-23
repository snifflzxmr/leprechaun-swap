'use client'

import { FormEvent, useEffect, useMemo, useState } from 'react'
import { useTranslations } from 'next-intl'
import { useXmrUsd } from '@/components/bazaar/use-xmr-usd'
import { checkTxKey, picoToXmr, type PayPublicTx } from '@/lib/pay/check-tx-key'
import {
  decodePayFragment,
  emptyDraft,
  encodePayFragment,
  invoiceReady,
  payAddressError,
  payAmountError,
  paymentCovers,
  paymentUri,
  proofReady,
  type PayDraft
} from '@/lib/pay/invoice'

function usdEstimate(amount: string, usd: number | null): string | null {
  if (!usd || !amount.trim()) return null
  const value = Number(amount)
  if (!Number.isFinite(value) || value <= 0) return null
  return (value * usd).toLocaleString('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 2 })
}

async function copyText(value: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(value)
    return true
  } catch {
    return false
  }
}

export function PayPanel() {
  const t = useTranslations('pay')
  const usd = useXmrUsd()
  const [draft, setDraft] = useState<PayDraft>(emptyDraft)
  const [ready, setReady] = useState(false)
  const [qr, setQr] = useState('')
  const [copied, setCopied] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [result, setResult] = useState<{ paid: boolean; received: string; confirmations: number; inPool: boolean } | null>(null)

  const addressError = draft.address.trim() ? payAddressError(draft.address) : null
  const amountError = payAmountError(draft.amount)
  const uri = invoiceReady(draft) ? paymentUri(draft.address, draft.amount, draft.note) : ''
  const share = invoiceReady(draft) ? `${windowSafeOrigin()}/pay#${encodePayFragment({ ...draft, txid: '', txKey: '' })}` : ''
  const receipt =
    result && proofReady(draft) ? `${windowSafeOrigin()}/pay#${encodePayFragment(draft)}` : ''
  const estimate = usdEstimate(draft.amount, usd)

  useEffect(() => {
    const next = decodePayFragment(window.location.hash)
    setDraft(next)
    setReady(true)
  }, [])

  useEffect(() => {
    if (!ready) return
    const fragment = encodePayFragment(draft)
    const next = fragment ? `${window.location.pathname}#${fragment}` : window.location.pathname
    window.history.replaceState(null, '', next)
  }, [draft, ready])

  useEffect(() => {
    if (!uri) {
      setQr('')
      return
    }
    let cancelled = false
    void import('qrcode').then(({ toDataURL }) =>
      toDataURL(uri, { margin: 1, errorCorrectionLevel: 'M', width: 280 }).then(url => {
        if (!cancelled) setQr(url)
      })
    )
    return () => {
      cancelled = true
    }
  }, [uri])

  useEffect(() => {
    if (!ready || !proofReady(draft)) return
    void verify(draft)
    // Recheck when a receipt fragment is opened.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready])

  const mode = useMemo(() => {
    if (draft.txid || draft.txKey) return 'receipt'
    if (invoiceReady(draft)) return 'invoice'
    return 'create'
  }, [draft])

  function update(patch: Partial<PayDraft>) {
    setDraft(current => ({ ...current, ...patch }))
    setResult(null)
    setError('')
  }

  async function markCopied(label: string, value: string) {
    const ok = await copyText(value)
    setCopied(ok ? label : '')
    if (ok) window.setTimeout(() => setCopied(''), 1500)
  }

  async function verify(current: PayDraft) {
    setBusy(true)
    setError('')
    setResult(null)
    try {
      const addressProblem = payAddressError(current.address)
      if (addressProblem) {
        setError(addressProblem)
        return
      }
      const response = await fetch('/api/pay/tx', {
        method: 'POST',
        headers: { 'content-type': 'application/json', accept: 'application/json' },
        body: JSON.stringify({ txid: current.txid.trim().toLowerCase() })
      })
      const data = (await response.json()) as Partial<PayPublicTx> & { hint?: string; error?: string }
      if (!response.ok || !data.txid || !Array.isArray(data.vout)) {
        setError(data.hint || data.error || t('errorTx'))
        return
      }
      const checked = checkTxKey({ tx: data as PayPublicTx, txKey: current.txKey, address: current.address })
      if ('error' in checked) {
        setError(checked.error === 'bad-key' ? t('errorKey') : checked.error === 'bad-address' ? t('errorAddress') : t('errorTx'))
        return
      }
      setResult({
        paid: paymentCovers(checked.receivedPico, current.amount),
        received: picoToXmr(checked.receivedPico),
        confirmations: checked.confirmations,
        inPool: checked.inPool
      })
    } catch {
      setError(t('errorTx'))
    } finally {
      setBusy(false)
    }
  }

  function onCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const addressProblem = payAddressError(draft.address)
    if (addressProblem) {
      setError(addressProblem)
      return
    }
    const amountProblem = payAmountError(draft.amount)
    if (amountProblem) {
      setError(amountProblem)
      return
    }
    setError('')
  }

  function onVerify(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!proofReady(draft)) {
      setError(payAddressError(draft.address) || t('errorProof'))
      return
    }
    void verify(draft)
  }

  return (
    <div className="mt-6 space-y-6">
      <form onSubmit={onCreate} className="bg-modal space-y-4 rounded-2xl border p-4">
        <div>
          <label htmlFor="pay-address" className="text-txt-high-contrast mb-2 block text-sm font-medium">
            {t('addressLabel')}
          </label>
          <textarea
            id="pay-address"
            value={draft.address}
            maxLength={120}
            autoComplete="off"
            spellCheck={false}
            placeholder={t('addressPlaceholder')}
            onChange={event => update({ address: event.target.value })}
            className="text-txt-high-contrast bg-body min-h-20 w-full rounded-xl border p-3 text-base outline-none"
          />
          {addressError && <p className="text-lucian mt-2 text-sm">{addressError}</p>}
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="pay-amount" className="text-txt-high-contrast mb-2 block text-sm font-medium">
              {t('amountLabel')}
            </label>
            <input
              id="pay-amount"
              value={draft.amount}
              inputMode="decimal"
              autoComplete="off"
              placeholder="0.00"
              onChange={event => update({ amount: event.target.value })}
              className="text-txt-high-contrast bg-body w-full rounded-xl border p-3 text-base outline-none"
            />
            {amountError && <p className="text-lucian mt-2 text-sm">{amountError}</p>}
            {estimate && <p className="text-txt-label-small mt-2 text-xs">{t('usdEstimate', { usd: estimate })}</p>}
          </div>
          <div>
            <label htmlFor="pay-note" className="text-txt-high-contrast mb-2 block text-sm font-medium">
              {t('noteLabel')}
            </label>
            <input
              id="pay-note"
              value={draft.note}
              maxLength={80}
              autoComplete="off"
              placeholder={t('notePlaceholder')}
              onChange={event => update({ note: event.target.value })}
              className="text-txt-high-contrast bg-body w-full rounded-xl border p-3 text-base outline-none"
            />
          </div>
        </div>
        <button type="submit" className="bg-green-default text-txt-high-contrast rounded-full px-5 py-2.5 text-sm font-semibold">
          {t('create')}
        </button>
      </form>

      {invoiceReady(draft) && (
        <section className="bg-modal space-y-4 rounded-2xl border p-4">
          <h2 className="text-txt-high-contrast text-xl font-semibold">{mode === 'create' ? t('requestTitle') : t('payTitle')}</h2>
          <p className="text-txt-med-contrast text-sm leading-relaxed">{t('payBody')}</p>
          <dl className="space-y-3 text-sm">
            <div>
              <dt className="text-txt-label-small">{t('addressLabel')}</dt>
              <dd className="text-txt-high-contrast mt-1 font-mono break-all">{draft.address.trim()}</dd>
            </div>
            {draft.amount.trim() && (
              <div>
                <dt className="text-txt-label-small">{t('amountLabel')}</dt>
                <dd className="text-txt-high-contrast mt-1 font-semibold">
                  {draft.amount.trim()} XMR{estimate ? ` · ${estimate}` : ''}
                </dd>
              </div>
            )}
            {draft.note.trim() && (
              <div>
                <dt className="text-txt-label-small">{t('noteLabel')}</dt>
                <dd className="text-txt-high-contrast mt-1">{draft.note.trim()}</dd>
              </div>
            )}
          </dl>
          {qr && (
            // The QR is a data URL built in this browser from the payment URI.
            // eslint-disable-next-line @next/next/no-img-element
            <img src={qr} alt={t('qrAlt')} width={280} height={280} className="mx-auto rounded-2xl bg-white p-2" />
          )}
          <p className="text-txt-high-contrast font-mono text-sm break-all">{uri}</p>
          <div className="flex flex-wrap gap-2">
            <a className="bg-green-default rounded-full px-4 py-2 text-sm font-semibold text-black" href={uri}>
              {t('openWallet')}
            </a>
            <button type="button" className="rounded-full border px-4 py-2 text-sm" onClick={() => void markCopied('uri', uri)}>
              {copied === 'uri' ? t('copied') : t('copyUri')}
            </button>
            <button type="button" className="rounded-full border px-4 py-2 text-sm" onClick={() => void markCopied('link', share)}>
              {copied === 'link' ? t('copied') : t('copyLink')}
            </button>
          </div>
          <p className="text-txt-label-small text-xs leading-relaxed">{t('shareHint')}</p>
        </section>
      )}

      <form onSubmit={onVerify} className="bg-modal space-y-4 rounded-2xl border p-4">
        <h2 className="text-txt-high-contrast text-xl font-semibold">{t('proofTitle')}</h2>
        <p className="text-txt-med-contrast text-sm leading-relaxed">{t('proofBody')}</p>
        <div>
          <label htmlFor="pay-txid" className="text-txt-high-contrast mb-2 block text-sm font-medium">
            {t('txidLabel')}
          </label>
          <input
            id="pay-txid"
            value={draft.txid}
            maxLength={80}
            autoComplete="off"
            spellCheck={false}
            placeholder={t('txidPlaceholder')}
            onChange={event => update({ txid: event.target.value })}
            className="text-txt-high-contrast bg-body w-full rounded-xl border p-3 font-mono text-base outline-none"
          />
        </div>
        <div>
          <label htmlFor="pay-txkey" className="text-txt-high-contrast mb-2 block text-sm font-medium">
            {t('txKeyLabel')}
          </label>
          <textarea
            id="pay-txkey"
            value={draft.txKey}
            maxLength={260}
            autoComplete="off"
            spellCheck={false}
            placeholder={t('txKeyPlaceholder')}
            onChange={event => update({ txKey: event.target.value })}
            className="text-txt-high-contrast bg-body min-h-20 w-full rounded-xl border p-3 font-mono text-base outline-none"
          />
        </div>
        <button type="submit" disabled={busy} className="bg-green-default rounded-full px-5 py-2.5 text-sm font-semibold text-black disabled:opacity-60">
          {busy ? t('checking') : t('check')}
        </button>
        {error && (
          <p role="alert" className="text-lucian text-sm">
            {error}
          </p>
        )}
        {result && (
          <div role="status" className="space-y-2 rounded-2xl border p-4">
            <p className="text-txt-high-contrast text-lg font-semibold">{result.paid ? t('paid') : t('notPaid')}</p>
            <p className="text-sm">
              {t('received')}: {result.received} XMR
            </p>
            <p className="text-sm">
              {result.inPool ? t('inPool') : t('confirmations', { count: result.confirmations })}
            </p>
            {receipt && (
              <button type="button" className="rounded-full border px-4 py-2 text-sm" onClick={() => void markCopied('receipt', receipt)}>
                {copied === 'receipt' ? t('copied') : t('copyReceipt')}
              </button>
            )}
          </div>
        )}
      </form>
    </div>
  )
}

function windowSafeOrigin(): string {
  return typeof window === 'undefined' ? '' : window.location.origin
}
