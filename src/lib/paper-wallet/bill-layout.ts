/** Plate-pixel layout for the 2100×894 steel-engraved banknote plates. */

export const BILL_WIDTH = 2100
export const BILL_HEIGHT = 894
export const SHEET_GAP = 80

export const FRONT_TITLE = 'THE MONERO CRYPTOGRAPHIC RESERVE'
export const BACK_HEADER = 'IN CRYPTOGRAPHY WE TRUST'
export const SEED_TITLE = 'TWENTY-FIVE WORD RECOVERY SEED'
export const ADDRESS_LABEL = 'PUBLIC DEPOSIT ADDRESS'

/** Front title plaque inner cavity, measured on every theme plate. */
export const FRONT_TITLE_PLAQUE = { cx: 1048, cy: 62, maxWidth: 500, startSize: 46, spacing: 3 }

/**
 * Back header plaque inner rectangle, measured on all four back plates:
 * x = 782..1316, y = 80..147. Geometric center is (1049.0, 113.5).
 * The compositor-spec y = 90 sits on the top border and is not used.
 */
export const BACK_HEADER_PLAQUE = {
  left: 782,
  right: 1316,
  top: 80,
  bottom: 147,
  cx: 1049,
  cy: 113.5,
  maxWidth: 500,
  startSize: 40,
  spacing: 3
}

export const MASCOT_BOX = { x: 894.5, y: 178, w: 306, h: 440 }

export const MONERO_SEAL = { x: 406, y: 360, w: 80, h: 80, cx: 446, cy: 400 }
export const TOR_SEAL = { x: 1584, y: 379, w: 104, h: 42, cx: 1636, cy: 400 }
export const SEAL_ARC_RADIUS = 56

export const SIGNATURES = {
  leftName: { text: 'M. Reserve', x: 470, y: 195, size: 50 },
  leftRole: { text: 'RESERVE KEEPER', x: 470, y: 228, size: 12 },
  rightName: { text: 'Leprechaun', x: 1630, y: 225, size: 50 },
  rightRole: { text: 'PRIVACY MINT', x: 1630, y: 258, size: 12 }
}

export const CANNABIS_LEFT = { x: 187, y: 325, w: 135, h: 134 }
export const CANNABIS_RIGHT = { x: 1763, y: 337, w: 137, h: 136 }

export const DEPOSIT_QR = { x: 1518, y: 604, w: 192, h: 176 }
export const DEPOSIT_QR_QUIET = { x: 1526, y: 612, w: 176, h: 160 }

export const ADDRESS_BLOCK = {
  cx: 889.5,
  creamTop: 692,
  creamBottom: 774,
  maxWidth: 790,
  startSize: 25,
  spacing: 0.5,
  lineGap: 8,
  labelGap: 10,
  labelSize: 14,
  labelSpacing: 3
}

export const FRONT_CORNERS = [
  { name: 'TL', cx: 185.0, cy: 140.5, a: 51, b: 72, gold: false },
  { name: 'TR', cx: 1914.5, cy: 140.5, a: 51, b: 72, gold: false },
  { name: 'BL', cx: 184.5, cy: 703.0, a: 51, b: 72, gold: false },
  { name: 'BR', cx: 1915.0, cy: 703.0, a: 51, b: 72, gold: true }
] as const

export const BACK_CORNERS = [
  { name: 'TL', cx: 184.5, cy: 142.0, a: 50, b: 40, gold: false },
  { name: 'TR', cx: 1915.5, cy: 142.0, a: 50, b: 40, gold: false }
] as const

export const SEED_COLS = [330, 690, 1050, 1410, 1770]
export const SEED_ROWS = [292, 338, 384, 430, 476]
export const SEED_TITLE_POS = { x: 1050, y: 246, size: 18, spacing: 3 }

export const SPEND_PANEL = { left: 150, top: 575, right: 890, bottom: 830 }
export const VIEW_PANEL = { left: 1210, top: 575, right: 1950, bottom: 830 }
export const SEED_FOIL_PANEL = { left: 176, top: 216, right: 1924, bottom: 524 }
export const RESTORE_POS = { x: 1050, restoreY: 668, heightY: 686, valueY: 724 }

export const PLATE_FILES = {
  classic: { front: 'us-mint-classic-front.webp', back: 'us-mint-classic-back.webp' },
  leprechaun: { front: 'leprechaun-reserve-front.webp', back: 'leprechaun-reserve-back.webp' },
  obsidian: { front: 'monero-obsidian-front.webp', back: 'monero-obsidian-back.webp' },
  tor: { front: 'tor-sovereign-front.webp', back: 'tor-sovereign-back.webp' }
} as const

export const LOGO_FILES = {
  mascot: 'leprechaun-swap.png',
  monero: 'monero-official.png',
  tor: 'tor-official.png',
  cannabis: 'cannabis-7blade.png'
} as const

export const FONT_FILES = {
  cinzel800: 'fonts/Cinzel-ExtraBold.woff2',
  cinzel700: 'fonts/Cinzel-Bold.woff2',
  playfair800: 'fonts/PlayfairDisplay-ExtraBold.woff2',
  baskerville700: 'fonts/LibreBaskerville-Bold.woff2',
  pinyon: 'fonts/PinyonScript-Regular.woff2',
  courierBold: 'fonts/CourierPrime-Bold.woff2'
} as const

export const FONT_FAMILY = {
  cinzel: 'PaperCinzel',
  playfair: 'PaperPlayfair',
  baskerville: 'PaperBaskerville',
  pinyon: 'PaperPinyon',
  courier: 'PaperCourier'
} as const

export const MICROPRINT =
  'THE MONERO CRYPTOGRAPHIC RESERVE · PRIVATE · UNTRACEABLE · FUNGIBLE · LEPRECHAUNSWAP.IO · '
export const TREASURY_MOTTO = 'THIS NOTE IS PRIVATE TENDER FOR ALL DEBTS, PUBLIC AND PRIVATE'
export const BACK_FOLD_LINE = 'COLD STORAGE VAULT · FOLD & SEAL TO PROTECT RECOVERY SEED'
export const SECURITY_RIBBON = { x: 1334, w: 58, cx: 1363 }
export const BACK_FOLD_Y = 548
