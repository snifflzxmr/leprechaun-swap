export const BILL_THEMES = ['classic', 'leprechaun', 'obsidian', 'tor'] as const
export type BillThemeId = (typeof BILL_THEMES)[number]

export const DENOMINATIONS = ['0.1', '1', '5', '10', '25', '50', '100', '500', '1000', '∞'] as const

export type BillTheme = {
  id: BillThemeId
  name: string
  ink: string
  muted: string
  accent: string
  gold: string
  qrDark: string
  dark: boolean
}

export const THEME_PRESETS: Record<BillThemeId, BillTheme> = {
  leprechaun: {
    id: 'leprechaun',
    name: 'Leprechaun Reserve',
    ink: '#e6c86a',
    muted: '#c6b57a',
    accent: '#d4af37',
    gold: '#f3d77a',
    qrDark: '#0b2418',
    dark: true
  },
  obsidian: {
    id: 'obsidian',
    name: 'Monero Obsidian',
    ink: '#ece7df',
    muted: '#b7aea4',
    accent: '#ff6600',
    gold: '#f0c36a',
    qrDark: '#111111',
    dark: true
  },
  tor: {
    id: 'tor',
    name: 'Tor Sovereign',
    ink: '#4a2f78',
    muted: '#6b4f96',
    accent: '#6d4aa8',
    gold: '#b8860b',
    qrDark: '#2a1848',
    dark: false
  },
  classic: {
    id: 'classic',
    name: 'US Mint Classic',
    ink: '#1d3b28',
    muted: '#3f5c45',
    accent: '#1f6b3a',
    gold: '#b8860b',
    qrDark: '#1d3b28',
    dark: false
  }
}

export type BillFields = {
  address: boolean
  addressQr: boolean
  mnemonic: boolean
  spendKey: boolean
  spendQr: boolean
  viewKey: boolean
  viewQr: boolean
  restore: boolean
  foldMarks: boolean
}

export const DEFAULT_FIELDS: BillFields = {
  address: true,
  addressQr: true,
  mnemonic: true,
  spendKey: true,
  spendQr: true,
  viewKey: true,
  viewQr: true,
  restore: true,
  foldMarks: false
}

export type BillDesign = {
  theme: BillThemeId
  denomination: string
  fields: BillFields
}

export function defaultDesign(): BillDesign {
  return {
    theme: 'classic',
    denomination: '1',
    fields: { ...DEFAULT_FIELDS }
  }
}

export function applyTheme(design: BillDesign, theme: BillThemeId): BillDesign {
  return { ...design, theme }
}

export function normalizeDenomination(value: string): string {
  const trimmed = value.trim().replace(/\s*XMR$/i, '')
  if (!trimmed) return '1'
  if (trimmed === '∞' || trimmed.toLowerCase() === 'inf' || trimmed.toLowerCase() === 'infinity') return '∞'
  return trimmed
}
