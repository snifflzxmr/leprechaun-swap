// Partner exchanges. A keyed adapter stays off until its env var is set.
// WizardSwap's key is optional: the public API works without one, and the key
// only adds their affiliate share. Nothing here is written to a log.

import type { HopVenue } from './router'

export type PartnerOrder = {
  id: string
  depositAddress: string
  extraId?: string
  amountOut: number
}

export type PartnerStatus = 'waiting' | 'seen' | 'swapping' | 'sending' | 'done' | 'failed' | 'refunded'

export interface Partner {
  id: HopVenue
  name: string
  enabled(): boolean
  supports(ticker: string): boolean
  quote(from: string, to: string, amount: number): Promise<number | null>
  createOrder(input: { from: string; to: string; amount: number; payout: string; refund?: string }): Promise<PartnerOrder | null>
  status(id: string): Promise<PartnerStatus | null>
}

const WIZARD_COINS = ['btc', 'xmr', 'eth', 'ltc', 'bch', 'doge', 'dash', 'zec', 'firo', 'part', 'pivx', 'zano']

function env(name: string): string | undefined {
  const value = process.env[name]?.trim()
  return value ? value : undefined
}

async function readJson(url: string, init?: RequestInit): Promise<unknown | null> {
  try {
    const res = await fetch(url, {
      ...init,
      headers: { accept: 'application/json', 'user-agent': 'LeprechaunSwap/hop', ...(init?.headers as Record<string, string> | undefined) },
      cache: 'no-store',
      redirect: 'manual',
      referrerPolicy: 'no-referrer',
      signal: AbortSignal.timeout(8000)
    })
    if (!res.ok) return null
    const text = (await res.text()).trim()
    if (!text) return null
    return JSON.parse(text) as unknown
  } catch {
    return null
  }
}

function record(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null
  return value as Record<string, unknown>
}

function positive(value: unknown): number | null {
  const parsed = typeof value === 'number' ? value : typeof value === 'string' && /^[0-9]+(\.[0-9]+)?$/.test(value.trim()) ? Number(value) : NaN
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null
}

function mapStatus(value: unknown): PartnerStatus {
  const text = String(value || '').toLowerCase()
  if (text.includes('refund')) return 'refunded'
  if (text.includes('fail') || text.includes('expired') || text.includes('overdue')) return 'failed'
  if (text.includes('finish') || text.includes('complete') || text.includes('success')) return 'done'
  if (text.includes('send') || text.includes('payout')) return 'sending'
  if (text.includes('exchang') || text.includes('confirm')) return 'swapping'
  if (text.includes('verif') || text.includes('seen')) return 'seen'
  return 'waiting'
}

const wizard: Partner = {
  id: 'WIZARDSWAP',
  name: 'WizardSwap',
  enabled: () => true,
  supports: ticker => WIZARD_COINS.includes(ticker.toLowerCase()),
  async quote(from, to, amount) {
    const body = await readJson('https://www.wizardswap.io/api/estimate', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        currency_from: from.toLowerCase(),
        currency_to: to.toLowerCase(),
        amount_from: amount.toFixed(8),
        ...(env('WIZARDSWAP_API_KEY') ? { api_key: env('WIZARDSWAP_API_KEY') } : {})
      })
    })
    return positive(record(body)?.estimated_amount ?? record(body)?.amount_to)
  },
  async createOrder(input) {
    const body = await readJson('https://www.wizardswap.io/api/exchange', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        currency_from: input.from.toLowerCase(),
        currency_to: input.to.toLowerCase(),
        address_to: input.payout,
        amount_from: input.amount.toFixed(8),
        ...(input.refund ? { refund_address: input.refund } : {}),
        ...(env('WIZARDSWAP_API_KEY') ? { api_key: env('WIZARDSWAP_API_KEY') } : {})
      })
    })
    const row = record(body)
    const id = typeof row?.id === 'string' ? row.id : ''
    const depositAddress = typeof row?.address_from === 'string' ? row.address_from : ''
    const amountOut = positive(row?.amount_to) ?? input.amount
    if (!id || !depositAddress) return null
    const extra = typeof row?.extra_id_from === 'string' && row.extra_id_from ? row.extra_id_from : undefined
    return { id, depositAddress, extraId: extra, amountOut }
  },
  async status(id) {
    const body = await readJson('https://www.wizardswap.io/api/exchange', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ id, ...(env('WIZARDSWAP_API_KEY') ? { api_key: env('WIZARDSWAP_API_KEY') } : {}) })
    })
    const row = record(body)
    if (!row || typeof row.status !== 'string') return null
    return mapStatus(row.status)
  }
}

