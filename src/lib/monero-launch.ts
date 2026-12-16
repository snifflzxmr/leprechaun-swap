import { AppConfig } from '@/config'
import { upstreamFetch } from '@/lib/upstream'
import { isXmrAssetId, readXmrFlag, readXmrPool, xmrSwapsOffered } from '@/lib/xmr'
import { XMR_PRIVATE_BADGE, XMR_PRIVATE_CARD_NOTE, XMR_PRIVATE_HREF, XMR_PRIVATE_NOTE } from '@/lib/xmr-private'

// Same THORNode base as src/lib/xmr-availability.ts. Pool status, inbound halt,
// and HALTCHURNING are read here. The decision that trading is on is
// xmrSwapsOffered, the gate from the XMR swap work, not a second copy of it.
const THORNODE = 'https://gateway.liquify.com/chain/thorchain_api/thorchain'

// GitLab release 3.21.1, recorded at 03:42 UTC on 3 November 2026.
// The release ships the Monero code. It is not a trading start date.
export const CODE_VERSION = 'v3.21.1'
export const CODE_SHIPPED_AT = '2026-11-03T03:42:00.000Z'
const TTL_MS = 60_000

export type StageId = 'code' | 'churn' | 'vault' | 'staged' | 'live'
export type StageState = 'done' | 'current' | 'waiting' | 'unknown'
export type LaunchBlocker = 'unavailable' | 'live' | 'churn' | 'vault' | 'pool' | 'staged' | 'halted' | 'flag' | 'waiting'
export type PoolWord = 'none' | 'staged' | 'available' | 'suspended' | 'bootstrap' | 'other'
export type CardTheme = 'forest' | 'plasma'

export type LaunchStage = {
  id: StageId
  state: StageState
  title: string
  detail: string
}

export type LaunchCta = { href: string; label: string }

export type PrivateOffer = { href: string; label: string; note: string }

export type LaunchReport = {
  ok: boolean
  live: boolean
  checkedAt: string
  checkedLabel: string
  daysSinceShipped: number
  daysLabel: string
  daysNote: string
  shippedLabel: string
  stamp: string
  eyebrow: string
  badge: 'Soon' | 'Live' | null
  headline: string
  lede: string
  stages: LaunchStage[]
  ctas: LaunchCta[]
  /** Set while native trading is off. The Private tab can still swap XMR. */
  privateOffer: PrivateOffer | null
}

export type MoneroCardModel = {
  theme: CardTheme
  kicker: string
  headline: string
  detail: string
  days: string
  checked: string
  note: string
  pips: StageState[]
  pipLabels: string[]
  foot: string
  stamp: string
}

const ORDER: StageId[] = ['code', 'churn', 'vault', 'staged', 'live']

const STAMP_RE =
  /^(?:unavailable|live|(?:code|churn|vault|staged)(?:\.(?:code|churn|vault|staged)){0,3}-(?:churn|vault|pool|staged|halted|flag|waiting))$/

type Facts = {
  churnPaused: boolean
  hasVault: boolean
  pool: PoolWord
  halted: boolean
  flag: boolean
  live: boolean
}

const QUIET: Facts = { churnPaused: false, hasVault: false, pool: 'none', halted: false, flag: false, live: false }

export function formatCheckedUtc(iso: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return 'unknown'
  return `${date.toISOString().replace('T', ' ').slice(0, 16)} UTC`
}

export function daysSinceShipped(now: number): number {
  const shipped = Date.parse(CODE_SHIPPED_AT)
  if (!Number.isFinite(now) || !Number.isFinite(shipped)) return 0
  return Math.max(0, Math.floor((now - shipped) / 86_400_000))
}

export function stageStateLabel(state: StageState): string {
  if (state === 'done') return 'Done'
  if (state === 'current') return 'Now'
  if (state === 'waiting') return 'Waiting'
  return 'Not checked'
}

export function safeLaunchStamp(value: string | null | undefined): string | null {
  if (!value || !STAMP_RE.test(value)) return null
  return value
}

