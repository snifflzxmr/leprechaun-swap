'use client'

import { useTranslations } from 'next-intl'
import { MoneroMark } from '@/components/monero-mark'
import { useQuote } from '@/hooks/use-quote'
import type { PrivacyFactor } from '@/lib/privacy-score'
import { percentBelowBest } from '@/lib/privacy-score'
import { formatExpiration } from '@/lib/swap-helpers'
import { cn } from '@/lib/utils'

function factorText(t: (key: string, values?: Record<string, string | number>) => string, factor: PrivacyFactor) {
  return t(`factor.${factor.id}`, { count: factor.count ?? 0 })
}

export function SwapRoutes() {
  const t = useTranslations('privacy')
  const markNote = useTranslations('footer')('moneroNote')
  const { ranked, stealth, setStealth } = useQuote()
  if (!ranked?.ordered.length || !ranked.selected) return null

  const { ordered, selected, bestRate } = ranked
  const hasPrivacyCoin = ordered.some(item => item.privacy.factors.some(factor => factor.id === 'xmr' || factor.id === 'zecShielded'))
  const sameRoute = selected.route === bestRate?.route
  const percent = bestRate ? percentBelowBest(selected.route.expectedBuyAmount, bestRate.route.expectedBuyAmount) : 0

  return (
    <section className="mt-3 rounded-2xl border border-[var(--surface-border)] bg-[color-mix(in_oklab,var(--modal)_88%,transparent)] p-3" aria-label={t('title')}>
      <div className="mb-2 flex items-center justify-between gap-3">
        <h2 className="text-txt-high-contrast text-sm font-semibold">{t('title')}</h2>
        <button
          type="button"
          role="switch"
          aria-checked={stealth}
          title={t('stealthHint')}
            className={cn(
            'rounded-full border px-3 py-1 text-xs font-semibold',
            stealth ? 'bg-green-default text-txt-green-default border-transparent' : 'border-[var(--surface-border)] text-txt-high-contrast'
          )}
          onClick={() => setStealth(!stealth)}
        >
          {t('stealth')}
        </button>
      </div>
      <p className="text-txt-label-small mb-3 text-xs leading-relaxed">{t('stealthHint')}</p>
      {!hasPrivacyCoin && <p className="text-txt-med-contrast mb-3 text-xs leading-relaxed">{t('xmrWaiting')}</p>}
      <ul className="space-y-2">
        {ordered.map((item, index) => {
          const active = item.route === selected.route
          const explanation = item.privacy.factors.map(factor => factorText(t, factor)).join(' ')
          return (
            <li key={`${item.kind}-${index}`} className={cn('rounded-xl border p-3', active ? 'border-[var(--gold-line)]' : 'border-transparent bg-sub-container-modal/60')}>
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-0.5" aria-label={t('grade', { grade: item.privacy.grade })} title={markNote}>
                  {Array.from({ length: 5 }, (_, index) => (
                    <MoneroMark
                      key={index}
                      filled={index < item.privacy.clovers}
                      className={index < item.privacy.clovers ? undefined : 'text-txt-label-small'}
                    />
                  ))}
                </span>
                <span className="text-txt-high-contrast text-sm font-semibold">{item.privacy.grade}</span>
                <span className="text-txt-label-small text-xs">{t('clovers', { count: item.privacy.clovers })}</span>
                <span className="text-txt-high-contrast ms-auto text-sm font-semibold">{t(`kind.${item.kind}`)}</span>
              </div>
              <p className="text-txt-med-contrast mt-1 text-xs leading-relaxed">{explanation}</p>
              <div className="text-txt-label-small mt-1 flex items-center justify-between text-xs">
                <span>
                  {item.route.estimatedTime && item.route.estimatedTime.total > 0 ? formatExpiration(item.route.estimatedTime.total) : ''}
                </span>
                {active && <span className="text-txt-high-contrast font-semibold">{t('using')}</span>}
              </div>
            </li>
          )
        })}
      </ul>
      {stealth && ordered.length < 2 && <p className="text-txt-med-contrast mt-2 text-xs leading-relaxed">{t('onlyRoute')}</p>}
      {stealth && ordered.length > 1 && sameRoute && <p className="text-txt-med-contrast mt-2 text-xs leading-relaxed">{t('bestRate')}</p>}
      {stealth && !sameRoute && percent > 0 && <p className="text-txt-high-contrast mt-2 text-xs leading-relaxed font-medium">{t('tradeoff', { percent })}</p>}
    </section>
  )
}
