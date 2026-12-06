import { getTranslations } from 'next-intl/server'
import { Clover } from '@/components/clover'
import { FaqList } from '@/components/home/faq-list'
import { Reveal } from '@/components/home/reveal'
import { faqEntries } from '@/lib/faq'
import { getNetworkSwapCount } from '@/lib/network-stats'
import { pairBySlug, swapHref, type PairPage } from '@/lib/pair-pages'

const points = ['account', 'kyc', 'keys', 'native'] as const
const steps = ['1', '2', '3'] as const
const factKeys = ['account', 'kyc', 'keys', 'native', 'quote', 'wallet'] as const

const popularSlugs = [
  'btc-to-eth',
  'eth-to-btc',
  'btc-to-sol',
  'sol-to-btc',
  'btc-to-usdc',
  'eth-to-usdc',
  'btc-to-ltc',
  'btc-to-doge',
  'ltc-to-btc',
  'btc-to-bch'
] as const

const coinFile: Record<string, string> = {
  BTC: 'btc',
  ETH: 'eth',
  SOL: 'sol',
  LTC: 'ltc',
  DOGE: 'doge',
  BCH: 'bch'
}

function CoinMark({ ticker }: { ticker: string }) {
  const file = coinFile[ticker]
  if (!file) {
    return (
      <span className="inline-flex size-7 items-center justify-center rounded-full bg-[color-mix(in_oklab,var(--eyebrow)_18%,transparent)] text-[10px] font-bold text-[var(--eyebrow)]">
        {ticker.slice(0, 1)}
      </span>
    )
  }
  return <img src={`/networks/${file}.svg`} alt="" width={28} height={28} className="size-7 rounded-full" />
}

