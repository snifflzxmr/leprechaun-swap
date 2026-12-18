import { AppConfig } from '@/config'
import { resolveBlockTimeMs } from '@/lib/block-time'
import { upstreamFetch } from '@/lib/upstream'
import { isXmrAssetId, readXmrFlag, readXmrPool, xmrSwapsOffered } from '@/lib/xmr'
import { XMR_PRIVATE_BADGE, XMR_PRIVATE_CARD_NOTE, XMR_PRIVATE_HREF, XMR_PRIVATE_NOTE } from '@/lib/xmr-private'
import {
  launchCardPath,
  launchIntentUrl,
  launchShareText,
  launchShareUrl,
  parseCardTheme,
  safeLaunchStamp,
  stageStateLabel,
  type CardTheme,
  type StageState
} from '@/lib/monero-stamp'

export {
  launchCardPath,
  launchIntentUrl,
  launchShareText,
  launchShareUrl,
  parseCardTheme,
  safeLaunchStamp,
  stageStateLabel,
  type CardTheme,
  type StageState
}

// Primary THORNode base, same host as src/lib/xmr-availability.ts. The
// Nine Realms host is only used when that read times out or returns an error.
const THORNODE = 'https://gateway.liquify.com/chain/thorchain_api/thorchain'
const THORNODE_FALLBACK = 'https://thornode.ninerealms.com/thorchain'

// GitLab release 3.21.1, recorded at 03:42 UTC on 3 November 2026.
// The release ships the Monero code. It is not a trading start date.
export const CODE_VERSION = 'v3.21.1'
export const CODE_SHIPPED_AT = '2026-11-03T03:42:00.000Z'
// v3.22 is the version that carries the XMR vault-keygen vote.
export const NODE_VERSION_FLOOR = '3.22.0'
const TTL_MS = 60_000

export type StageId = 'nodes' | 'vote' | 'vault' | 'scan' | 'pool'
export type LaunchBlocker = 'unavailable' | 'live' | StageId | 'halted' | 'flag' | 'waiting'
export type PoolWord = 'none' | 'staged' | 'available' | 'suspended' | 'bootstrap' | 'other'

export type StageMeter = { value: number; max: number; label: string }

export type LaunchStage = {
  id: StageId
  state: StageState
  title: string
  detail: string
  meter: StageMeter | null
}

export type LaunchCta = { href: string; label: string }
export type PrivateOffer = { href: string; label: string; note: string }

export type VersionCount = { version: string; count: number }

export type NodeReadiness = {
  state: 'ready' | 'unavailable'
  active: number | null
  ready: number | null
  percent: number | null
  floor: string
  versions: VersionCount[]
  unparsed: number | null
  scanning: number | null
  scanHeightMin: number | null
  scanHeightMax: number | null
}

export type VoteBucket = { value: number; count: number }

export type MimirGate = {
  key: string
  title: string
  kind: 'economic' | 'operational'
  explanation: string
  /** Null when the key is absent from a successful mimir read. */
  effective: number | null
  effectiveKnown: boolean
  statusLabel: string
  open: boolean | null
  votes: VoteBucket[]
  votesKnown: boolean
  /** Votes for the value that opens this gate. */
  toward: number | null
  required: number | null
  /** Votes whose signer is not an active node. Left out of `votes`. */
  inactiveVotes: number | null
  meter: StageMeter | null
}

export type KeygenVoter = {
  address: string
  version: string | null
  bondRune: string | null
}

export type ChurnView = {
  state: 'ready' | 'unavailable'
  paused: boolean | null
  migrating: boolean | null
  vaultReady: boolean | null
  activeVaultHasXmr: boolean | null
  currentHeight: number | null
  lastChurnHeight: number | null
  interval: number | null
  nextHeight: number | null
  /** Negative once the current height is past the next churn height. */
  blocksRemaining: number | null
  etaLabel: string | null
}

export type PoolView = {
  state: 'ready' | 'unavailable'
  listed: boolean | null
  status: string | null
  depthAsset: string | null
  depthRune: string | null
  inbound: 'unchecked' | 'absent' | 'listed'
  inboundAddress: string | null
  inboundHalted: boolean | null
}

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
  nodes: NodeReadiness
  gates: MimirGate[]
  voters: KeygenVoter[] | null
  churn: ChurnView
  pool: PoolView
  /** Sections whose THORNode read failed. Empty when every read returned. */
  missing: string[]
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

const ORDER: StageId[] = ['nodes', 'vote', 'vault', 'scan', 'pool']
const PIP_LABELS = ['Nodes', 'Vote', 'Vault', 'Scan', 'Pool']

type GateSpec = {
  key: string
  title: string
  explanation: string
  /** Value that opens the gate. Progress counts votes for this value. */
  opensAt: number
  /** Missing or negative stays shut. Used for the XMR scanner switch. */
  failClosed?: boolean
  /** A positive value is a halt height rather than a boolean. */
  height?: boolean
  /** Unset, or any value that is not positive, leaves the gate open. */
  clearWhenUnset?: boolean
  /** A key seen on this read that is not one of the named gates. */
  plain?: boolean
}

// Names and meanings from THORChain's mimir reference. ENABLEMONOVAULTKEYGEN
// is the economic key nodes are voting. HALTMONOVAULTKEYGEN is a separate
// halt-by-height and is unset on mainnet while that vote is open.
const GATES: GateSpec[] = [
  {
    key: 'ENABLEMONOVAULTKEYGEN',
    title: 'XMR vault keygen',
    opensAt: 1,
    explanation:
      'Economic mimir. A value of 1 lets Bifrost generate the XMR vault key on the next churn. It passes when at least two thirds of active nodes vote 1. Until then keygen stays off.'
  },
  {
    key: 'HALTMONOVAULTKEYGEN',
    title: 'Keygen halt',
    opensAt: 0,
    height: true,
    clearWhenUnset: true,
    explanation:
      'Operational halt. A positive value is a block height through which XMR vault keygen stays paused. Unset means this brake is not on.'
  },
  {
    key: 'HALTSCANNERXMR',
    title: 'XMR scanner',
    opensAt: 0,
    failClosed: true,
    explanation:
      'Bifrost scanner switch. 0 turns XMR block scanning on. Any positive value pauses it. A missing or negative value fails closed, so scanners stay off. This does not by itself set the chain halt.'
  },
  {
    key: 'HALTXMRCHAIN',
    title: 'XMR chain',
    opensAt: 0,
    clearWhenUnset: true,
    explanation: 'Pauses the XMR chain while set above 0. 0 lets observations and signing proceed. It does not by itself open swaps.'
  },
  {
    key: 'HALTXMRTRADING',
    title: 'XMR trading',
    opensAt: 0,
    clearWhenUnset: true,
    explanation: 'Pauses XMR swaps while set above 0. Unset means this gate is not pausing trading.'
  },
  {
    key: 'PAUSELPXMR',
    title: 'XMR liquidity',
    opensAt: 0,
    clearWhenUnset: true,
    explanation: 'Pauses XMR liquidity adds and removes while set above 0. Unset means this gate is not pausing liquidity.'
  }
]

