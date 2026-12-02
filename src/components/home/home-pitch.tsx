import { getTranslations } from 'next-intl/server'
import { Clover, FeatureClover } from '@/components/clover'
import { getNetworkSwapCount } from '@/lib/network-stats'

const points = ['account', 'kyc', 'keys', 'native'] as const
const steps = ['1', '2', '3'] as const

export async function HomePitch() {
  const t = await getTranslations('home')

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-8 px-4 pb-4">
      <section aria-label={t('whyLabel')}>
        <ul className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {points.map(key => (
            <li key={key} className="bg-modal rounded-2xl border px-3 py-3">
              <div className="text-txt-high-contrast text-sm font-medium">{t(`why.${key}`)}</div>
              <p className="text-txt-label-small mt-1 text-xs leading-snug">{t(`why.${key}Detail`)}</p>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="how-it-works">
        <h2 id="how-it-works" className="text-txt-high-contrast text-sm font-medium">
          {t('how.title')}
        </h2>
        <ol className="mt-3 grid gap-2 sm:grid-cols-3">
          {steps.map(step => (
            <li key={step} className="bg-modal rounded-2xl border px-3.5 py-3.5">
              <div className="text-txt-label-small flex items-center gap-2 text-xs">
                <FeatureClover id={`how-${step}`} className="h-9 w-8" />
                <span>{step}</span>
              </div>
              <div className="text-txt-high-contrast mt-1 text-sm font-medium">{t(`how.step${step}`)}</div>
              <p className="text-txt-label-small mt-1 text-xs leading-snug">{t(`how.step${step}Detail`)}</p>
            </li>
          ))}
        </ol>
        <p className="text-txt-label-small mt-3 text-xs">
          <a className="underline" href="/faq">
            {t('how.more')}
          </a>
        </p>
      </section>
    </div>
  )
}

export async function NetworkStat() {
  const count = await getNetworkSwapCount()
  if (count == null) return null

  const t = await getTranslations('home')

  return (
    <p className="text-txt-label-small mx-auto flex w-full max-w-3xl items-center justify-center gap-1.5 px-4 text-center text-xs">
      <Clover className="text-green-contrast size-3" />
      <span>{t('stat', { count: count.toLocaleString('en-US') })}</span>
    </p>
  )
}
