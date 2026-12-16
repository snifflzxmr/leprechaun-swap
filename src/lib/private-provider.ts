import { ProviderName } from '@tcswap/helpers'
import { AppConfig } from '@/config'

// The private tab's route marker. The name of the exchange that fills an order
// comes from the kyc.rip response and is never this constant.
export const PRIVATE_PROVIDER = AppConfig.privateProvider as ProviderName

export const isPrivateProvider = (provider?: string) => provider === PRIVATE_PROVIDER

export type PrivateRouteInfo = {
  engine: string
  provider: string
  kyc: 'A'
  logPolicy: 'A'
  tradeId?: string
  // Stays in the browser with the order. Required to read the order back.
  secret?: string
  etaMinutes?: number
}

export const privateMeta = (quote?: { meta?: object | null } | null): PrivateRouteInfo | undefined => {
  const meta = quote?.meta as { private?: PrivateRouteInfo } | null | undefined
  return meta?.private
}
