'use client'

import { useEffect, useState } from 'react'
import { useTranslations } from 'next-intl'
import { X } from 'lucide-react'
import { useAssets } from '@/hooks/use-assets'
import { xmrLaunchBanner } from '@/lib/xmr'

const STORAGE_KEY = 'xmr-launch-dismissed'

export function XmrBanner() {
  const t = useTranslations('xmr')
  const { xmrEnabled } = useAssets()
  const [dismissed, setDismissed] = useState(true)

  useEffect(() => {
    try {
      setDismissed(localStorage.getItem(STORAGE_KEY) === '1')
    } catch {
      setDismissed(false)
    }
  }, [])

  if (xmrLaunchBanner(xmrEnabled) !== 'ready' || dismissed) return null

  const dismiss = () => {
    setDismissed(true)
    try {
      localStorage.setItem(STORAGE_KEY, '1')
    } catch {
      // Storage can be blocked. The banner returns on the next visit.
    }
  }

  return (
    <div className="border-stroke-swap-bloc bg-swap-bloc mb-3 rounded-2xl border px-4 py-3">
      <div className="flex items-start gap-3">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/networks/xmr.svg" alt="" width={28} height={28} className="mt-0.5 size-7 shrink-0" />
        <div className="min-w-0 flex-1">
          <p className="text-txt-high-contrast text-sm font-semibold">{t('readyTitle')}</p>
          <p className="text-txt-label-small mt-0.5 text-xs leading-relaxed">{t('readyBody')}</p>
        </div>
        <button
          type="button"
          onClick={dismiss}
          aria-label={t('dismiss')}
          className="text-txt-label-small hover:text-txt-high-contrast shrink-0 cursor-pointer"
        >
          <X className="size-4" />
        </button>
      </div>
    </div>
  )
}