function keyed(
  id: HopVenue,
  name: string,
  keyName: string,
  coins: string[],
  calls: {
    quote: (key: string, from: string, to: string, amount: number) => Promise<number | null>
    createOrder: (key: string, input: { from: string; to: string; amount: number; payout: string; refund?: string }) => Promise<PartnerOrder | null>
    status: (key: string, id: string) => Promise<PartnerStatus | null>
  }
): Partner {
  return {
    id,
    name,
    enabled: () => Boolean(env(keyName)),
    supports: ticker => coins.includes(ticker.toLowerCase()),
    quote: (from, to, amount) => {
      const key = env(keyName)
      return key ? calls.quote(key, from, to, amount) : Promise.resolve(null)
    },
    createOrder: input => {
      const key = env(keyName)
      return key ? calls.createOrder(key, input) : Promise.resolve(null)
    },
    status: orderId => {
      const key = env(keyName)
      return key ? calls.status(key, orderId) : Promise.resolve(null)
    }
  }
}

const changenow = keyed('CHANGENOW', 'ChangeNOW', 'CHANGENOW_API_KEY', ['btc', 'eth', 'ltc', 'xmr', 'usdt', 'rune'], {
  async quote(key, from, to, amount) {
    const url = `https://api.changenow.io/v2/exchange/estimated-amount?fromCurrency=${from.toLowerCase()}&toCurrency=${to.toLowerCase()}&fromAmount=${amount}&fromNetwork=${from.toLowerCase()}&toNetwork=${to.toLowerCase()}`
    const body = await readJson(url, { headers: { 'x-changenow-api-key': key } })
    return positive(record(body)?.toAmount)
  },
  async createOrder(key, input) {
    const body = await readJson('https://api.changenow.io/v2/exchange', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-changenow-api-key': key },
      body: JSON.stringify({
        fromCurrency: input.from.toLowerCase(),
        toCurrency: input.to.toLowerCase(),
        fromNetwork: input.from.toLowerCase(),
        toNetwork: input.to.toLowerCase(),
        fromAmount: input.amount,
        address: input.payout,
        ...(input.refund ? { refundAddress: input.refund } : {}),
        flow: 'standard'
      })
    })
    const row = record(body)
    const id = typeof row?.id === 'string' ? row.id : ''
    const depositAddress = typeof row?.payinAddress === 'string' ? row.payinAddress : ''
    if (!id || !depositAddress) return null
    return { id, depositAddress, amountOut: positive(row?.toAmount) ?? input.amount }
  },
  async status(key, id) {
    const body = await readJson(`https://api.changenow.io/v2/exchange/by-id?id=${encodeURIComponent(id)}`, { headers: { 'x-changenow-api-key': key } })
    return mapStatus(record(body)?.status)
  }
})

