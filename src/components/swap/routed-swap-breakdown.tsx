'use client'

import { useTranslations } from 'next-intl'
import { formatExpiration } from '@/lib/swap-helpers'
import { formatRoutedAmount, protocolLabel, type RoutedQuote } from '@/lib/routed-swap'
import { useRoutedQuote } from '@/hooks/use-routed-quote'
import { useQuote } from '@/hooks/use-quote'

function feeTotal(quote: RoutedQuote): string | undefined {
  const fees = [...(quote.hop1.fees ?? []), ...(quote.hop2.fees ?? [])]
  if (fees.length === 0) return undefined
  return fees
    .filter(fee => fee.amount && fee.asset)
    .slice(0, 4)
    .map(fee => `${formatRoutedAmount(fee.amount || '0')} ${fee.asset?.split('.')[1] || fee.asset}`)
    .join(' · ')
}

export function RoutedSwapBreakdown({ quote }: { quote: RoutedQuote }) {
  const t = useTranslations('swap')
  const fees = feeTotal(quote)

  return (
    <section className="mt-3 rounded-2xl border border-[var(--surface-border)] bg-[color-mix(in_oklab,var(--modal)_88%,transparent)] p-3" aria-label={t('routed.title')}>
      <h2 className="text-txt-high-contrast text-sm font-semibold">{t('routed.title')}</h2>
      <p className="text-txt-high-contrast mt-2 text-base font-semibold tracking-wide">
        {quote.path[0]} → {quote.path[1]} → {quote.path[2]}
      </p>
      <p className="text-txt-label-small mt-1 text-xs leading-relaxed">{t('routed.nonCustodial', { bridge: quote.path[1] })}</p>
      <ol className="mt-3 space-y-2">
        <li className="rounded-xl bg-sub-container-modal/60 p-3">
          <p className="text-txt-high-contrast text-sm font-semibold">
            {t('routed.hop', { n: 1 })} · {protocolLabel(quote.hop1Protocol)}
          </p>
          <p className="text-txt-label-small mt-1 text-xs">
            {formatRoutedAmount(quote.sellAmount)} {quote.path[0]} → {formatRoutedAmount(quote.hop1.expectedBuyAmount, 8)} {quote.path[1]}
          </p>
        </li>
        <li className="rounded-xl bg-sub-container-modal/60 p-3">
          <p className="text-txt-high-contrast text-sm font-semibold">
            {t('routed.hop', { n: 2 })} · {protocolLabel(quote.hop2Protocol)}
          </p>
          <p className="text-txt-label-small mt-1 text-xs">
            {formatRoutedAmount(quote.hop2.sellAmount, 8)} {quote.path[1]} → {formatRoutedAmount(quote.hop2.expectedBuyAmount)} {quote.path[2]}
          </p>
        </li>
      </ol>
      <div className="text-txt-label-small mt-3 space-y-1 text-xs">
        <p>
          {t('routed.estimatedOut')}: {formatRoutedAmount(quote.expectedBuyAmount)} {quote.path[2]}
        </p>
        {fees && (
          <p>
            {t('routed.fees')}: {fees}
          </p>
        )}
        {quote.estimatedSeconds > 0 && (
          <p>
            {t('confirm.estimatedTime')}: {formatExpiration(quote.estimatedSeconds)}
          </p>
        )}
      </div>
    </section>
  )
}

export function RoutedSwapPanel() {
  const { quote: direct } = useQuote()
  const { quote, isLoading } = useRoutedQuote()
  if (direct || isLoading || !quote) return null
  return <RoutedSwapBreakdown quote={quote} />
}
