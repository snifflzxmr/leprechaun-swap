'use client'

import { useTranslations } from 'next-intl'
import { formatExpiration } from '@/lib/swap-helpers'
import { formatRoutedAmount, protocolLabel, routedHops, routedProtocols, type RoutedQuote } from '@/lib/routed-swap'
import { useRoutedQuote } from '@/hooks/use-routed-quote'
import { useQuote } from '@/hooks/use-quote'

function feeTotal(quote: RoutedQuote): string | undefined {
  const fees = routedHops(quote).flatMap(hop => hop.fees ?? [])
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
  const hops = routedHops(quote)
  const protocols = routedProtocols(quote)
  const privateHop = hops.find(hop => hop.privateHop)

  return (
    <section className="mt-3 rounded-2xl border border-[var(--surface-border)] bg-[color-mix(in_oklab,var(--modal)_88%,transparent)] p-3" aria-label={t('routed.title')}>
      <h2 className="text-txt-high-contrast text-sm font-semibold">{t('routed.title')}</h2>
      <p className="text-txt-high-contrast mt-2 text-base font-semibold tracking-wide">{quote.path.join(' → ')}</p>
      {quote.usesPrivate ? (
        <p className="text-txt-label-small mt-1 text-xs leading-relaxed">
          {t('routed.privateFallback', { provider: privateHop?.privateHop?.provider || t('routed.privateProvider') })}
        </p>
      ) : (
        <p className="text-txt-label-small mt-1 text-xs leading-relaxed">{t('routed.nonCustodial', { bridge: quote.path[1] })}</p>
      )}
      <ol className="mt-3 space-y-2">
        {hops.map((hop, index) => (
          <li key={`${hop.sellAsset}-${hop.buyAsset}-${index}`} className="rounded-xl bg-sub-container-modal/60 p-3">
            <p className="text-txt-high-contrast text-sm font-semibold">
              {t('routed.hop', { n: index + 1 })} · {hop.privateHop ? hop.privateHop.provider : protocolLabel(protocols[index] || 'thor')}
            </p>
            <p className="text-txt-label-small mt-1 text-xs">
              {formatRoutedAmount(hop.sellAmount, 8)} {quote.path[index]} → {formatRoutedAmount(hop.expectedBuyAmount, 8)} {quote.path[index + 1]}
            </p>
            {hop.privateHop && (
              <p className="text-txt-label-small mt-1 text-xs leading-relaxed">
                {t('routed.privateHopNote', { provider: hop.privateHop.provider })}
              </p>
            )}
          </li>
        ))}
      </ol>
      <div className="text-txt-label-small mt-3 space-y-1 text-xs">
        <p>
          {t('routed.estimatedOut')}: {formatRoutedAmount(quote.expectedBuyAmount)} {quote.path[quote.path.length - 1]}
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
