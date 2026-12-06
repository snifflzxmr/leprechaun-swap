'use client'

import { useEffect, useState } from 'react'
import { useTranslations } from 'next-intl'
import { useClearHistory, useHistoryEnabled, useSetHistoryEnabled } from '@/store/transaction-store'

type Channels = { telegram: boolean; nostr: boolean }

const read = (key: string) => (typeof window === 'undefined' ? '' : (localStorage.getItem(key) ?? ''))

export function HistoryControls() {
  const t = useTranslations('tx')
  const enabled = useHistoryEnabled()
  const setEnabled = useSetHistoryEnabled()
  const clearHistory = useClearHistory()
  const [channels, setChannels] = useState<Channels>({ telegram: false, nostr: false })
  const [notify, setNotify] = useState(false)
  const [telegram, setTelegram] = useState('')
  const [nostr, setNostr] = useState('')

  useEffect(() => {
    setNotify(localStorage.getItem('ls-notify') === '1' && typeof Notification !== 'undefined' && Notification.permission === 'granted')
    setTelegram(read('ls-telegram-chat'))
    setNostr(read('ls-nostr-pub'))
    fetch('/api/v1/alerts')
      .then(res => (res.ok ? res.json() : null))
      .then(data => {
        if (data && typeof data.telegram === 'boolean' && typeof data.nostr === 'boolean') setChannels(data)
      })
      .catch(() => undefined)
  }, [])

  const ask = async () => {
    if (typeof Notification === 'undefined') return
    const permission = await Notification.requestPermission()
    const on = permission === 'granted'
    localStorage.setItem('ls-notify', on ? '1' : '0')
    setNotify(on)
  }

  return (
    <div className="mb-4 space-y-3 rounded-xl border px-3 py-3 text-sm">
      <label className="text-txt-high-contrast flex items-center justify-between gap-3">
        <span>{t('keepHistory')}</span>
        <input
          type="checkbox"
          role="switch"
          checked={enabled}
          onChange={event => setEnabled(event.target.checked)}
        />
      </label>
      <button type="button" className="rounded-full border px-3 py-1 text-xs font-semibold" onClick={() => clearHistory()}>
        {t('clearHistory')}
      </button>
      <label className="text-txt-high-contrast flex items-center justify-between gap-3">
        <span>{t('notify')}</span>
        <input type="checkbox" role="switch" checked={notify} onChange={() => void ask()} />
      </label>
      {typeof Notification !== 'undefined' && Notification.permission === 'denied' && <p className="text-txt-label-small text-xs">{t('notifyBlocked')}</p>}
      {notify && <p className="text-txt-label-small text-xs">{t('notifyOn')}</p>}
      {(channels.telegram || channels.nostr) && <p className="text-txt-label-small text-xs">{t('pingHint')}</p>}
      {channels.telegram && (
        <label className="block text-xs">
          <span className="text-txt-label-small">{t('pingTelegram')}</span>
          <input
            className="border-border mt-1 w-full rounded-lg border bg-transparent px-2 py-1"
            value={telegram}
            autoComplete="off"
            onChange={event => {
              setTelegram(event.target.value)
              localStorage.setItem('ls-telegram-chat', event.target.value.trim())
            }}
          />
        </label>
      )}
      {channels.nostr && (
        <label className="block text-xs">
          <span className="text-txt-label-small">{t('pingNostr')}</span>
          <input
            className="border-border mt-1 w-full rounded-lg border bg-transparent px-2 py-1"
            value={nostr}
            autoComplete="off"
            spellCheck={false}
            onChange={event => {
              setNostr(event.target.value)
              localStorage.setItem('ls-nostr-pub', event.target.value.trim())
            }}
          />
        </label>
      )}
    </div>
  )
}
