// Fortune card export stays in the browser. Blob URLs are same-origin and
// already allowed by img-src; nothing here talks to another host.

export const FORTUNE_SHARE_HOST = 'https://www.leprechaunswap.io'

export function fortuneFileName(theme: string): string {
  return `leprechaun-fortune-${theme}.png`
}

export function fortuneShareText(input: {
  line: string
  amountFrom: string
  tickerFrom: string
  amountTo: string
  tickerTo: string
}): string {
  return `${input.line}\n${input.amountFrom} ${input.tickerFrom} → ${input.amountTo} ${input.tickerTo}\n${FORTUNE_SHARE_HOST}`
}

export function canvasToPngBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    try {
      canvas.toBlob(blob => {
        if (!blob || blob.size === 0) reject(new Error('empty png'))
        else resolve(blob)
      }, 'image/png')
    } catch (error) {
      reject(error)
    }
  })
}

export function downloadPng(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  link.rel = 'noopener'
  document.body.appendChild(link)
  link.click()
  link.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 2000)
}

export function canShareFiles(file: File): boolean {
  try {
    return typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] })
  } catch {
    return false
  }
}

export function isShareAbort(error: unknown): boolean {
  return typeof error === 'object' && error !== null && 'name' in error && (error as { name: string }).name === 'AbortError'
}

export function isAppleTouchDevice(): boolean {
  if (typeof navigator === 'undefined') return false
  const ua = navigator.userAgent
  if (/iP(hone|ad|od)/.test(ua)) return true
  return navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1
}