type MimirState = { known: boolean; values: Record<string, number> }
type ActiveNode = { address: string; version: string | null; bond: string | null; scanHeight: number | null }

const EMPTY_NODES: NodeReadiness = {
  state: 'unavailable',
  active: null,
  ready: null,
  percent: null,
  floor: NODE_VERSION_FLOOR,
  versions: [],
  unparsed: null,
  scanning: null,
  scanHeightMin: null,
  scanHeightMax: null
}

const EMPTY_CHURN: ChurnView = {
  state: 'unavailable',
  paused: null,
  migrating: null,
  vaultReady: null,
  activeVaultHasXmr: null,
  currentHeight: null,
  lastChurnHeight: null,
  interval: null,
  nextHeight: null,
  blocksRemaining: null,
  etaLabel: null
}

const EMPTY_POOL: PoolView = {
  state: 'unavailable',
  listed: null,
  status: null,
  depthAsset: null,
  depthRune: null,
  inbound: 'unchecked',
  inboundAddress: null,
  inboundHalted: null
}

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

export function formatCount(value: number): string {
  return new Intl.NumberFormat('en-US').format(value)
}

/** Smallest vote count that passes NodeMimirs.ValueOfEconomic: 3*votes >= 2*active. */
export function economicVotesRequired(active: number): number | null {
  if (!Number.isSafeInteger(active) || active <= 0) return null
  return Math.ceil((2 * active) / 3)
}

export function versionAtLeast(value: string, floor = NODE_VERSION_FLOOR): boolean {
  const left = parseVersion(value)
  const right = parseVersion(floor)
  if (!left || !right) return false
  for (let index = 0; index < 3; index += 1) {
    if (left[index] !== right[index]) return left[index] > right[index]
  }
  return true
}

export function shortThorAddress(address: string): string | null {
  if (!/^thor1[0-9a-z]{20,80}$/.test(address)) return null
  return `${address.slice(0, 10)}…${address.slice(-4)}`
}

export function formatRune(raw: string): string | null {
  if (!/^\d{1,40}$/.test(raw)) return null
  const whole = raw.length > 8 ? raw.slice(0, -8) : '0'
  const normalized = whole.replace(/^0+/, '') || '0'
  return normalized.replace(/\B(?=(\d{3})+(?!\d))/g, ',')
}

export function formatBaseAmount(raw: string): string | null {
  if (!/^\d{1,40}$/.test(raw)) return null
  const whole = raw.length > 8 ? raw.slice(0, -8) : '0'
  const frac = (raw.length > 8 ? raw.slice(-8) : raw.padStart(8, '0')).slice(0, 4).replace(/0+$/, '')
  const normalized = whole.replace(/^0+/, '') || '0'
  const withCommas = normalized.replace(/\B(?=(\d{3})+(?!\d))/g, ',')
  return frac ? `${withCommas}.${frac}` : withCommas
}

