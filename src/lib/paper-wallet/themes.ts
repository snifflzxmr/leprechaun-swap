export const BILL_THEMES = ['leprechaun', 'obsidian', 'tor', 'classic'] as const
export type BillThemeId = (typeof BILL_THEMES)[number]

export const GUILLOCHE_STYLES = ['rose', 'wave', 'lattice', 'sunburst'] as const
export type GuillocheStyle = (typeof GUILLOCHE_STYLES)[number]

export const WATERMARKS = ['leprechaun', 'monero', 'cannabis', 'tor', 'none'] as const
export type WatermarkId = (typeof WATERMARKS)[number]

export const DENOMINATIONS = ['0.1 XMR', '0.5 XMR', '1 XMR', '5 XMR', '10 XMR', 'VAULT', ''] as const

export type BillTheme = {
  id: BillThemeId
  name: string
  paper: string
  paperDeep: string
  ink: string
  muted: string
  accent: string
  foil: string
  line: string
  qrDark: string
  defaultWatermark: WatermarkId
}

export const THEME_PRESETS: Record<BillThemeId, BillTheme> = {
  leprechaun: {
    id: 'leprechaun',
    name: 'Leprechaun Gold',
    paper: '#0b2418',
    paperDeep: '#06140e',
    ink: '#f4e6b3',
    muted: '#c6b57a',
    accent: '#d4af37',
    foil: '#f3d77a',
    line: '#1f6a45',
    qrDark: '#07140e',
    defaultWatermark: 'leprechaun'
  },
  obsidian: {
    id: 'obsidian',
    name: 'Monero Obsidian',
    paper: '#121212',
    paperDeep: '#070707',
    ink: '#f4f0ea',
    muted: '#b7aea4',
    accent: '#ff6600',
    foil: '#ffb078',
    line: '#3a2418',
    qrDark: '#111111',
    defaultWatermark: 'monero'
  },
  tor: {
    id: 'tor',
    name: 'Tor Privacy',
    paper: '#16122b',
    paperDeep: '#0b0918',
    ink: '#efe8ff',
    muted: '#b7a8d9',
    accent: '#9b7bff',
    foil: '#d4c4ff',
    line: '#3a2d6b',
    qrDark: '#120e24',
    defaultWatermark: 'tor'
  },
  classic: {
    id: 'classic',
    name: 'Classic Banknote',
    paper: '#efe6c9',
    paperDeep: '#e2d3a6',
    ink: '#1d3b28',
    muted: '#3f5c45',
    accent: '#1f6b3a',
    foil: '#8a6a22',
    line: '#2f6a40',
    qrDark: '#1d3b28',
    defaultWatermark: 'cannabis'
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
  foldMarks: true
}

export type BillDesign = {
  theme: BillThemeId
  primary: string
  accent: string
  guilloche: GuillocheStyle
  density: number
  watermark: WatermarkId
  denomination: string
  title: string
  motto: string
  serial: string
  fields: BillFields
}

export function defaultDesign(): BillDesign {
  const theme = THEME_PRESETS.leprechaun
  return {
    theme: 'leprechaun',
    primary: theme.paper,
    accent: theme.accent,
    guilloche: 'rose',
    density: 7,
    watermark: theme.defaultWatermark,
    denomination: '1 XMR',
    title: 'Leprechaun Swap',
    motto: 'Private money. Cold storage.',
    serial: '',
    fields: { ...DEFAULT_FIELDS }
  }
}

export function applyTheme(design: BillDesign, theme: BillThemeId): BillDesign {
  const preset = THEME_PRESETS[theme]
  return {
    ...design,
    theme,
    primary: preset.paper,
    accent: preset.accent,
    watermark: preset.defaultWatermark
  }
}
