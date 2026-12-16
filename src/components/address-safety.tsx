'use client'

import { useTranslations } from 'next-intl'
import { chainLabel } from '@/components/connect-wallet/config'
import { emphasizeAddress } from '@/lib/address-safety'
import { useForeignChain } from '@/hooks/use-foreign-chain'
import { INTEGRATED_MONERO_MESSAGE, moneroAddressKind } from '@/lib/monero-address'
import { isXmrChain } from '@/lib/xmr'
import { useIsPrivateSwap } from '@/store/private-swap-store'

export function AddressSafety({
  address,
  chain,
  pasted,
  invalid = false
}: {
  address: string
  chain: string
  pasted: boolean
  invalid?: boolean
}) {
  const t = useTranslations('swap')
  const privateSwap = useIsPrivateSwap()
  const parts = emphasizeAddress(address)
  const foreign = useForeignChain(address, chain)
  const other = foreign === 'EVM' ? t('addressSafety.evm') : foreign ? chainLabel(foreign) : ''
  const integrated = !privateSwap && isXmrChain(chain) && moneroAddressKind(address) === 'integrated'
  const showInvalid = invalid && !foreign && !integrated

  if (!parts && !foreign && !integrated && !showInvalid && !(pasted && address.trim())) return null

  return (
    <div className="flex flex-col gap-1.5">
      {parts && (
        <p className="font-mono text-xs break-all" aria-label={t('addressSafety.checkLabel')}>
          <span className="text-txt-high-contrast font-bold">{parts.head}</span>
          <span className="text-txt-label-small">{parts.mid}</span>
          <span className="text-txt-high-contrast font-bold">{parts.tail}</span>
        </p>
      )}
      {foreign && (
        <p className="text-lucian text-xs font-semibold" role="alert">
          {t('addressSafety.wrongChain', { other, chain: chainLabel(chain) })}
        </p>
      )}
      {integrated && (
        <p className="text-lucian text-xs font-semibold" role="alert">
          {INTEGRATED_MONERO_MESSAGE}
        </p>
      )}
      {showInvalid && (
        <p className="text-lucian text-xs font-semibold" role="alert">
          {t('recipient.invalidAddress', { chain: chainLabel(chain) })}
        </p>
      )}
      {pasted && address.trim() && <p className="text-jacob text-xs leading-relaxed">{t('addressSafety.poison')}</p>}
    </div>
  )
}