export function moneroOrigin(hostHeader: string | null, protoHeader: string | null): string {
  const host = (hostHeader ?? '').split(',')[0]?.trim().toLowerCase() ?? ''
  const name = host.split(':')[0] ?? ''
  const proto = (protoHeader ?? 'https').split(',')[0]?.trim()
  const allowed =
    name === 'www.leprechaunswap.io' ||
    name === 'leprechaunswap.io' ||
    name === 'localhost' ||
    name === '127.0.0.1' ||
    name.endsWith('.leprechaunswap.io') ||
    name.endsWith('.vercel.app')
  if (!allowed || !host) return AppConfig.baseUrl
  return `${proto === 'http' ? 'http' : 'https'}://${host}`
}

/** A URL X has not cached. The bare /monero address stays out of share text. */
export function launchShareUrl(origin: string, stamp: string): string {
  const base = origin.replace(/\/$/, '')
  const safe = safeLaunchStamp(stamp)
  if (!safe) return `${base}/monero`
  return `${base}/monero?${new URLSearchParams({ s: safe }).toString()}`
}

export function launchCardPath(origin: string, stamp: string, theme: CardTheme = 'forest'): string {
  const params = new URLSearchParams({ theme, v: safeLaunchStamp(stamp) ?? 'unavailable' })
  return `${origin.replace(/\/$/, '')}/monero/card?${params.toString()}`
}

export function parseCardTheme(value: string | null | undefined): CardTheme {
  return value === 'plasma' ? 'plasma' : 'forest'
}

export function launchShareText(report: LaunchReport, pageUrl: string): string {
  return [report.headline, report.lede, report.daysLabel, report.daysNote, pageUrl].join('\n')
}

export function launchIntentUrl(text: string): string {
  const url = new URL('https://x.com/intent/post')
  url.searchParams.set('text', text)
  return url.toString()
}

export function launchCtas(live: boolean): LaunchCta[] {
  if (!live) return []
  return [
    { href: '/sell-XMR-buy-BTC', label: 'Swap XMR' },
    { href: '/sell-BTC-buy-XMR', label: 'Receive XMR' }
  ]
}

function asRows(body: unknown): Record<string, unknown>[] | null {
  if (body == null) return null
  const list = Array.isArray(body)
    ? body
    : body && typeof body === 'object' && Array.isArray((body as { pools?: unknown }).pools)
      ? (body as { pools: unknown[] }).pools
      : null
  if (!list) return null
  return list.filter((row): row is Record<string, unknown> => !!row && typeof row === 'object')
}

function asMimir(body: unknown): Record<string, number> | null {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return null
  const out: Record<string, number> = {}
  for (const [key, value] of Object.entries(body)) {
    const n = typeof value === 'number' ? value : typeof value === 'string' ? Number(value) : NaN
    if (Number.isFinite(n)) out[key] = n
  }
  return out
}

function poolWord(status: string | null): PoolWord {
  if (!status) return 'none'
  if (status === 'staged' || status === 'available' || status === 'suspended' || status === 'bootstrap') return status
  return 'other'
}

function churnPaused(mimir: Record<string, number>): boolean {
  const value = mimir.HALTCHURNING
  return typeof value === 'number' && Number.isFinite(value) && value !== 0
}

function stageTitle(id: StageId, state: StageState): string {
  if (id === 'code') return 'Code shipped'
  if (id === 'churn') return 'Node churning resumed'
  if (id === 'vault') return 'XMR vault keys generated'
  if (id === 'staged') return 'Test pool'
  return state === 'done' ? 'Trading is live' : 'Trading opens'
}

