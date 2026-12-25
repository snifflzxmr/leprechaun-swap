export const BILL_THEMES = ['classic', 'leprechaun', 'obsidian', 'tor'] as const
export type BillThemeId = (typeof BILL_THEMES)[number]

export const GUILLOCHE_STYLES = ['rose', 'wave', 'lattice', 'sunburst'] as const
export type GuillocheStyle = (typeof GUILLOCHE_STYLES)[number]

export const WATERMARKS = ['leprechaun', 'monero', 'cannabis', 'tor', 'none'] as const
export type WatermarkId = (typeof WATERMARKS)[number]

export const DENOMINATIONS = ['0.1 XMR', '0.5 XMR', '1 XMR', '5 XMR', '10 XMR', '100 XMR', 'VAULT', ''] as const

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
  seal: string
  serial: string
  ribbon: string
  defaultWatermark: WatermarkId
}

export const THEME_PRESETS: Record<BillThemeId, BillTheme> = {
  classic: {
    id: 'classic',
    name: 'US Mint Classic',
    paper: '#f3ead2',
    paperDeep: '#e4d3a8',
    ink: '#1a2a1c',
    muted: '#3d5340',
    accent: '#1f4d32',
    foil: '#8a6a22',
    line: '#2a5a38',
    qrDark: '#142016',
    seal: '#1b5a38',
    serial: '#1b5a38',
    ribbon: '#4d6f96',
    defaultWatermark: 'leprechaun'
  },
  leprechaun: {
    id: 'leprechaun',
    name: 'Leprechaun Reserve',
    paper: '#0c2a1b',
    paperDeep: '#07180f',
    ink: '#f3e2ae',
    muted: '#cbb87a',
    accent: '#d4af37',
    foil: '#f0d57a',
    line: '#1f6a45',
    qrDark: '#07140e',
    seal: '#d4af37',
    serial: '#f0d57a',
    ribbon: '#c9a227',
    defaultWatermark: 'leprechaun'
  },
  obsidian: {
    id: 'obsidian',
    name: 'Monero Obsidian',
    paper: '#161616',
    paperDeep: '#0a0a0a',
    ink: '#ece7df',
    muted: '#b7aea4',
    accent: '#ff6600',
    foil: '#d9d3c9',
    line: '#3a2418',
    qrDark: '#111111',
    seal: '#ff6600',
    serial: '#ffb078',
    ribbon: '#ff6600',
    defaultWatermark: 'monero'
  },
  tor: {
    id: 'tor',
    name: 'Tor Sovereign',
    paper: '#1a1230',
    paperDeep: '#0d091c',
    ink: '#efe8ff',
    muted: '#b7a8d9',
    accent: '#c9b6ff',
    foil: '#e4d8ff',
    line: '#3a2d6b',
    qrDark: '#120e24',
    seal: '#7e4798',
    serial: '#d4c4ff',
    ribbon: '#9b7bff',
    defaultWatermark: 'tor'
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
  const theme = THEME_PRESETS.classic
  return {
    theme: 'classic',
    primary: theme.paper,
    accent: theme.accent,
    guilloche: 'rose',
    density: 8,
    watermark: theme.defaultWatermark,
    denomination: '1 XMR',
    title: 'UNITED PRIVACY RESERVE NOTE',
    motto: 'IN CRYPTOGRAPHY WE TRUST',
    serial: '',
    fields: { ...DEFAULT_FIELDS }
  }
}

export function applyTheme(design: BillDesign, theme: BillThemeId): BillDesign {
  const preset = THEME_PRESETS[theme]
  const previous = THEME_PRESETS[design.theme]
  const titleWasDefault =
    !design.title ||
    design.title === previous.name ||
    design.title === 'Leprechaun Swap' ||
    design.title === 'UNITED PRIVACY RESERVE NOTE' ||
    design.title === 'LEPRECHAUN RESERVE NOTE' ||
    design.title === 'MONERO OBSIDIAN NOTE' ||
    design.title === 'TOR SOVEREIGN NOTE'
  const mottoWasDefault =
    !design.motto ||
    design.motto === previous.defaultWatermark ||
    design.motto === 'Private money. Cold storage.' ||
    design.motto === 'IN CRYPTOGRAPHY WE TRUST' ||
    design.motto === 'SOVEREIGN DIGITAL CASH' ||
    design.motto === 'FUNGIBLE · PRIVATE · UNTRACEABLE'
  const titles: Record<BillThemeId, string> = {
    classic: 'UNITED PRIVACY RESERVE NOTE',
    leprechaun: 'LEPRECHAUN RESERVE NOTE',
    obsidian: 'MONERO OBSIDIAN NOTE',
    tor: 'TOR SOVEREIGN NOTE'
  }
  const mottos: Record<BillThemeId, string> = {
    classic: 'IN CRYPTOGRAPHY WE TRUST',
    leprechaun: 'SOVEREIGN DIGITAL CASH',
    obsidian: 'FUNGIBLE · PRIVATE · UNTRACEABLE',
    tor: 'IN CRYPTOGRAPHY WE TRUST'
  }
  return {
    ...design,
    theme,
    primary: preset.paper,
    accent: preset.accent,
    watermark: preset.defaultWatermark,
    title: titleWasDefault ? titles[theme] : design.title,
    motto: mottoWasDefault ? mottos[theme] : design.motto
  }
}