const exolix = keyed('EXOLIX', 'Exolix', 'EXOLIX_API_KEY', ['btc', 'eth', 'ltc', 'xmr', 'usdt'], {
  async quote(key, from, to, amount) {
    const body = await readJson(`https://exolix.com/api/v2/rate?coinFrom=${from.toUpperCase()}&coinTo=${to.toUpperCase()}&amount=${amount}`, {
      headers: { authorization: key }
    })
    return positive(record(body)?.toAmount)
  },
  async createOrder(key, input) {
    const body = await readJson('https://exolix.com/api/v2/transactions', {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: key },
      body: JSON.stringify({
        coinFrom: input.from.toUpperCase(),
        coinTo: input.to.toUpperCase(),
        amount: input.amount,
        withdrawalAddress: input.payout,
        ...(input.refund ? { refundAddress: input.refund } : {})
      })
    })
    const row = record(body)
    const id = typeof row?.id === 'string' ? row.id : ''
    const depositAddress = typeof row?.depositAddress === 'string' ? row.depositAddress : ''
    if (!id || !depositAddress) return null
    return { id, depositAddress, amountOut: positive(row?.amountTo) ?? input.amount }
  },
  async status(key, id) {
    const body = await readJson(`https://exolix.com/api/v2/transactions/${encodeURIComponent(id)}`, { headers: { authorization: key } })
    return mapStatus(record(body)?.status)
  }
})

const simpleswap = keyed('SIMPLESWAP', 'SimpleSwap', 'SIMPLESWAP_API_KEY', ['btc', 'eth', 'ltc', 'xmr', 'firo'], {
  async quote(key, from, to, amount) {
    const body = await readJson(
      `https://api.simpleswap.io/get_estimated?api_key=${encodeURIComponent(key)}&fixed=false&currency_from=${from.toLowerCase()}&currency_to=${to.toLowerCase()}&amount=${amount}`
    )
    return positive(body)
  },
  async createOrder(key, input) {
    const body = await readJson(`https://api.simpleswap.io/create_exchange?api_key=${encodeURIComponent(key)}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        fixed: false,
        currency_from: input.from.toLowerCase(),
        currency_to: input.to.toLowerCase(),
        amount: input.amount,
        address_to: input.payout,
        ...(input.refund ? { user_refund_address: input.refund } : {})
      })
    })
    const row = record(body)
    const id = typeof row?.id === 'string' ? row.id : ''
    const depositAddress = typeof row?.address_from === 'string' ? row.address_from : ''
    if (!id || !depositAddress) return null
    return { id, depositAddress, amountOut: positive(row?.amount_to) ?? input.amount }
  },
  async status(key, id) {
    const body = await readJson(`https://api.simpleswap.io/get_exchange?api_key=${encodeURIComponent(key)}&id=${encodeURIComponent(id)}`)
    return mapStatus(record(body)?.status)
  }
})

const stealthex = keyed('STEALTHEX', 'StealthEX', 'STEALTHEX_API_KEY', ['btc', 'eth', 'ltc', 'xmr', 'firo'], {
  async quote(key, from, to, amount) {
    const body = await readJson('https://api.stealthex.io/v2/estimate', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ currency_from: from.toLowerCase(), currency_to: to.toLowerCase(), amount, api_key: key, fixed: false })
    })
    return positive(record(body)?.estimated_amount)
  },
  async createOrder(key, input) {
    const body = await readJson('https://api.stealthex.io/v2/exchange', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        currency_from: input.from.toLowerCase(),
        currency_to: input.to.toLowerCase(),
        amount: input.amount,
        address: input.payout,
        ...(input.refund ? { refund_address: input.refund } : {}),
        api_key: key,
        fixed: false
      })
    })
    const row = record(body)
    const id = typeof row?.id === 'string' ? row.id : ''
    const depositAddress = typeof row?.address_from === 'string' ? row.address_from : ''
    if (!id || !depositAddress) return null
    return { id, depositAddress, amountOut: positive(row?.amount_to) ?? input.amount }
  },
  async status(key, id) {
    const body = await readJson(`https://api.stealthex.io/v2/exchange/${encodeURIComponent(id)}?api_key=${encodeURIComponent(key)}`)
    return mapStatus(record(body)?.status)
  }
})

