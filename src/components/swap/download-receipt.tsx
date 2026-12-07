'use client'

import type { ReceiptPdfInput } from '@/lib/receipt-pdf'

export function DownloadReceipt({ input, label = 'Download receipt' }: { input: ReceiptPdfInput; label?: string }) {
  return (
    <button
      type="button"
      className="rounded-full border px-3 py-1.5 text-xs font-semibold"
      onClick={() => {
        const when = new Date().toLocaleString()
        void import('@/lib/receipt-pdf').then(mod => mod.downloadReceiptPdf({ ...input, when: input.when || when }))
      }}
    >
      {label}
    </button>
  )
}
