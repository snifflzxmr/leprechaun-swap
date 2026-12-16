'use client'

import { FormEvent, useEffect, useState } from 'react'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { useTranslations } from 'next-intl'
import { GenericButton } from '@/components/generic-button'
import { Input } from '@/components/ui/input'
import type { StatusNetwork } from '@/lib/swap-status'

const NETWORKS: StatusNetwork[] = ['auto', 'maya', 'private']

function networkFrom(value: string | null): StatusNetwork {
  if (value === 'maya' || value === 'private') return value
  return 'auto'
}

export function StatusLookupForm() {
  const t = useTranslations('status')
  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const currentHash = pathname.startsWith('/status/') ? decodeURIComponent(pathname.slice('/status/'.length)) : ''
  const currentNetwork = networkFrom(searchParams.get('network'))
  const currentSecret = searchParams.get('secret') ?? ''
  const [hash, setHash] = useState(currentHash)
  const [network, setNetwork] = useState<StatusNetwork>(currentNetwork)
  const [secret, setSecret] = useState(currentSecret)
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    setHash(currentHash)
    setNetwork(currentNetwork)
    setSecret(currentSecret)
    setSubmitting(false)
  }, [currentHash, currentNetwork, currentSecret])

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const next = hash.trim()
    if (!next) return
    const params = new URLSearchParams()
    if (network !== 'auto') params.set('network', network)
    if (network === 'private' && secret.trim()) params.set('secret', secret.trim())
    const query = params.size ? `?${params}` : ''
    const path = `/status/${encodeURIComponent(next)}${query}`
    const here = `${window.location.pathname}${window.location.search}`
    if (here === path) {
      router.refresh()
      return
    }
    setSubmitting(true)
    router.push(path)
  }

  return (
    <form onSubmit={onSubmit} className="bg-modal mt-6 space-y-4 rounded-2xl border p-4">
      <div>
        <label htmlFor="swap-status-hash" className="text-txt-high-contrast mb-2 block text-sm font-medium">
          {t('hashLabel')}
        </label>
        <Input
          id="swap-status-hash"
          name="hash"
          value={hash}
          maxLength={300}
          autoComplete="off"
          spellCheck={false}
          placeholder={t('hashPlaceholder')}
          onChange={event => {
            setSubmitting(false)
            setHash(event.target.value)
          }}
        />
      </div>
      <div>
        <label htmlFor="swap-status-network" className="text-txt-high-contrast mb-2 block text-sm font-medium">
          {t('networkLabel')}
        </label>
        <select
          id="swap-status-network"
          name="network"
          value={network}
          onChange={event => setNetwork(networkFrom(event.target.value))}
          className="text-txt-high-contrast bg-body w-full rounded-xl border p-4 text-base outline-none"
        >
          {NETWORKS.map(option => (
            <option key={option} value={option}>
              {t(`network.${option}`)}
            </option>
          ))}
        </select>
      </div>
      {network === 'private' && (
        <div>
          <label htmlFor="swap-status-secret" className="text-txt-high-contrast mb-2 block text-sm font-medium">
            {t('secretLabel')}
          </label>
          <Input
            id="swap-status-secret"
            name="secret"
            value={secret}
            maxLength={200}
            autoComplete="off"
            spellCheck={false}
            placeholder={t('secretPlaceholder')}
            onChange={event => {
              setSubmitting(false)
              setSecret(event.target.value)
            }}
          />
        </div>
      )}
      <GenericButton type="submit" colorType="3" size="medium" disabled={submitting || !hash.trim()}>
        {submitting ? t('looking') : t('submit')}
      </GenericButton>
    </form>
  )
}
