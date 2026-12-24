import { Chain } from '@tcswap/core'
import { isValidChainAddress, mayaRejectsTaproot } from './nojs/address.ts'
import { chainOfIdentifier } from './chain-status.ts'
import type { HopProtocol } from './routed-swap.ts'

export type AddressProblem = 'missing' | 'invalid' | 'taproot'

export function chainFromAssetId(assetId: string): Chain {
  return chainOfIdentifier(assetId) as Chain
}

export function validateRoutedAddress(
  address: string,
  assetId: string,
  options?: { protocol?: HopProtocol }
): AddressProblem | undefined {
  const value = address.trim()
  if (!value) return 'missing'
  const chain = chainFromAssetId(assetId)
  if (options?.protocol === 'maya' && mayaRejectsTaproot('MAYACHAIN', chain, value)) return 'taproot'
  if (!isValidChainAddress(chain, value)) return 'invalid'
  return undefined
}

export function validateRoutedAddresses(input: {
  intermediateAddress: string
  destinationAddress: string
  bridgeAsset: string
  buyAsset: string
  hop2Protocol: HopProtocol
  extraIntermediates?: { address: string; asset: string; protocol?: HopProtocol }[]
}): { intermediate?: AddressProblem; destination?: AddressProblem; extras?: AddressProblem[] } {
  const intermediate = validateRoutedAddress(input.intermediateAddress, input.bridgeAsset, {
    protocol: input.hop2Protocol === 'maya' ? 'maya' : undefined
  })
  const destination = validateRoutedAddress(input.destinationAddress, input.buyAsset, {
    protocol: input.hop2Protocol === 'maya' ? 'maya' : undefined
  })
  const extras = (input.extraIntermediates ?? []).map(item =>
    validateRoutedAddress(item.address, item.asset, { protocol: item.protocol === 'maya' ? 'maya' : undefined })
  )
  return {
    ...(intermediate ? { intermediate } : {}),
    ...(destination ? { destination } : {}),
    ...(extras.some(Boolean) ? { extras: extras.map(item => item ?? 'missing') } : {})
  }
}

export function addressProblemMessage(problem: AddressProblem, ticker: string): string {
  if (problem === 'missing') return `Enter a ${ticker} address.`
  if (problem === 'taproot') return 'Maya Protocol does not support Taproot addresses.'
  return `Enter a valid ${ticker} address.`
}
