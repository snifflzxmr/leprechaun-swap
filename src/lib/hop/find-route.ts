import { enabledPartners, partnerById, type Partner } from './partners'
import { bufferedBridgeAmount, chainRoute, directRoute, pickBestRoute, type LegQuote, type RouteQuote } from './router'
import { BRIDGE_TICKERS, quoteThor, THOR_ASSETS, thorInbound, thorMemo } from './thor'

const PARTNER_ETA = 20 * 60

export async function findHopRoute(from: string, to: string, amount: number): Promise<RouteQuote | null> {
  const source = from.toUpperCase()
  const target = to.toUpperCase()
  if (!source || !target || source === target || !(amount > 0)) return null

  const partners = enabledPartners()
  const routes: Array<RouteQuote | null> = []

  if (THOR_ASSETS[source] && THOR_ASSETS[target]) {
    const direct = await quoteThor(source, target, amount)
    if (direct) {
      routes.push(
        directRoute(
          { venue: 'THORCHAIN', from: source, to: target, amountIn: amount, amountOut: direct.amountOut, etaSeconds: direct.etaSeconds, float: false },
          'direct'
        )
      )
    }
  }

  const partnerDirect = await Promise.all(
    partners.filter(partner => partner.supports(source) && partner.supports(target)).map(partner => quotePartner(partner, source, target, amount))
  )
  routes.push(...partnerDirect)

  const bridges = BRIDGE_TICKERS.filter(ticker => ticker !== source && ticker !== target)
  const chained = await Promise.all(bridges.map(bridge => quoteChain(source, target, amount, bridge, partners)))
  routes.push(...chained.flat())

  return pickBestRoute(routes)
}

async function quotePartner(partner: Partner, from: string, to: string, amount: number): Promise<RouteQuote | null> {
  const amountOut = await partner.quote(from, to, amount)
  if (!(amountOut && amountOut > 0)) return null
  return directRoute(
    { venue: partner.id, from, to, amountIn: amount, amountOut, etaSeconds: PARTNER_ETA, float: true },
    'partner'
  )
}

async function quoteChain(from: string, to: string, amount: number, bridge: string, partners: Partner[]): Promise<Array<RouteQuote | null>> {
  const thor = await quoteThor(from, bridge, amount)
  if (!thor) return []
  const send = bufferedBridgeAmount(thor.amountOut, thor.slippageBps)
  if (!(send > 0)) return []
  const thorLeg: LegQuote = {
    venue: 'THORCHAIN',
    from,
    to: bridge,
    amountIn: amount,
    amountOut: thor.amountOut,
    etaSeconds: thor.etaSeconds,
    float: false
  }
  const quotes = await Promise.all(
    partners
      .filter(partner => partner.supports(bridge) && partner.supports(to))
      .map(async partner => {
        const amountOut = await partner.quote(bridge, to, send)
        if (!(amountOut && amountOut > 0)) return null
        const partnerLeg: LegQuote = {
          venue: partner.id,
          from: bridge,
          to,
          amountIn: send,
          amountOut,
          etaSeconds: PARTNER_ETA,
          float: true
        }
        return chainRoute(thorLeg, partnerLeg)
      })
  )
  return quotes
}

export async function openChainOrder(input: {
  from: string
  to: string
  amount: number
  bridge: string
  partner: string
  payout: string
  refund?: string
}): Promise<{ depositAddress: string; memo: string; chain: string; partnerId: string; partnerName: string; expectedOut: number } | null> {
  const adapter = partnerById(input.partner)
  if (!adapter) return null
  const thor = await quoteThor(input.from, input.bridge, input.amount)
  if (!thor) return null
  const send = bufferedBridgeAmount(thor.amountOut, thor.slippageBps)
  if (!(send > 0)) return null
  const order = await adapter.createOrder({
    from: input.bridge,
    to: input.to,
    amount: send,
    payout: input.payout,
    refund: input.refund
  })
  if (!order || order.extraId) return null
  const memo = thorMemo(input.bridge, order.depositAddress, send)
  const chain = input.from.toUpperCase() === 'RUNE' ? 'THOR' : input.from.toUpperCase()
  const depositAddress = await thorInbound(chain === 'THOR' ? 'RUNE' : chain)
  if (!memo || !depositAddress) return null
  return { depositAddress, memo, chain, partnerId: order.id, partnerName: adapter.name, expectedOut: order.amountOut }
}
