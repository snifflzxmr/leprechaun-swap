import { FONT_FAMILY, FONT_FILES } from '@/lib/paper-wallet/bill-layout'

const FONT_SPECS: { family: string; file: string; weight: string }[] = [
  { family: FONT_FAMILY.cinzel, file: FONT_FILES.cinzel800, weight: '800' },
  { family: FONT_FAMILY.cinzel, file: FONT_FILES.cinzel700, weight: '700' },
  { family: FONT_FAMILY.playfair, file: FONT_FILES.playfair800, weight: '800' },
  { family: FONT_FAMILY.baskerville, file: FONT_FILES.baskerville700, weight: '700' },
  { family: FONT_FAMILY.pinyon, file: FONT_FILES.pinyon, weight: '400' },
  { family: FONT_FAMILY.courier, file: FONT_FILES.courierBold, weight: '700' }
]

let fontsReady: Promise<void> | null = null

export function loadBillFonts(): Promise<void> {
  if (fontsReady) return fontsReady
  fontsReady = (async () => {
    if (typeof document === 'undefined' || typeof FontFace === 'undefined') return
    await Promise.all(
      FONT_SPECS.map(async spec => {
        const face = new FontFace(spec.family, `url(/paper-wallet/${spec.file})`, {
          weight: spec.weight,
          style: 'normal',
          display: 'swap'
        })
        const loaded = await face.load()
        document.fonts.add(loaded)
      })
    )
    await document.fonts.ready
  })().catch(() => undefined)
  return fontsReady
}

export function billFont(family: string, weight: number, size: number): string {
  return `${weight} ${size}px "${family}", "Times New Roman", serif`
}
