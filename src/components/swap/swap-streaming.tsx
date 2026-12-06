'use client'

import { useTranslations } from 'next-intl'
import { Switch } from '@/components/ui/switch'
import { useStreamingQuote } from '@/hooks/use-streaming-savings'
import { useAssetTo } from '@/hooks/use-swap'

export function SwapStreaming() {
  const t = useTranslations('swap')
  const assetTo = useAssetTo()
  const quote = useStreamingQuote()

  if (!quote.enabled) return null

  const savings = quote.savings
  const line =
    quote.loading && !savings
      ? t('streaming.comparing')
      : quote.unavailable
        ? t('streaming.unavailable')
        : savings?.direction === 'more'
          ? t('streaming.savings', { amount: savings.amount, ticker: assetTo?.ticker ?? '', percent: savings.percent })
          : savings?.direction === 'less'
            ? t('streaming.worse', { amount: savings.amount, ticker: assetTo?.ticker ?? '', percent: savings.percent })
            : savings?.direction === 'same'
              ? t('streaming.same')
              : null

  return (
    <div className="bg-swap-bloc rounded-15 border px-4 py-3">
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="text-txt-high-contrast text-sm font-semibold">{t('streaming.label')}</div>
          <p className="text-txt-label-small mt-0.5 text-xs leading-relaxed">{t('streaming.hint')}</p>
        </div>
        <Switch
          checked={quote.on}
          onCheckedChange={quote.setOn}
          size="md"
          aria-label={t('streaming.label')}
          className="data-[state=checked]:bg-green-default"
        />
      </div>
      {line && <p className="text-txt-high-contrast mt-2 text-xs leading-relaxed font-medium">{line}</p>}
    </div>
  )
}
