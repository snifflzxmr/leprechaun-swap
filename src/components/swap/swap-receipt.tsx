'use client'

import { useEffect, useRef } from 'react'
import { useTranslations } from 'next-intl'
import { toast } from 'sonner'
import { drawReceipt, receiptCaption, RECEIPT_HEIGHT, RECEIPT_WIDTH, type ReceiptParts } from '@/lib/receipt-card'
import { loadMascot } from '@/lib/site-logo'

export function SwapReceipt({ amount, from, to, minutes }: { amount: string; from: string; to: string; minutes?: number }) {
  const t = useTranslations('receipt')

  const parts: ReceiptParts = {
    amount,
    from,
    to,
    minutes: minutes ? t('minutes', { count: minutes }) : undefined,
    kyc: t('kyc')
  }
  const caption = receiptCaption(parts)
  const canvasRef = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    let cancel = false
    const paint = (mascot: HTMLCanvasElement | null) => {
      if (cancel) return
      const ctx = canvas.getContext('2d')
      if (!ctx) return
      canvas.width = RECEIPT_WIDTH * 2
      canvas.height = RECEIPT_HEIGHT * 2
      drawReceipt(ctx, parts, mascot)
    }
    paint(null)
    loadMascot().then(mascot => paint(mascot), () => paint(null))
    return () => {
      cancel = true
    }
    // The translated fragments are the picture. `parts` is a fresh object each render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [amount, from, to, minutes, parts.kyc, parts.minutes])

  const blobOf = () =>
    new Promise<Blob | null>(resolve => {
      canvasRef.current?.toBlob(blob => resolve(blob), 'image/png')
    })

  const download = async () => {
    const blob = await blobOf()
    if (!blob) return
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = 'leprechaun-swap.png'
    link.click()
    URL.revokeObjectURL(url)
  }

  const copy = async () => {
    try {
      const blob = await blobOf()
      if (!blob) return
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })])
      toast.success(t('copied'))
    } catch {
      await download()
    }
  }

  const share = () => {
    const intent = `https://x.com/intent/tweet?text=${encodeURIComponent(caption)}`
    window.open(intent, '_blank', 'noopener,noreferrer')
  }

  return (
    <div className="space-y-2">
      <canvas ref={canvasRef} role="img" aria-label={caption} className="h-auto w-full rounded-xl" style={{ aspectRatio: `${RECEIPT_WIDTH} / ${RECEIPT_HEIGHT}` }} />
      <div className="flex flex-wrap gap-2">
        <button type="button" className="rounded-full border px-3 py-1 text-xs font-semibold" onClick={() => void download()}>
          {t('download')}
        </button>
        <button type="button" className="rounded-full border px-3 py-1 text-xs font-semibold" onClick={() => void copy()}>
          {t('copy')}
        </button>
        <button type="button" className="rounded-full border px-3 py-1 text-xs font-semibold" onClick={share}>
          {t('share')}
        </button>
      </div>
    </div>
  )
}
