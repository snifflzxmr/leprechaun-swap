import { Footer } from '@/components/footer/footer'
import { warrantCanary } from '@/content/warrant-canary'
import { getTranslations } from 'next-intl/server'
import { deploymentBuild, publicSourceRepo, shortCommit } from '@/lib/deployment'
import { buildPageMetadata } from '@/lib/page-metadata'

export const revalidate = 86_400

export async function generateMetadata() {
  const t = await getTranslations('proof')
  return buildPageMetadata({ title: t('title'), description: t('description') })
}

export default async function PrivacyProofPage() {
  const t = await getTranslations('proof')
  const build = deploymentBuild()
  const source = await publicSourceRepo()

  return (
    <>
      <div className="mx-auto max-w-2xl px-6 pt-6 pb-28">
        <h1 className="text-txt-high-contrast text-3xl font-semibold">{t('title')}</h1>
        <p className="mt-4 text-sm leading-relaxed text-[var(--ink-muted)]">{t('intro')}</p>

        <h2 className="text-txt-high-contrast mt-8 text-xl font-semibold">{t('doesNotTitle')}</h2>
        <ul className="mt-3 list-disc space-y-2 ps-5 text-sm leading-relaxed text-[var(--ink-muted)]">
          <li>{t('noAccount')}</li>
          <li>{t('noKyc')}</li>
          <li>{t('noAnalytics')}</li>
          <li>{t('noLog')}</li>
        </ul>

        <h2 className="text-txt-high-contrast mt-8 text-xl font-semibold">{t('doesTitle')}</h2>
        <ul className="mt-3 list-disc space-y-2 ps-5 text-sm leading-relaxed text-[var(--ink-muted)]">
          <li>{t('cookie')}</li>
          <li>{t('device')}</li>
          <li>{t('quotes')}</li>
          <li>{t('rateLimit')}</li>
          <li>{t('host')}</li>
        </ul>

        <h2 className="text-txt-high-contrast mt-8 text-xl font-semibold">{t('buildTitle')}</h2>
        <dl className="mt-3 space-y-3 text-sm">
          <div>
            <dt className="text-txt-label-small">{t('commitLabel')}</dt>
            <dd className="text-txt-high-contrast mt-1 font-mono break-all">
              {build.commit ? (
                <>
                  <span className="font-semibold">{shortCommit(build.commit)}</span>
                  <span className="text-txt-label-small mt-1 block text-xs">{build.commit}</span>
                </>
              ) : (
                t('commitMissing')
              )}
            </dd>
          </div>
          <div>
            <dt className="text-txt-label-small">{t('builtLabel')}</dt>
            <dd className="text-txt-high-contrast mt-1 font-mono">{build.builtAt ?? t('builtMissing')}</dd>
          </div>
          {build.ref && (
            <div>
              <dt className="text-txt-label-small">{t('refLabel')}</dt>
              <dd className="text-txt-high-contrast mt-1 font-mono">{build.ref}</dd>
            </div>
          )}
          <div>
            <dt className="text-txt-label-small">{t('sourceLabel')}</dt>
            <dd className="mt-1 text-[var(--ink-muted)]">
              {source ? (
                <>
                  {t('sourceBody')}{' '}
                  <a href={source} className="text-txt-high-contrast underline underline-offset-2" rel="noopener noreferrer">
                    {source}
                  </a>
                </>
              ) : (
                t('sourceOmitted')
              )}
            </dd>
          </div>
        </dl>

        <h2 className="text-txt-high-contrast mt-8 text-xl font-semibold">{t('canaryTitle')}</h2>
        <div className="border-jacob/40 bg-jacob/10 mt-3 rounded-2xl border p-4 text-sm leading-relaxed">
          <p className="text-txt-high-contrast font-medium">{warrantCanary.signed ? t('canarySignedNote') : t('canaryInvalid')}</p>
          <p className="text-txt-label-small mt-3">
            {t('canaryDate')}: <span className="text-txt-high-contrast font-mono">{warrantCanary.date}</span>
          </p>
          <pre className="text-txt-high-contrast mt-3 font-sans text-sm leading-relaxed whitespace-pre-wrap">{warrantCanary.statement}</pre>
        </div>
      </div>
      <Footer minimal />
    </>
  )
}
