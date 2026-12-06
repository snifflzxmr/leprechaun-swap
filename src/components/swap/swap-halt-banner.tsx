'use client'

import { useTranslations } from 'next-intl'
import { AlertTriangle } from 'lucide-react'
import type { HaltDetail } from '@/hooks/use-trading-halt'

export const SwapHaltBanner = ({ chains, details }: { chains: string[]; details: HaltDetail[] }) => {
  const t = useTranslations('swap')

  const line = (detail: HaltDetail) => {
    const names = detail.networks.map(network => (network === 'thor' ? t('status.thor') : t('status.maya')))
    const network = names.length === 2 ? t('status.and', { a: names[0], b: names[1] }) : (names[0] ?? '')
    return t('halted.pausedOn', { chain: detail.chain, network })
  }

  return (
    <div className="border-jacob flex items-center gap-3 rounded-xl border p-4">
      <AlertTriangle className="text-jacob size-5 shrink-0" />
      <div className="space-y-1 text-sm">
        <p className="text-txt-high-contrast font-semibold">{t('halted.title')}</p>
        {details.length ? (
          details.map(detail => (
            <p key={detail.chain} className="text-txt-label-small">
              {line(detail)}
            </p>
          ))
        ) : (
          <p className="text-txt-label-small">{chains.length ? t('halted.descriptionChains', { chains: chains.join(', ') }) : t('halted.description')}</p>
        )}
      </div>
    </div>
  )
}