export function formatRemaining(ms: number): string | null {
  if (!Number.isSafeInteger(ms) || ms <= 0) return null
  const minutes = Math.floor(ms / 60_000)
  if (minutes < 1) return 'under a minute'
  const days = Math.floor(minutes / (60 * 24))
  const hours = Math.floor((minutes % (60 * 24)) / 60)
  const rest = minutes % 60
  if (days > 0) return `${days}d ${hours}h`
  if (hours > 0) return `${hours}h ${rest}m`
  return `${rest}m`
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

export function launchCtas(live: boolean): LaunchCta[] {
  if (!live) return []
  return [
    { href: '/sell-XMR-buy-BTC', label: 'Swap XMR' },
    { href: '/sell-BTC-buy-XMR', label: 'Receive XMR' }
  ]
}

function parseVersion(value: string): [number, number, number] | null {
  const match = /^(\d+)\.(\d+)\.(\d+)$/.exec(value.trim())
  if (!match) return null
  const parts = [Number(match[1]), Number(match[2]), Number(match[3])]
  if (parts.some(part => !Number.isSafeInteger(part))) return null
  return [parts[0], parts[1], parts[2]]
}

function finiteInt(value: unknown): number | null {
  if (typeof value === 'number' && Number.isSafeInteger(value)) return value
  if (typeof value === 'string' && /^-?\d+$/.test(value)) {
    const parsed = Number(value)
    if (Number.isSafeInteger(parsed)) return parsed
  }
  return null
}

function asRecords(body: unknown): Record<string, unknown>[] | null {
  if (body == null) return null
  const list = Array.isArray(body)
    ? body
    : body && typeof body === 'object' && Array.isArray((body as { pools?: unknown }).pools)
      ? (body as { pools: unknown[] }).pools
      : null
  if (!list) return null
  return list.filter((row): row is Record<string, unknown> => !!row && typeof row === 'object')
}

function asMimir(body: unknown): MimirState {
  if (body == null) return { known: false, values: {} }
  if (!body || typeof body !== 'object' || Array.isArray(body)) return { known: false, values: {} }
  const values: Record<string, number> = {}
  for (const [key, value] of Object.entries(body)) {
    const parsed = finiteInt(value)
    if (parsed != null) values[key] = parsed
  }
  return { known: true, values }
}

function lookupMimir(state: MimirState, key: string): number | null | undefined {
  if (!state.known) return undefined
  const want = key.toUpperCase()
  for (const [name, value] of Object.entries(state.values)) {
    if (name.toUpperCase() === want) return value
  }
  return null
}

function constantInt(body: unknown, name: string): number | null {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return null
  const ints = (body as { int_64_values?: unknown }).int_64_values
  if (!ints || typeof ints !== 'object' || Array.isArray(ints)) return null
  return finiteInt((ints as Record<string, unknown>)[name])
}

function readBool(body: unknown, key: string): boolean | null {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return null
  const value = (body as Record<string, unknown>)[key]
  return typeof value === 'boolean' ? value : null
}

function operationalKey(key: string): boolean {
  const upper = key.toUpperCase()
  if (upper.startsWith('XMRCONSOLIDATION') || upper.startsWith('ALLOWNOVAULT-')) return true
  return ['HALT', 'PAUSE', 'STOPSOLVENCYCHECK', 'SOLVENCYHALT'].some(part => upper.includes(part))
}

type VoteRow = { key: string; value: number; signer: string }

function voteRows(body: unknown): VoteRow[] | null {
  if (body == null) return null
  const list = Array.isArray(body)
    ? body
    : body && typeof body === 'object' && Array.isArray((body as { mimirs?: unknown }).mimirs)
      ? (body as { mimirs: unknown[] }).mimirs
      : null
  if (!list) return null
  const rows: VoteRow[] = []
  for (const item of list) {
    if (!item || typeof item !== 'object') continue
    const row = item as Record<string, unknown>
    const key = typeof row.key === 'string' ? row.key.trim() : ''
    const signer = typeof row.signer === 'string' ? row.signer.trim() : ''
    if (!/^[A-Za-z0-9-]{1,128}$/.test(key) || !/^thor1[0-9a-z]{20,80}$/.test(signer)) continue
    // Thornode omits a zero value. A missing value is 0, not an unknown vote.
    const value = row.value == null ? 0 : finiteInt(row.value)
    if (value == null) continue
    rows.push({ key, value, signer })
  }
  return rows
}

function readNodes(body: unknown): ActiveNode[] | null {
  const rows = asRecords(body)
  if (!rows) return null
  const nodes: ActiveNode[] = []
  for (const row of rows) {
    if (typeof row.status !== 'string' || row.status.toLowerCase() !== 'active') continue
    const address = typeof row.node_address === 'string' ? row.node_address : ''
    if (!/^thor1[0-9a-z]{20,80}$/.test(address)) continue
    const version = typeof row.version === 'string' && parseVersion(row.version) ? row.version : null
    const bond = typeof row.total_bond === 'string' ? row.total_bond : null
    let scanHeight: number | null = null
    if (Array.isArray(row.observe_chains)) {
      for (const item of row.observe_chains) {
        if (!item || typeof item !== 'object') continue
        const chain = (item as { chain?: unknown }).chain
        if (typeof chain !== 'string' || chain.toUpperCase() !== 'XMR') continue
        const height = finiteInt((item as { height?: unknown }).height)
        if (height != null && height > 0) scanHeight = height
      }
    }
    nodes.push({ address, version, bond, scanHeight })
  }
  return nodes
}

function summarizeNodes(nodes: ActiveNode[] | null): NodeReadiness {
  if (!nodes) return EMPTY_NODES
  const versions = new Map<string, number>()
  let ready = 0
  let unparsed = 0
  let scanning = 0
  let scanHeightMin: number | null = null
  let scanHeightMax: number | null = null
  for (const node of nodes) {
    if (!node.version) unparsed += 1
    else {
      versions.set(node.version, (versions.get(node.version) ?? 0) + 1)
      if (versionAtLeast(node.version)) ready += 1
    }
    if (node.scanHeight != null) {
      scanning += 1
      scanHeightMin = scanHeightMin == null ? node.scanHeight : Math.min(scanHeightMin, node.scanHeight)
      scanHeightMax = scanHeightMax == null ? node.scanHeight : Math.max(scanHeightMax, node.scanHeight)
    }
  }
  const active = nodes.length
  return {
    state: 'ready',
    active,
    ready,
    percent: active > 0 ? Math.round((ready * 100) / active) : null,
    floor: NODE_VERSION_FLOOR,
    versions: [...versions.entries()]
      .map(([version, count]) => ({ version, count }))
      .sort((left, right) => right.count - left.count || left.version.localeCompare(right.version)),
    unparsed,
    scanning,
    scanHeightMin,
    scanHeightMax
  }
}

type Tally = { votes: VoteBucket[]; toward: number | null; inactive: number; known: boolean }

function tallyKey(rows: VoteRow[] | null, key: string, active: Set<string> | null, opensAt: number): Tally {
  if (!rows || !active) return { votes: [], toward: null, inactive: 0, known: false }
  const seen = new Set<string>()
  const counts = new Map<number, number>()
  let inactive = 0
  for (const row of rows) {
    if (row.key.toUpperCase() !== key.toUpperCase() || seen.has(row.signer)) continue
    seen.add(row.signer)
    if (!active.has(row.signer)) {
      inactive += 1
      continue
    }
    counts.set(row.value, (counts.get(row.value) ?? 0) + 1)
  }
  const votes = [...counts.entries()]
    .map(([value, count]) => ({ value, count }))
    .sort((left, right) => right.count - left.count || left.value - right.value)
  return { votes, toward: counts.get(opensAt) ?? 0, inactive, known: true }
}

function gateOpen(spec: GateSpec, effective: number | null | undefined): boolean | null {
  if (effective === undefined) return null
  if (spec.failClosed) return effective === 0
  if (spec.clearWhenUnset) return effective == null || effective <= 0
  return effective === spec.opensAt
}

function gateStatus(spec: GateSpec, effective: number | null | undefined, open: boolean | null): string {
  if (effective === undefined || open == null) return 'Not checked'
  if (spec.key === 'ENABLEMONOVAULTKEYGEN') {
    if (effective === 1) return 'Enabled'
    if (effective == null) return 'Not set'
    if (effective === 0) return 'Off'
    return `Set to ${formatCount(effective)}`
  }
  if (spec.failClosed) {
    if (effective === 0) return 'Scanning allowed'
    if (effective != null && effective > 0) return 'Paused'
    return 'Failing closed'
  }
  if (spec.plain) return effective == null ? 'Not set' : `Set to ${formatCount(effective)}`
  if (spec.height) {
    if (effective != null && effective > 0) return `Halt through ${formatCount(effective)}`
    return 'Not halting'
  }
  if (effective != null && effective > 0) {
    return spec.key.includes('PAUSE') || spec.key.includes('TRADING') ? 'Paused' : 'Halted'
  }
  return 'Not pausing'
}

function meterFor(value: number | null, max: number | null, label: string): StageMeter | null {
  if (value == null || max == null || max <= 0 || value < 0) return null
  return { value, max, label }
}

function buildGates(
  mimir: MimirState,
  rows: VoteRow[] | null,
  active: Set<string> | null,
  activeCount: number | null,
  operationalMin: number | null
): MimirGate[] {
  const economic = activeCount != null ? economicVotesRequired(activeCount) : null
  const seen = new Set(GATES.map(spec => spec.key.toUpperCase()))
  const specs = [...GATES]
  const extras = new Set<string>()
  if (mimir.known) {
    for (const key of Object.keys(mimir.values)) {
      if (/XMR|MONO/i.test(key)) extras.add(key.toUpperCase())
    }
  }
  if (rows) {
    for (const row of rows) {
      if (/XMR|MONO/i.test(row.key)) extras.add(row.key.toUpperCase())
    }
  }
  for (const key of extras) {
    if (seen.has(key) || key.startsWith('XMRCONSOLIDATION')) continue
    specs.push({
      key,
      title: key,
      opensAt: 0,
      clearWhenUnset: true,
      plain: true,
      explanation: 'Reported by THORNode on this read. This page shows the value and the votes, and does not add a meaning of its own.'
    })
  }
  return specs.map(spec => {
    const effective = lookupMimir(mimir, spec.key)
    const known = effective !== undefined
    const open = gateOpen(spec, effective)
    const required = operationalKey(spec.key) ? operationalMin : economic
    const tally = tallyKey(rows, spec.key, active, spec.opensAt)
    const showMeter = open === false && tally.known && required != null
    return {
      key: spec.key,
      title: spec.title,
      kind: operationalKey(spec.key) ? 'operational' : 'economic',
      explanation: spec.explanation,
      effective: known ? effective : null,
      effectiveKnown: known,
      statusLabel: gateStatus(spec, effective, open),
      open,
      votes: tally.votes,
      votesKnown: tally.known,
      toward: tally.toward,
      required: tally.known ? required : null,
      inactiveVotes: tally.known ? tally.inactive : null,
      meter: showMeter ? meterFor(tally.toward, required, `${formatCount(tally.toward ?? 0)} of ${formatCount(required ?? 0)}`) : null
    }
  })
}

function readVoters(rows: VoteRow[] | null, nodes: ActiveNode[] | null): KeygenVoter[] | null {
  if (!rows || !nodes) return null
  const byAddress = new Map(nodes.map(node => [node.address, node]))
  const seen = new Set<string>()
  const voters: KeygenVoter[] = []
  for (const row of rows) {
    if (row.key.toUpperCase() !== 'ENABLEMONOVAULTKEYGEN' || row.value !== 1 || seen.has(row.signer)) continue
    const node = byAddress.get(row.signer)
    if (!node) continue
    seen.add(row.signer)
    voters.push({
      address: shortThorAddress(row.signer) ?? row.signer.slice(0, 10),
      version: node.version,
      bondRune: node.bond ? formatRune(node.bond) : null
    })
  }
  return voters.sort((left, right) => {
    const leftBond = left.bondRune?.replace(/,/g, '') ?? ''
    const rightBond = right.bondRune?.replace(/,/g, '') ?? ''
    if (leftBond.length !== rightBond.length) return rightBond.length - leftBond.length
    if (leftBond !== rightBond) return rightBond > leftBond ? 1 : -1
    return left.address.localeCompare(right.address)
  })
}

function vaultChain(body: unknown, statuses: string[] | null): boolean | null {
  const rows = asRecords(body)
  if (!rows) return null
  return rows.some(row => {
    const status = typeof row.status === 'string' ? row.status.toLowerCase() : ''
    if (statuses && !statuses.includes(status)) return false
    return Array.isArray(row.chains) && row.chains.some(chain => typeof chain === 'string' && chain.toUpperCase() === 'XMR')
  })
}

function activeVaultHeight(body: unknown): number | null {
  const rows = asRecords(body)
  if (!rows) return null
  let max: number | null = null
  for (const row of rows) {
    if (typeof row.status !== 'string' || row.status.toLowerCase() !== 'activevault') continue
    const height = finiteInt(row.block_height)
    if (height == null || height <= 0) continue
    if (max == null || height > max) max = height
  }
  return max
}

function thorHeight(body: unknown): number | null {
  if (!Array.isArray(body)) return null
  let height: number | null = null
  for (const row of body) {
    if (!row || typeof row !== 'object') continue
    const parsed = finiteInt((row as { thorchain?: unknown }).thorchain)
    if (parsed != null && parsed > 0 && (height == null || parsed > height)) height = parsed
  }
  return height
}

function poolWord(status: string | null): PoolWord {
  if (!status) return 'none'
  const word = status.toLowerCase()
  if (word === 'staged' || word === 'available' || word === 'suspended' || word === 'bootstrap') return word
  return 'other'
}

function safeStatus(value: unknown): string | null {
  if (typeof value !== 'string') return null
  const trimmed = value.trim()
  return /^[A-Za-z]{3,24}$/.test(trimmed) ? trimmed : null
}

function safeAddress(value: unknown): string | null {
  if (typeof value !== 'string') return null
  const trimmed = value.trim()
  return /^[1-9A-HJ-NP-Za-km-z]{10,200}$/.test(trimmed) ? trimmed : null
}

function readChurn(input: {
  mimir: MimirState
  network: unknown
  vaults: unknown
  lastblock: unknown
  constants: unknown
  activeVaultHasXmr: boolean | null
}): ChurnView {
  const networkKnown = !!input.network && typeof input.network === 'object' && !Array.isArray(input.network)
  const vaultsKnown = asRecords(input.vaults) != null
  const heightKnown = Array.isArray(input.lastblock)
  if (!input.mimir.known && !networkKnown && !vaultsKnown && !heightKnown) return EMPTY_CHURN
  const pausedValue = lookupMimir(input.mimir, 'HALTCHURNING')
  const paused = pausedValue === undefined ? null : pausedValue != null && pausedValue !== 0
  const intervalValue = lookupMimir(input.mimir, 'CHURNINTERVAL')
  const interval =
    typeof intervalValue === 'number' && intervalValue > 0 ? intervalValue : constantInt(input.constants, 'ChurnInterval')
  const lastChurnHeight = vaultsKnown ? activeVaultHeight(input.vaults) : null
  const currentHeight = heightKnown ? thorHeight(input.lastblock) : null
  const nextHeight = lastChurnHeight != null && interval != null && interval > 0 ? lastChurnHeight + interval : null
  const blocksRemaining = nextHeight != null && currentHeight != null ? nextHeight - currentHeight : null
  const blockMs = resolveBlockTimeMs({
    blockTimeMs: networkKnown ? (input.network as { block_time_ms?: unknown }).block_time_ms : undefined,
    mimir: input.mimir.known ? input.mimir.values : undefined
  })
  const etaLabel = blocksRemaining != null && blocksRemaining > 0 ? formatRemaining(blocksRemaining * blockMs) : null
  return {
    state: 'ready',
    paused,
    migrating: networkKnown ? readBool(input.network, 'vaults_migrating') : null,
    vaultReady: networkKnown ? readBool(input.network, 'xmr_active_vault_ready') : null,
    activeVaultHasXmr: input.activeVaultHasXmr,
    currentHeight,
    lastChurnHeight,
    interval: interval != null && interval > 0 ? interval : null,
    nextHeight,
    blocksRemaining,
    etaLabel
  }
}

function readPool(poolsBody: unknown, inboundBody: unknown): PoolView {
  const pools = asRecords(poolsBody)
  const inbound = asRecords(inboundBody)
  if (!pools && !inbound) return EMPTY_POOL
  let listed: boolean | null = null
  let status: string | null = null
  let depthAsset: string | null = null
  let depthRune: string | null = null
  if (pools) {
    const row = pools.find(item => isXmrAssetId(typeof item.asset === 'string' ? item.asset : undefined))
    listed = !!row
    status = safeStatus(row?.status)
    depthAsset = typeof row?.balance_asset === 'string' ? formatBaseAmount(row.balance_asset) : null
    depthRune = typeof row?.balance_rune === 'string' ? formatBaseAmount(row.balance_rune) : null
  }
  if (!inbound) {
    return { state: 'ready', listed, status, depthAsset, depthRune, inbound: 'unchecked', inboundAddress: null, inboundHalted: null }
  }
  const row = inbound.find(item => typeof item.chain === 'string' && item.chain.toUpperCase() === 'XMR')
  if (!row) {
    return { state: 'ready', listed, status, depthAsset, depthRune, inbound: 'absent', inboundAddress: null, inboundHalted: null }
  }
  const halted = typeof row.halted === 'boolean' ? row.halted : row.halted === 'true' ? true : row.halted === 'false' ? false : null
  return {
    state: 'ready',
    listed,
    status,
    depthAsset,
    depthRune,
    inbound: 'listed',
    inboundAddress: safeAddress(row.address),
    inboundHalted: halted
  }
}

function versionPhrase(nodes: NodeReadiness): string {
  const shown = nodes.versions
    .slice(0, 4)
    .map(item => `${item.version} × ${formatCount(item.count)}`)
    .join(', ')
  return shown ? ` (${shown})` : ''
}

function stageTitle(id: StageId, live: boolean): string {
  if (id === 'nodes') return 'v3.22+ node upgrade'
  if (id === 'vote') return '2/3 vote for XMR vault keygen'
  if (id === 'vault') return 'Vault keygen and churn'
  if (id === 'scan') return 'XMR scanners and chain sync'
  return live ? 'Trading is live' : 'XMR pool and native swaps'
}

function joinSentences(parts: Array<string | null | false>): string {
  const text = parts.filter((part): part is string => !!part).join(' ')
  return text || 'Not checked.'
}

function buildStages(input: {
  ok: boolean
  live: boolean
  nodes: NodeReadiness
  gates: MimirGate[]
  churn: ChurnView
  pool: PoolView
  poolWord: PoolWord
  poolKnown: boolean
  halted: boolean
  flag: boolean
  scanMet: boolean
  scanKnown: boolean
}): LaunchStage[] {
  const keygen = input.gates.find(gate => gate.key === 'ENABLEMONOVAULTKEYGEN')
  const scanner = input.gates.find(gate => gate.key === 'HALTSCANNERXMR')
  const chain = input.gates.find(gate => gate.key === 'HALTXMRCHAIN')
  const nodesMet = input.nodes.state === 'ready' && (input.nodes.active ?? 0) > 0 && input.nodes.ready === input.nodes.active && input.nodes.unparsed === 0
  const voteMet = keygen?.effective === 1
  const voteKnown = !!keygen?.effectiveKnown
  const vaultSignal = [input.churn.vaultReady, input.churn.activeVaultHasXmr, input.pool.inbound === 'listed' ? true : input.pool.inbound === 'absent' ? false : null]
  const vaultMet = vaultSignal.some(item => item === true)
  const vaultKnown = vaultSignal.some(item => item != null)
  const checks: { id: StageId; met: boolean; known: boolean }[] = [
    { id: 'nodes', met: nodesMet, known: input.nodes.state === 'ready' },
    { id: 'vote', met: voteMet, known: voteKnown },
    { id: 'vault', met: vaultMet, known: vaultKnown },
    { id: 'scan', met: input.scanMet, known: input.scanKnown },
    { id: 'pool', met: input.live, known: input.poolKnown }
  ]
  if (!input.ok) {
    return ORDER.map(id => ({
      id,
      state: 'unknown' as StageState,
      title: stageTitle(id, false),
      detail: 'Not checked.',
      meter: null
    }))
  }
  let marked = false
  return checks.map(check => {
    let state: StageState
    if (check.met) state = 'done'
    else if (!check.known) state = 'unknown'
    else if (!marked) state = 'current'
    else state = 'waiting'
    if (state === 'current' || state === 'unknown') marked = true
    return {
      id: check.id,
      state,
      title: stageTitle(check.id, input.live),
      detail: stageDetail(check.id, input, keygen, scanner, chain),
      meter: stageMeter(check.id, input, keygen)
    }
  })
}

function stageDetail(
  id: StageId,
  input: {
    nodes: NodeReadiness
    churn: ChurnView
    pool: PoolView
    poolWord: PoolWord
    live: boolean
    halted: boolean
    flag: boolean
    poolKnown: boolean
  },
  keygen: MimirGate | undefined,
  scanner: MimirGate | undefined,
  chain: MimirGate | undefined
): string {
  if (id === 'nodes') {
    if (input.nodes.state !== 'ready' || input.nodes.active == null || input.nodes.ready == null) return 'Not checked.'
    if (input.nodes.active === 0) return 'THORNode listed no active nodes.'
    const unread = input.nodes.unparsed ? ` ${formatCount(input.nodes.unparsed)} active ${input.nodes.unparsed === 1 ? 'node has a version' : 'nodes have versions'} this page could not read.` : ''
    return `${formatCount(input.nodes.ready)} of ${formatCount(input.nodes.active)} active nodes report v${input.nodes.floor} or newer${versionPhrase(input.nodes)}.${unread}`
  }
  if (id === 'vote') {
    if (!keygen?.effectiveKnown) return 'Not checked.'
    const count =
      keygen.toward != null && keygen.required != null
        ? `${formatCount(keygen.toward)} of ${formatCount(keygen.required)} active nodes have voted 1.`
        : keygen.toward != null
          ? `${formatCount(keygen.toward)} active nodes have voted 1. The quorum was not checked.`
          : 'The active-node vote count was not checked.'
    const tail = keygen.effective === 1 ? '' : ' Keygen stays off until the effective value is 1.'
    return `ENABLEMONOVAULTKEYGEN is ${keygen.statusLabel.toLowerCase()}. ${count}${tail}`
  }
  if (id === 'vault') return churnDetail(input.churn, input.pool)
  if (id === 'scan') return scanDetail(input.nodes, scanner, chain)
  return poolDetail(input)
}

function churnDetail(churn: ChurnView, pool: PoolView): string {
  if (churn.state !== 'ready' && pool.inbound === 'unchecked') return 'Not checked.'
  const vault =
    churn.activeVaultHasXmr == null && churn.vaultReady == null
      ? null
      : churn.activeVaultHasXmr
        ? 'An active Asgard vault lists XMR.'
        : churn.vaultReady
          ? 'THORNode reports xmr_active_vault_ready.'
          : `No active Asgard vault lists XMR.${churn.vaultReady === false ? ' xmr_active_vault_ready is false.' : ''}`
  const inbound =
    pool.inbound === 'listed'
      ? 'XMR is listed in inbound addresses.'
      : pool.inbound === 'absent'
        ? 'XMR is not in the inbound address list.'
        : null
  const countdown =
    churn.nextHeight != null && churn.blocksRemaining != null
      ? churn.blocksRemaining > 0
        ? `Next churn height is ${formatCount(churn.nextHeight)}${churn.lastChurnHeight != null && churn.interval != null ? `, the newest active vault at ${formatCount(churn.lastChurnHeight)} plus CHURNINTERVAL ${formatCount(churn.interval)}` : ''}. ${formatCount(churn.blocksRemaining)} blocks remain${churn.etaLabel ? ` (about ${churn.etaLabel})` : ''}.`
        : `The next churn height ${formatCount(churn.nextHeight)} has been reached${churn.blocksRemaining < 0 ? ` by ${formatCount(Math.abs(churn.blocksRemaining))} blocks` : ''}.`
      : null
  const paused = churn.paused == null ? null : churn.paused ? 'Churning is paused because HALTCHURNING is set.' : 'HALTCHURNING is clear.'
  const migrating = churn.migrating == null ? null : churn.migrating ? 'Vaults are migrating.' : 'Vaults are not migrating.'
  return joinSentences([vault, inbound, countdown, paused, migrating])
}

function scanDetail(nodes: NodeReadiness, scanner: MimirGate | undefined, chain: MimirGate | undefined): string {
  if (!scanner?.effectiveKnown && nodes.state !== 'ready') return 'Not checked.'
  const halt = scanner?.effectiveKnown
    ? scanner.effective === 0
      ? 'HALTSCANNERXMR is 0, so scanning is allowed.'
      : scanner.effective != null && scanner.effective > 0
        ? `HALTSCANNERXMR is ${formatCount(scanner.effective)}, so scanning is paused.`
        : 'HALTSCANNERXMR is missing or negative, so scanners fail closed.'
    : null
  const chainHalt =
    chain?.effectiveKnown && chain.effective != null && chain.effective > 0 ? `HALTXMRCHAIN is ${formatCount(chain.effective)}.` : null
  const heights =
    nodes.state !== 'ready' || nodes.scanning == null || nodes.active == null
      ? null
      : nodes.active === 0
        ? 'THORNode listed no active nodes.'
        : nodes.scanning === 0
          ? `0 of ${formatCount(nodes.active)} active nodes report an XMR scanner height.`
          : `${formatCount(nodes.scanning)} of ${formatCount(nodes.active)} active nodes report an XMR height${
              nodes.scanHeightMin != null && nodes.scanHeightMax != null
                ? `, from ${formatCount(nodes.scanHeightMin)} to ${formatCount(nodes.scanHeightMax)}`
                : ''
            }.`
  return joinSentences([halt, heights, chainHalt])
}

function poolDetail(input: { pool: PoolView; poolWord: PoolWord; live: boolean; halted: boolean; flag: boolean; poolKnown: boolean }): string {
  if (!input.poolKnown && input.pool.state !== 'ready') return 'Not checked.'
  if (input.live) return 'The pool is Available, inbound is not halted, and this site has enabled swaps.'
  const status =
    input.pool.listed == null
      ? null
      : !input.pool.listed
        ? 'No XMR.XMR pool is listed.'
        : input.poolWord === 'available'
          ? 'The XMR.XMR pool status is Available.'
          : input.poolWord === 'staged'
            ? 'The XMR.XMR pool status is Staged.'
            : input.poolWord === 'suspended'
              ? 'The XMR.XMR pool status is Suspended.'
              : input.poolWord === 'bootstrap'
                ? 'The XMR.XMR pool status is Bootstrap.'
                : 'An XMR.XMR pool is listed, and its status is not Staged or Available.'
  const depth =
    input.pool.depthAsset || input.pool.depthRune
      ? `Depth is ${input.pool.depthAsset ? `${input.pool.depthAsset} XMR` : 'XMR depth not listed'}${input.pool.depthRune ? ` and ${input.pool.depthRune} RUNE` : ''}.`
      : null
  const address =
    input.pool.inbound === 'listed'
      ? input.pool.inboundAddress
        ? 'An XMR inbound address is listed.'
        : 'XMR is listed in inbound addresses.'
      : input.pool.inbound === 'absent'
        ? 'XMR is not in the inbound address list.'
        : null
  const gate = !input.poolKnown
    ? null
    : input.poolWord === 'available' && input.halted
      ? 'XMR inbound is halted.'
      : input.poolWord === 'available' && !input.flag
        ? 'This site has not enabled swaps.'
        : 'Trading opens only when the pool is Available, inbound is not halted, and this site has enabled swaps.'
  return joinSentences([status, depth, address, gate])
}

function stageMeter(id: StageId, input: { nodes: NodeReadiness }, keygen: MimirGate | undefined): StageMeter | null {
  if (id === 'nodes' && input.nodes.state === 'ready' && input.nodes.ready != null && input.nodes.active) {
    return meterFor(input.nodes.ready, input.nodes.active, `${formatCount(input.nodes.ready)} of ${formatCount(input.nodes.active)}`)
  }
  if (id === 'vote' && keygen?.meter) return keygen.meter
  return null
}

function blockerFor(live: boolean, stages: LaunchStage[], poolWord: PoolWord, halted: boolean, flag: boolean): LaunchBlocker {
  if (live) return 'live'
  const gap = stages.find(stage => stage.state !== 'done')
  if (!gap) return 'waiting'
  if (gap.id === 'pool' && poolWord === 'available' && halted) return 'halted'
  if (gap.id === 'pool' && poolWord === 'available' && !flag) return 'flag'
  return gap.id
}

function stampFor(ok: boolean, blocker: LaunchBlocker, stages: LaunchStage[]): string {
  if (!ok || blocker === 'unavailable') return 'unavailable'
  if (blocker === 'live') return 'live'
  const done = stages.filter(stage => stage.state === 'done').map(stage => stage.id)
  return `${done.join('.') || 'nodes'}-${blocker}`
}

function daysLabel(days: number): string {
  return `${days} ${days === 1 ? 'day' : 'days'} since the ${CODE_VERSION} code shipped`
}

export function assessMoneroLaunch(input: {
  mimir?: unknown
  inbound?: unknown
  pools?: unknown
  nodes?: unknown
  votes?: unknown
  vaults?: unknown
  network?: unknown
  lastblock?: unknown
  constants?: unknown
  now: number
  env?: Record<string, string | undefined>
}): LaunchReport {
  const mimir = asMimir(input.mimir ?? null)
  const poolsBody = input.pools ?? null
  const inboundBody = input.inbound ?? null
  const nodes = readNodes(input.nodes ?? null)
  const votes = voteRows(input.votes ?? null)
  const network = input.network ?? null
  const vaults = input.vaults ?? null
  const lastblock = input.lastblock ?? null
  const constants = input.constants ?? null
  const nodeSummary = summarizeNodes(nodes)
  const active = nodes ? new Set(nodes.map(node => node.address)) : null
  const operationalFromMimir = lookupMimir(mimir, 'OperationalVotesMin')
  const operationalMin =
    typeof operationalFromMimir === 'number' ? operationalFromMimir : constantInt(constants, 'OperationalVotesMin')
  const gates = buildGates(mimir, votes, active, nodeSummary.active, operationalMin)
  const voters = readVoters(votes, nodes)
  const activeVaultHasXmr = vaultChain(vaults, ['activevault'])
  const churn = readChurn({ mimir, network, vaults, lastblock, constants, activeVaultHasXmr })
  const pool = readPool(poolsBody, inboundBody)
  const poolRows = asRecords(poolsBody)
  const inboundRows = asRecords(inboundBody)
  const flag = input.env ? readXmrFlag(input.env) : readXmrFlag()
  let halted = false
  let word: PoolWord = 'none'
  let live = false
  if (poolRows) {
    const raw = poolRows.find(row => isXmrAssetId(typeof row.asset === 'string' ? row.asset : undefined))
    word = poolWord(typeof raw?.status === 'string' ? raw.status : null)
  }
  const dataKnown = poolRows != null && inboundRows != null && mimir.known
  if (dataKnown && poolRows && inboundRows) {
    const view = readXmrPool(
      poolRows.map(row => ({
        asset: typeof row.asset === 'string' ? row.asset : undefined,
        status: typeof row.status === 'string' ? row.status : undefined
      })),
      inboundRows.map(row => ({
        chain: typeof row.chain === 'string' ? row.chain : undefined,
        halted: typeof row.halted === 'boolean' || typeof row.halted === 'string' ? row.halted : undefined
      })),
      mimir.values
    )
    halted = view.halted
    live = xmrSwapsOffered(flag, view)
  }
  const poolKnown = poolRows != null && (word !== 'available' || dataKnown)
  const scanner = gates.find(gate => gate.key === 'HALTSCANNERXMR')
  const scannerOpen = scanner?.open === true
  const requiredObservers = nodeSummary.active != null ? economicVotesRequired(nodeSummary.active) : null
  const scanMet =
    scannerOpen &&
    nodeSummary.scanning != null &&
    nodeSummary.active != null &&
    nodeSummary.active > 0 &&
    requiredObservers != null &&
    nodeSummary.scanning >= requiredObservers
  const scanKnown = scanner?.effectiveKnown === true && (scanner.effective !== 0 || nodeSummary.state === 'ready')
  const networkKnown = !!network && typeof network === 'object' && !Array.isArray(network)
  const missing = [
    mimir.known ? null : 'Mimir',
    nodes ? null : 'Nodes',
    votes ? null : 'Node votes',
    asRecords(vaults) ? null : 'Vaults',
    networkKnown ? null : 'Network',
    Array.isArray(lastblock) ? null : 'Block height',
    poolRows ? null : 'Pools',
    inboundRows ? null : 'Inbound addresses'
  ].filter((item): item is string => !!item)
  const ok = missing.length < 8
  const checkedAt = new Date(input.now).toISOString()
  const days = daysSinceShipped(input.now)
  const stages = buildStages({
    ok,
    live,
    nodes: nodeSummary,
    gates,
    churn,
    pool,
    poolWord: word,
    poolKnown,
    halted,
    flag,
    scanMet,
    scanKnown
  })
  const blocker = ok ? blockerFor(live, stages, word, halted, flag) : 'unavailable'
  const vote = gates.find(gate => gate.key === 'ENABLEMONOVAULTKEYGEN')
  const lede = !ok
    ? 'THORNode did not answer, so this page does not fill in the gaps. Nothing here is a guess, and there is no launch date.'
    : live
      ? 'The XMR pool is Available, inbound is not halted, and Leprechaun Swap has enabled Monero swaps.'
      : joinSentences([
          nodeSummary.state === 'ready' && nodeSummary.ready != null && nodeSummary.active != null
            ? `${formatCount(nodeSummary.ready)} of ${formatCount(nodeSummary.active)} active nodes report v${NODE_VERSION_FLOOR} or newer.`
            : null,
          vote?.toward != null && vote.required != null
            ? `${formatCount(vote.toward)} of ${formatCount(vote.required)} active nodes have voted 1 on ENABLEMONOVAULTKEYGEN.`
            : null,
          'There is no launch date.'
        ])
  return {
    ok,
    live,
    checkedAt,
    checkedLabel: `Last checked ${formatCheckedUtc(checkedAt)}`,
    daysSinceShipped: days,
    daysLabel: daysLabel(days),
    daysNote: 'This count is not a launch date.',
    shippedLabel: `THORChain ${CODE_VERSION} shipped ${formatCheckedUtc(CODE_SHIPPED_AT)}. Readiness below is v${NODE_VERSION_FLOOR} or newer.`,
    stamp: stampFor(ok, blocker, stages),
    eyebrow: 'Monero',
    badge: !ok ? null : live ? 'Live' : 'Soon',
    headline: !ok ? 'Status unavailable' : live ? 'Monero swaps are live' : 'Monero is not live yet',
    lede,
    stages,
    nodes: nodeSummary,
    gates: ok ? gates : [],
    voters: ok ? voters : null,
    churn: ok ? churn : EMPTY_CHURN,
    pool: ok ? pool : EMPTY_POOL,
    missing,
    ctas: launchCtas(live),
    privateOffer: live ? null : { href: XMR_PRIVATE_HREF, label: XMR_PRIVATE_BADGE, note: XMR_PRIVATE_NOTE }
  }
}

export function moneroCardModel(report: LaunchReport, theme: CardTheme): MoneroCardModel {
  const current = report.stages.find(stage => stage.state === 'current' || stage.state === 'unknown')
  return {
    theme,
    kicker: 'MONERO',
    headline: !report.ok ? 'Status unavailable' : report.live ? 'Swaps are live' : 'Not live yet',
    detail: report.live ? 'Pool Available. Inbound is open.' : !report.ok ? 'THORNode did not answer.' : (current?.title ?? 'Steps still open'),
    days: report.daysLabel,
    checked: report.checkedLabel,
    note: report.live ? 'Trading is open on this site.' : XMR_PRIVATE_CARD_NOTE,
    pips: report.stages.map(stage => stage.state),
    pipLabels: PIP_LABELS,
    foot: 'leprechaunswap.io/monero',
    stamp: report.stamp
  }
}

export type ThorRead = (path: string) => Promise<unknown | null>

export async function readThorchain(path: string, fetcher: typeof upstreamFetch = upstreamFetch): Promise<unknown | null> {
  for (const base of [THORNODE, THORNODE_FALLBACK]) {
    try {
      const response = await fetcher(`${base}${path}`, { signal: AbortSignal.timeout(8_000) })
      if (!response?.ok) continue
      return await response.json()
    } catch {
      continue
    }
  }
  return null
}

const READS: { path: string; label: string }[] = [
  { path: '/mimir', label: 'Mimir' },
  { path: '/inbound_addresses', label: 'Inbound addresses' },
  { path: '/pools', label: 'Pools' },
  { path: '/nodes', label: 'Nodes' },
  { path: '/mimir/nodes_all', label: 'Node votes' },
  { path: '/vaults/asgard', label: 'Vaults' },
  { path: '/network', label: 'Network' },
  { path: '/lastblock', label: 'Block height' },
  { path: '/constants', label: 'Constants' }
]

let cache: { at: number; report: LaunchReport } | null = null

export function clearMoneroLaunchCache(): void {
  cache = null
}

async function readOne(read: ThorRead, path: string): Promise<unknown | null> {
  try {
    return await read(path)
  } catch {
    return null
  }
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
  const read = options?.read ?? readThorchain
  const bodies = await Promise.all(READS.map(item => readOne(read, item.path)))
  const byPath = new Map(READS.map((item, index) => [item.path, bodies[index]]))
  const report = assessMoneroLaunch({
    mimir: byPath.get('/mimir'),
    inbound: byPath.get('/inbound_addresses'),
    pools: byPath.get('/pools'),
    nodes: byPath.get('/nodes'),
    votes: byPath.get('/mimir/nodes_all'),
    vaults: byPath.get('/vaults/asgard'),
    network: byPath.get('/network'),
    lastblock: byPath.get('/lastblock'),
    constants: byPath.get('/constants'),
    now,
    env: options?.env
  })
  if (useCache && report.ok) cache = { at: now, report }
  return report
}