function TrustIcon({ name }: { name: (typeof points)[number] }) {
  const common = { width: 20, height: 20, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.7, 'aria-hidden': true }
  if (name === 'account') {
    return (
      <svg {...common}>
        <circle cx="12" cy="8" r="3.2" />
        <path d="M5.5 19.2c1.4-3 3.6-4.4 6.5-4.4s5.1 1.4 6.5 4.4" strokeLinecap="round" />
        <path d="M4 4l16 16" strokeLinecap="round" />
      </svg>
    )
  }
  if (name === 'kyc') {
    return (
      <svg {...common}>
        <path d="M12 3.5l7 3v5.2c0 4.2-2.8 7.2-7 8.8-4.2-1.6-7-4.6-7-8.8V6.5l7-3z" strokeLinejoin="round" />
        <path d="M9 12.2l2 2 4-4.2" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    )
  }
  if (name === 'keys') {
    return (
      <svg {...common}>
        <circle cx="8" cy="12" r="3.2" />
        <path d="M11 12h9.2M17.2 12v2.4M20.2 12v2.4" strokeLinecap="round" />
      </svg>
    )
  }
  return (
    <svg {...common}>
      <path d="M7 7h11M15 4l3 3-3 3M17 17H6M9 14l-3 3 3 3" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

function SectionTitle({ eyebrow, title, id }: { eyebrow: string; title: string; id: string }) {
  return (
    <div>
      <p className="eyebrow">{eyebrow}</p>
      <h2 id={id} className="text-txt-high-contrast mt-2 text-[1.65rem] leading-tight font-medium md:text-3xl">
        {title}
      </h2>
    </div>
  )
}

export async function HomePitch({ children }: { children?: React.ReactNode }) {
  const t = await getTranslations('home')
  const pairs = popularSlugs.map(slug => pairBySlug(slug)).filter((page): page is PairPage => !!page)

  return (
    <div>
      <Reveal>
        <section aria-labelledby="why-title" className="pitch-section mx-auto w-full max-w-6xl scroll-mt-20 px-4 py-12 md:py-20">
          <SectionTitle id="why-title" eyebrow={t('trustEyebrow')} title={t('whyLabel')} />
          <ul className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
            {points.map(key => (
              <li key={key} className="surface-card px-4 py-4">
                <span className="icon-chip">
                  <TrustIcon name={key} />
                </span>
                <div className="text-txt-high-contrast mt-3 text-sm font-semibold">{t(`why.${key}`)}</div>
                <p className="mt-1 text-xs leading-snug text-[var(--ink-muted)]">{t(`why.${key}Detail`)}</p>
              </li>
            ))}
          </ul>
          {children}
        </section>
      </Reveal>

      <Reveal>
        <section id="how" aria-labelledby="how-title" className="pitch-section pitch-how mx-auto w-full max-w-6xl scroll-mt-20 px-4 py-12 md:py-20">
          <SectionTitle id="how-title" eyebrow={t('howEyebrow')} title={t('how.title')} />
          <div className="relative mt-8">
            <div
              className="pointer-events-none absolute top-7 right-[18%] left-[18%] hidden h-px md:block"
              style={{ background: 'linear-gradient(90deg, transparent, var(--eyebrow), transparent)' }}
              aria-hidden="true"
            />
            <ol className="grid gap-4 md:grid-cols-3">
              {steps.map(step => (
                <li key={step} className="surface-card relative px-5 py-5">
                  <span className="step-num">{step}</span>
                  <div className="text-txt-high-contrast mt-4 text-base font-semibold">{t(`how.step${step}`)}</div>
                  <p className="mt-1 text-sm leading-snug text-[var(--ink-muted)]">{t(`how.step${step}Detail`)}</p>
                </li>
              ))}
            </ol>
          </div>
          <p className="mt-4 text-sm text-[var(--ink-muted)]">
            <a className="text-[var(--eyebrow)] underline underline-offset-2" href="/faq">
              {t('how.more')}
            </a>
          </p>
        </section>
      </Reveal>

      <Reveal>
        <section id="pairs" aria-labelledby="pairs-title" className="mx-auto w-full max-w-6xl scroll-mt-20 px-4 py-10 md:py-16">
          <SectionTitle id="pairs-title" eyebrow={t('pairsEyebrow')} title={t('pairsTitle')} />
          <ul className="mt-6 grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
            {pairs.map(page => (
              <li key={page.slug}>
                <a href={swapHref(page)} className="surface-card flex h-full items-center gap-2 px-3 py-3">
                  <CoinMark ticker={page.sell.ticker} />
                  <span className="text-txt-high-contrast min-w-0 text-sm font-semibold">
                    {page.sell.ticker}
                    <span className="px-1 text-[var(--ink-muted)]">→</span>
                    {page.buy.ticker}
                  </span>
                </a>
              </li>
            ))}
          </ul>
          <p className="mt-4 text-sm">
            <a className="text-[var(--eyebrow)] underline underline-offset-2" href="/swap">
              {t('pairsAll')}
            </a>
          </p>
        </section>
      </Reveal>

      <Reveal>
        <section id="faq" aria-labelledby="faq-title" className="mx-auto w-full max-w-3xl scroll-mt-20 px-4 py-10 md:py-16">
          <SectionTitle id="faq-title" eyebrow={t('faqEyebrow')} title={t('faqTitle')} />
          <div className="mt-6">
            <FaqList entries={faqEntries} />
          </div>
        </section>
      </Reveal>

      <Reveal>
        <section aria-labelledby="facts-title" className="mx-auto w-full max-w-3xl scroll-mt-20 px-4 py-10 md:py-16">
          <SectionTitle id="facts-title" eyebrow={t('factsEyebrow')} title={t('factsTitle')} />
          <table className="facts-table mt-6">
            <tbody>
              {factKeys.map(key => (
                <tr key={key}>
                  <th scope="row">{t(`facts.${key}`)}</th>
                  <td>{t(`facts.${key}Detail`)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      </Reveal>
    </div>
  )
}

export async function NetworkStat() {
  const count = await getNetworkSwapCount()
  if (count == null) return null

  const t = await getTranslations('home')

  return (
    <p className="mt-4 flex items-center gap-1.5 text-xs text-[var(--ink-muted)]">
      <Clover className="text-green-contrast size-3" />
      <span>{t('stat', { count: count.toLocaleString('en-US') })}</span>
    </p>
  )
}
