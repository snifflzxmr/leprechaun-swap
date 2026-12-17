'use client'

import { useEffect, useState } from 'react'
import { Chain } from '@tcswap/core'
import { ALL_CHAINS } from '@/components/connect-wallet/chains'
import { foreignChain } from '@/lib/address-safety'
import { isValidMoneroAddress } from '@/lib/monero-address'
import { isValidZanoAddress } from '@/lib/zano-address'

// EVM chains share one address shape. A match on any of them, when the field is not one of them, is reported as EVM.
const EVM_CHAINS: Chain[] = [Chain.Arbitrum, Chain.Avalanche, Chain.Base, Chain.BinanceSmartChain, Chain.Ethereum]

/**
 * Local-only check for an address that belongs to a different chain.
 * The SDK validator and the Monero checksum run in the browser. This does not fetch anything.
 */
export function useForeignChain(address: string, chain: string): string | null {
  const value = address.trim()
  const key = `${chain}:${value}`
  const [checked, setChecked] = useState<{ key: string; foreign: string | null }>({ key: '', foreign: null })

  useEffect(() => {
    if (value.length < 8) return

    let cancelled = false
    const finish = (foreign: string | null) => {
      if (!cancelled) setChecked({ key, foreign })
    }

    const run = async () => {
      const matches: string[] = []
      if (isValidMoneroAddress(value)) matches.push('XMR')
      if (isValidZanoAddress(value)) matches.push('ZANO')
      // The chain toolbox prints invalid attempts. Silence that while probing; the address stays in the browser.
      const log = console.error
      console.error = () => {}
      try {
        const { getAddressValidator } = await import('@tcswap/toolboxes')
        const validate = await getAddressValidator()
        for (const candidate of ALL_CHAINS) {
          try {
            if (validate({ address: value, chain: candidate })) matches.push(candidate)
          } catch {
            // A chain that rejects the shape is simply not a match.
          }
        }
      } catch {
        // Validator failed to load. Leave the field on the generic invalid message.
      } finally {
        console.error = log
      }
      finish(foreignChain(matches, chain, EVM_CHAINS))
    }

    const timer = setTimeout(() => void run(), 250)
    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [key, value, chain])

  if (value.length < 8 || checked.key !== key) return null
  return checked.foreign
}
