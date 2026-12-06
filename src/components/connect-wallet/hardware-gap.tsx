'use client'

import { Chain } from '@tcswap/core'
import { useTranslations } from 'next-intl'
import { ALL_CHAINS, chainLabel } from '@/components/connect-wallet/config'

export function HardwareGap({ wallet, supported }: { wallet: string; supported: string[] }) {
  const t = useTranslations('wallet')
  const missing = ALL_CHAINS.filter(chain => !supported.includes(chain))
  if (!missing.length) return null
  return (
    <p className="text-txt-label-small px-4 pb-3 text-xs leading-relaxed md:px-8">
      {t('hardwareGap', { wallet, chains: missing.map(chain => chainLabel(chain as Chain)).join(', ') })}
    </p>
  )
}