function stageDetail(id: StageId, state: StageState, facts: Facts): string {
  if (id === 'code') return `THORChain ${CODE_VERSION} includes the Monero work. Shipping the code does not turn trading on.`
  if (state === 'unknown') return 'Not checked.'
  if (id === 'churn') {
    return facts.churnPaused
      ? 'Churning stays paused while mimir HALTCHURNING is set to a nonzero value.'
      : 'Mimir HALTCHURNING is clear, so node rotation can run.'
  }
  if (id === 'vault') {
    return facts.hasVault ? 'XMR is listed in THORChain inbound addresses.' : 'XMR is not in the inbound address list yet.'
  }
  if (id === 'staged') {
    if (facts.pool === 'available') return 'The XMR.XMR pool is Available, past the Staged test.'
    if (facts.pool === 'staged') return 'The XMR.XMR pool status is Staged.'
    if (facts.pool === 'suspended') return 'The XMR.XMR pool status is Suspended.'
    if (facts.pool === 'bootstrap') return 'The XMR.XMR pool status is Bootstrap.'
    if (facts.pool === 'other') return 'An XMR.XMR pool is listed, and its status is not Staged or Available.'
    return 'No XMR.XMR pool is listed yet.'
  }
  if (facts.live) return 'The pool is Available, inbound is not halted, and this site has enabled swaps.'
  if (facts.pool === 'available' && facts.halted) return 'The pool is Available, and XMR inbound is halted.'
  if (facts.pool === 'available' && !facts.flag) return 'The pool is Available and inbound is not halted. This site has not enabled swaps.'
  return 'Trading opens only when the pool is Available, inbound is not halted, and this site has enabled swaps.'
}

function blockerFor(ok: boolean, facts: Facts): LaunchBlocker {
  if (!ok) return 'unavailable'
  if (facts.live) return 'live'
  if (facts.churnPaused) return 'churn'
  if (!facts.hasVault) return 'vault'
  if (facts.pool !== 'staged' && facts.pool !== 'available') return 'pool'
  if (facts.pool === 'staged') return 'staged'
  if (facts.halted) return 'halted'
  if (!facts.flag) return 'flag'
  return 'waiting'
}

function stampFor(ok: boolean, facts: Facts, stages: LaunchStage[]): string {
  const blocker = blockerFor(ok, facts)
  if (blocker === 'unavailable') return 'unavailable'
  if (blocker === 'live') return 'live'
  const done = stages.filter(stage => stage.state === 'done' && stage.id !== 'live').map(stage => stage.id)
  return `${done.join('.') || 'code'}-${blocker}`
}

function buildStages(ok: boolean, facts: Facts): LaunchStage[] {
  if (!ok) {
    return ORDER.map((id, index) => {
      const state: StageState = index === 0 ? 'done' : 'unknown'
      return { id, state, title: stageTitle(id, state), detail: stageDetail(id, state, QUIET) }
    })
  }
  const met = [
    true,
    !facts.churnPaused,
    facts.hasVault,
    facts.pool === 'staged' || facts.pool === 'available',
    facts.live
  ]
  let gap = false
  return ORDER.map((id, index) => {
    let state: StageState
    if (met[index]) state = 'done'
    else if (!gap) {
      state = 'current'
      gap = true
    } else state = 'waiting'
    return { id, state, title: stageTitle(id, state), detail: stageDetail(id, state, facts) }
  })
}

function daysLabel(days: number): string {
  return `${days} ${days === 1 ? 'day' : 'days'} since the ${CODE_VERSION} code shipped`
}

