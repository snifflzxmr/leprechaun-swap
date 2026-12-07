import { useMemo } from 'react'
import { Chain } from '@tcswap/core'
import { chainLabel } from '@/components/connect-wallet/config'
import { useChainStatus } from '@/hooks/use-chain-status'
import { useMimir } from '@/hooks/use-mimir'
import { useQuote } from '@/hooks/use-quote'
import { useAssetFrom, useAssetTo } from '@/hooks/use-swap'
import { pausedNetworks } from '@/lib/chain-status'
import { isTradingHaltedError } from '@/lib/errors'
import { assetSourceChain } from '@/lib/swap-helpers'

export type HaltDetail = {
  chain: string
  networks: Array<'thor' | 'maya'>
}

type TradingHalt = {
  isHalted: boolean
  chains: string[]
  details: HaltDetail[]
}

const chainName = (chain: string) => (Object.values(Chain).includes(chain as Chain) ? chainLabel(chain as Chain) : chain)

// A chain is paused when every network that lists it says so, either in mimir (HALTETHTRADING and the
// other HALT flags) or on that network's inbound address. A quote that comes back "trading is halted"
// still raises the banner when the flags have not named a chain yet.
export const useTradingHalt = (): TradingHalt => {
  const assetFrom = useAssetFrom()
  const assetTo = useAssetTo()
  const { rows } = useChainStatus()
  const { mimir } = useMimir()
  const { error } = useQuote()

  return useMemo(() => {
    const details = [assetFrom, assetTo]
      .filter(asset => asset !== undefined)
      .map(asset => {
        const code = assetSourceChain(asset).toUpperCase()
        const row = rows.find(item => item.chain === code)
        if (!row) return undefined
        const listed = [row.thor, row.maya].filter(flag => flag !== 'absent')
        const networks = pausedNetworks(row)
        const signing = (mimir?.[`HALTSIGNING${code}`] ?? 0) > 0 || (mimir?.HALTSIGNING ?? 0) > 0
        if (signing && !networks.includes('thor')) networks.push('thor')
        if ((listed.length === 0 || networks.length !== listed.length) && !signing) return undefined
        return { chain: chainName(code), networks }
      })
      .filter((detail): detail is HaltDetail => detail !== undefined)

    const chains = [...new Set(details.map(detail => detail.chain))]
    return {
      isHalted: chains.length > 0 || !!(error && isTradingHaltedError(error.message)),
      chains,
      details
    }
  }, [assetFrom, assetTo, rows, error, mimir])
}
