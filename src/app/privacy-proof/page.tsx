import { CopyCommands } from '@/components/copy-commands'
import { Footer } from '@/components/footer/footer'
import { PlainSiteHeader } from '@/components/plain-site-header'
import { getTranslations } from 'next-intl/server'
import { deploymentBuild, publicSourceRepo, shortCommit } from '@/lib/deployment'
import { buildPageMetadata } from '@/lib/page-metadata'
import {
  CANARY_PATH,
  CANARY_STATEMENT,
  GPG_VERIFY_SNIPPET,
  PGP_FINGERPRINT,
  PGP_KEY_PATH,
  PGP_UID,
  WARRANT_CANARY_DATE,
  WARRANT_CANARY_DATE_LABEL,
  WARRANT_CANARY_NEXT_UPDATE,
  WARRANT_CANARY_NEXT_UPDATE_LABEL,
  WARRANT_CANARY_TITLE
} from '@/lib/warrant-canary'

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
    <main className="bg-body min-h-screen">
      <PlainSiteHeader />
      <div className="proof-sheet mx-auto mt-6 mb-28 w-[min(42rem,calc(100%-2rem))] px-6 py-8 md:mt-12 md:px-10 md:py-12">
        <h1 className="text-txt-high-contrast text-3xl font-semibold">{t('title')}</h1>
        <p className="mt-4 text-sm leading-relaxed text-[var(--ink-muted)]">{t('intro')}</p>

        <h2 id="canary" className="text-txt-high-contrast mt-8 text-xl font-semibold">
          {WARRANT_CANARY_TITLE}
        </h2>
        <p className="mt-3 text-sm leading-relaxed text-[var(--ink-muted)]">
          Clearsigned by {PGP_UID}. Statement date <time dateTime={WARRANT_CANARY_DATE}>{WARRANT_CANARY_DATE_LABEL}</time>. Re-signed monthly. Next
          update on or before <time dateTime={WARRANT_CANARY_NEXT_UPDATE}>{WARRANT_CANARY_NEXT_UPDATE_LABEL}</time>.
        </p>
        <dl className="mt-3 space-y-3 text-sm">
          <div>
            <dt className="text-txt-label-small">Fingerprint</dt>
            <dd translate="no" className="text-txt-high-contrast mt-1 font-mono break-all">
              {PGP_FINGERPRINT}
            </dd>
          </div>
          <div>
            <dt className="text-txt-label-small">Clearsigned canary</dt>
            <dd className="mt-1">
              <a href={CANARY_PATH} className="text-txt-high-contrast underline underline-offset-2">
                {CANARY_PATH}
              </a>
            </dd>
          </div>
          <div>
            <dt className="text-txt-label-small">Public key</dt>
            <dd className="mt-1">
              <a href={PGP_KEY_PATH} className="text-txt-high-contrast underline underline-offset-2">
                {PGP_KEY_PATH}
              </a>
            </dd>
          </div>
        </dl>
        <pre translate="no" className="mt-4 overflow-x-auto rounded-2xl bg-[var(--inset)] p-4 font-mono text-[11px] leading-relaxed whitespace-pre text-[var(--txt-high-contrast)] sm:text-xs">{CANARY_STATEMENT}</pre>
        <p className="mt-6 text-sm leading-relaxed text-[var(--ink-muted)]">Verify the signature:</p>
        <pre translate="no" className="mt-3 overflow-x-auto rounded-2xl bg-[var(--inset)] p-4 font-mono text-[11px] leading-relaxed whitespace-pre text-[var(--txt-high-contrast)] sm:text-xs">{GPG_VERIFY_SNIPPET}</pre>
        <CopyCommands text={GPG_VERIFY_SNIPPET} />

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
          <li>{t('historyControl')}</li>
          <li>{t('alerts')}</li>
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
        <p className="mt-6 text-sm">
          <a href="/verify" className="text-txt-high-contrast underline underline-offset-2">
            Verify this build
          </a>
        </p>
      </div>
      <Footer minimal />
    </main>
  )
}