export function assessMoneroLaunch(input: {
  mimir: unknown
  inbound: unknown
  pools: unknown
  now: number
  env?: Record<string, string | undefined>
}): LaunchReport {
  const mimir = asMimir(input.mimir)
  const inboundRows = asRows(input.inbound)
  const poolRows = asRows(input.pools)
  const ok = mimir != null && inboundRows != null && poolRows != null
  const flag = input.env ? readXmrFlag(input.env) : readXmrFlag()
  let facts: Facts = QUIET
  if (ok && mimir && inboundRows && poolRows) {
    const pools = poolRows.map(row => ({
      asset: typeof row.asset === 'string' ? row.asset : undefined,
      status: typeof row.status === 'string' ? row.status : undefined
    }))
    const inbound = inboundRows.map(row => ({
      chain: typeof row.chain === 'string' ? row.chain : undefined,
      halted: typeof row.halted === 'boolean' || typeof row.halted === 'string' ? row.halted : undefined
    }))
    const view = readXmrPool(pools, inbound, mimir)
    const xmr = poolRows.find(row => isXmrAssetId(typeof row.asset === 'string' ? row.asset : undefined))
    const rawStatus = typeof xmr?.status === 'string' ? xmr.status.toLowerCase() : null
    facts = {
      churnPaused: churnPaused(mimir),
      hasVault: inboundRows.some(row => typeof row.chain === 'string' && row.chain.toUpperCase() === 'XMR'),
      pool: poolWord(rawStatus),
      halted: view.halted,
      flag,
      live: xmrSwapsOffered(flag, view)
    }
  }
  const checkedAt = new Date(input.now).toISOString()
  const days = daysSinceShipped(input.now)
  const stages = buildStages(ok, facts)
  const live = facts.live
  return {
    ok,
    live,
    checkedAt,
    checkedLabel: `Last checked ${formatCheckedUtc(checkedAt)}`,
    daysSinceShipped: days,
    daysLabel: daysLabel(days),
    daysNote: 'This count is not a launch date.',
    shippedLabel: `THORChain ${CODE_VERSION} shipped ${formatCheckedUtc(CODE_SHIPPED_AT)}.`,
    stamp: stampFor(ok, facts, stages),
    eyebrow: 'Monero',
    badge: !ok ? null : live ? 'Live' : 'Soon',
    headline: !ok ? 'Status unavailable' : live ? 'Monero swaps are live' : 'Monero is not live yet',
    lede: !ok
      ? 'THORNode did not answer, so the steps after the shipped code are not shown. Nothing here is a guess, and there is no launch date.'
      : live
        ? 'The XMR pool is Available, inbound is not halted, and Leprechaun Swap has enabled Monero swaps.'
        : `THORChain shipped the Monero code in ${CODE_VERSION} and has not set a trading date. These steps are read from public THORNode data.`,
    stages,
    ctas: launchCtas(live),
    privateOffer: live ? null : { href: XMR_PRIVATE_HREF, label: XMR_PRIVATE_BADGE, note: XMR_PRIVATE_NOTE }
  }
}

export function moneroCardModel(report: LaunchReport, theme: CardTheme): MoneroCardModel {
  const current = report.stages.find(stage => stage.state === 'current')
  return {
    theme,
    kicker: 'MONERO',
    headline: !report.ok ? 'Status unavailable' : report.live ? 'Swaps are live' : 'Not live yet',
    detail: report.live ? 'Pool Available. Inbound is open.' : !report.ok ? 'THORNode did not answer.' : (current?.title ?? 'Steps still open'),
    days: report.daysLabel,
    checked: report.checkedLabel,
    note: report.live ? 'Trading is open on this site.' : XMR_PRIVATE_CARD_NOTE,
    pips: report.stages.map(stage => stage.state),
    pipLabels: ['Code', 'Churn', 'Vault', 'Pool', 'Open'],
    foot: 'leprechaunswap.io/monero',
    stamp: report.stamp
  }
}

export type ThorRead = (path: string) => Promise<unknown | null>

async function defaultRead(path: string): Promise<unknown | null> {
  const response = await upstreamFetch(`${THORNODE}${path}`, { signal: AbortSignal.timeout(8_000) }).catch(() => null)
  if (!response?.ok) return null
  return response.json().catch(() => null)
}

let cache: { at: number; report: LaunchReport } | null = null

export function clearMoneroLaunchCache(): void {
  cache = null
}

export async function loadMoneroLaunch(options?: {
  now?: number
  env?: Record<string, string | undefined>
  read?: ThorRead
  cache?: boolean
}): Promise<LaunchReport> {
  const now = options?.now ?? Date.now()
  const useCache = options?.cache ?? !options?.read
  if (useCache && cache && now - cache.at < TTL_MS && now >= cache.at) return cache.report
  const read = options?.read ?? defaultRead
  let mimir: unknown = null
  let inbound: unknown = null
  let pools: unknown = null
  try {
    ;[mimir, inbound, pools] = await Promise.all([read('/mimir'), read('/inbound_addresses'), read('/pools')])
  } catch {
    mimir = null
    inbound = null
    pools = null
  }
  const report = assessMoneroLaunch({ mimir, inbound, pools, now, env: options?.env })
  if (useCache) cache = { at: now, report }
  return report
}
