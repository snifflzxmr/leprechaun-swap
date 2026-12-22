'use client'

import { useEffect, useState } from 'react'
import { bazaarGet, bazaarPost } from './api'

export function BazaarSettings() {
  const [mode, setMode] = useState('proof')
  const [agentUrl, setAgentUrl] = useState('')
  const [agentToken, setAgentToken] = useState('')
  const [secret, setSecret] = useState('')
  const [orderId, setOrderId] = useState('')
  const [note, setNote] = useState('')

  useEffect(() => {
    void bazaarGet<{ settings: { mode: string; webhook_secret: string | null; agent_url: string | null } }>('seller-pay')
      .then(data => {
        setMode(data.settings.mode)
        setSecret(data.settings.webhook_secret ?? '')
        setAgentUrl(data.settings.agent_url ?? '')
      })
      .catch(err => setNote(err instanceof Error ? err.message : 'Sign in as a seller'))
  }, [])

  return (
    <div className="max-w-xl">
      <h2 className="text-xl font-semibold">Seller XMRPay settings</h2>
      <p className="mt-2 text-sm">Proof Mode is the default. The buyer pastes a txid and proof. No always-on process is required.</p>
      <p className="text-txt-med-contrast mt-2 text-sm">
        View-Only Watch Agent: run <code>npx xmr-pay</code> on a machine you control. It holds only a view key. Point it at this site&apos;s webhook
        <code> /api/xmrpay/webhook</code> and sign <code>order.paid</code> with the webhook secret below. This site never calls a seller-supplied agent URL.
      </p>
      <div className="mt-4 grid gap-2">
        <select className="rounded-xl border border-[var(--hairline)] bg-transparent px-3 py-2 text-sm" value={mode} onChange={event => setMode(event.target.value)}>
          <option value="proof">Proof Mode</option>
          <option value="watch">View-Only Watch Agent</option>
        </select>
        <input className="rounded-xl border border-[var(--hairline)] bg-transparent px-3 py-2 text-sm" placeholder="Agent URL, e.g. http://127.0.0.1:8788" value={agentUrl} onChange={event => setAgentUrl(event.target.value)} />
        <input className="rounded-xl border border-[var(--hairline)] bg-transparent px-3 py-2 text-sm" placeholder="Agent bearer token" value={agentToken} onChange={event => setAgentToken(event.target.value)} />
        <button
          className="rounded-xl border border-[var(--hairline)] px-3 py-2 text-sm"
          onClick={() => {
            void bazaarPost('seller-pay', { mode, agentUrl, agentToken }).then(() => setNote('Settings saved'))
          }}
        >
          Save
        </button>
        <p className="break-all text-xs">Webhook secret: {secret || 'sign in to view'}</p>
        <input className="rounded-xl border border-[var(--hairline)] bg-transparent px-3 py-2 text-sm" placeholder="Order id for a test webhook" value={orderId} onChange={event => setOrderId(event.target.value)} />
        <button
          className="rounded-xl border border-[var(--hairline)] px-3 py-2 text-sm"
          onClick={() => {
            void bazaarPost<{ status: number; dryRun?: boolean }>('webhook-test', { orderId })
              .then(data => setNote(`Dry-run webhook status ${data.status}. The order was not marked paid.`))
              .catch(err => setNote(err instanceof Error ? err.message : 'Webhook test failed'))
          }}
        >
          Send test order.paid webhook
        </button>
        {note ? <p className="text-sm">{note}</p> : null}
      </div>
    </div>
  )
}