const trocador = keyed('TROCADOR', 'Trocador', 'TROCADOR_API_KEY', ['btc', 'eth', 'ltc', 'xmr', 'firo', 'rune'], {
  async quote(key, from, to, amount) {
    const url = `https://api.trocador.app/new_rate?ticker_from=${from.toLowerCase()}&ticker_to=${to.toLowerCase()}&network_from=Mainnet&network_to=Mainnet&amount_from=${amount}&payment=False`
    const body = await readJson(url, { headers: { 'API-Key': key } })
    return positive(record(body)?.amount_to)
  },
  async createOrder(key, input) {
    const url =
      `https://api.trocador.app/new_trade?ticker_from=${input.from.toLowerCase()}&ticker_to=${input.to.toLowerCase()}` +
      `&network_from=Mainnet&network_to=Mainnet&amount_from=${input.amount}&payment=False` +
      `&address=${encodeURIComponent(input.payout)}` +
      (input.refund ? `&refund=${encodeURIComponent(input.refund)}` : '')
    const body = await readJson(url, { headers: { 'API-Key': key } })
    const row = record(body)
    const id = typeof row?.trade_id === 'string' ? row.trade_id : ''
    const depositAddress = typeof row?.address_provider === 'string' ? row.address_provider : ''
    if (!id || !depositAddress) return null
    return { id, depositAddress, amountOut: positive(row?.amount_to) ?? input.amount }
  },
  async status(key, id) {
    const body = await readJson(`https://api.trocador.app/trade?id=${encodeURIComponent(id)}`, { headers: { 'API-Key': key } })
    return mapStatus(record(body)?.status)
  }
})

const sideshift: Partner = {
  id: 'SIDESHIFT',
  name: 'SideShift',
  enabled: () => Boolean(env('SIDESHIFT_SECRET') && env('SIDESHIFT_AFFILIATE_ID')),
  supports: ticker => ['btc', 'eth', 'ltc', 'usdt', 'xmr'].includes(ticker.toLowerCase()),
  async quote(from, to, amount) {
    const secret = env('SIDESHIFT_SECRET')
    const affiliateId = env('SIDESHIFT_AFFILIATE_ID')
    if (!secret || !affiliateId) return null
    const body = await readJson('https://sideshift.ai/api/v2/quotes', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-sideshift-secret': secret },
      body: JSON.stringify({
        affiliateId,
        depositCoin: from.toUpperCase(),
        settleCoin: to.toUpperCase(),
        depositAmount: amount.toString()
      })
    })
    return positive(record(body)?.settleAmount)
  },
  async createOrder(input) {
    const secret = env('SIDESHIFT_SECRET')
    const affiliateId = env('SIDESHIFT_AFFILIATE_ID')
    if (!secret || !affiliateId) return null
    const body = await readJson('https://sideshift.ai/api/v2/shifts/variable', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-sideshift-secret': secret },
      body: JSON.stringify({
        affiliateId,
        settleAddress: input.payout,
        depositCoin: input.from.toUpperCase(),
        settleCoin: input.to.toUpperCase(),
        ...(input.refund ? { refundAddress: input.refund } : {})
      })
    })
    const row = record(body)
    const id = typeof row?.id === 'string' ? row.id : ''
    const depositAddress = typeof row?.depositAddress === 'string' ? row.depositAddress : ''
    if (!id || !depositAddress) return null
    return { id, depositAddress, amountOut: positive(row?.settleAmount) ?? input.amount }
  },
  async status(id) {
    const secret = env('SIDESHIFT_SECRET')
    if (!secret) return null
    const body = await readJson(`https://sideshift.ai/api/v2/shifts/${encodeURIComponent(id)}`, { headers: { 'x-sideshift-secret': secret } })
    return mapStatus(record(body)?.status)
  }
}

export const PARTNERS: Partner[] = [wizard, sideshift, changenow, exolix, simpleswap, stealthex, trocador]

export function enabledPartners(): Partner[] {
  return PARTNERS.filter(partner => partner.enabled())
}

export function partnerById(id: string): Partner | undefined {
  return enabledPartners().find(partner => partner.id === id)
}
