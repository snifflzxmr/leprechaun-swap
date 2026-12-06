'use client'

import { USwapNumber } from '@tcswap/core'
import { useTranslations } from 'next-intl'
import { useAssetTo } from '@/hooks/use-swap'
import { useQuote } from '@/hooks/use-quote'
import { useSwapRates } from '@/hooks/use-rates'
import { compareProviders, type ProviderFamily } from '@/lib/route-compare'
import { cn, toCurrencyFixed } from '@/lib/utils'

export function SwapCompare() {
  const t = useTranslations('compare')
  const { ranked } = useQuote()
  const assetTo = useAssetTo()
  const { rateTo } = useSwapRates()
  if (!ranked?.ordered.length) return null

  const compared = compareProviders(ranked.ordered.map(item => item.route))
  if (!compared) return null

  const usd =
    rateTo && compared.saveAmount !== '0'
      ? toCurrencyFixed(rateTo.mul(new USwapNumber(compared.saveAmount)).toCurrency('$', { trimTrailingZeros: false }))
      : undefined

  return (
    <section className="mt-3 rounded-2xl border border-[var(--surface-border)] bg-[color-mix(in_oklab,var(--modal)_88%,transparent)] p-3" aria-label={t('title')}>
      <h2 className="text-txt-high-contrast mb-2 text-sm font-semibold">{t('title')}</h2>
      <div className="grid grid-cols-1 gap-2 min-[420px]:grid-cols-2">
        <QuoteCard family="thor" amount={compared.thor.expectedBuyAmount} ticker={assetTo?.ticker} better={compared.better === 'thor'} />
        <QuoteCard family="maya" amount={compared.maya.expectedBuyAmount} ticker={assetTo?.ticker} better={compared.better === 'maya'} />
      </div>
      {compared.saveAmount !== '0' && assetTo && (
        <p className="text-txt-high-contrast mt-2 text-sm font-semibold">
          {usd
            ? t('save', { amount: compared.saveAmount, ticker: assetTo.ticker, usd })
            : t('saveAsset', { amount: compared.saveAmount, ticker: assetTo.ticker })}
        </p>
      )}
    </section>
  )
}

function QuoteCard({ family, amount, ticker, better }: { family: ProviderFamily; amount: string; ticker?: string; better: boolean }) {
  const t = useTranslations('compare')
  return (
    <div className={cn('rounded-xl border p-3', better ? 'border-green-default' : 'border-[var(--surface-border)]')}>
      <div className="flex items-center justify-between gap-2">
        <span className="text-txt-high-contrast text-sm font-semibold">{family === 'thor' ? t('thor') : t('maya')}</span>
        {better && <span className="text-green-contrast text-xs font-semibold">{t('better')}</span>}
      </div>
      <p className="text-txt-label-small mt-1 text-xs">{t('receive')}</p>
      <p className="text-txt-high-contrast mt-0.5 text-sm font-semibold break-all">
        {amount} {ticker}
      </p>
    </div>
  )
}
