import Image from 'next/image'
import { stageStateLabel, type LaunchReport } from '@/lib/monero-launch'

export function LaunchTracker({
  report,
  shareUrl,
  intentUrl,
  trademark
}: {
  report: LaunchReport
  shareUrl: string
  intentUrl: string
  trademark: string
}) {
  return (
    <article className="xmr-panel">
      <div className="flex items-center gap-3">
        <Image src="/monero-symbol.png" alt="" width={48} height={48} className="h-12 w-12" />
        <p className="xmr-kicker">{report.eyebrow}</p>
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <h1 className="text-txt-high-contrast text-3xl font-medium tracking-tight sm:text-4xl">{report.headline}</h1>
        {report.badge ? <span className={`xmr-badge${report.badge === 'Live' ? ' is-live' : ''}`}>{report.badge}</span> : null}
      </div>
      <p className="mt-3 text-sm leading-relaxed text-[var(--ink-muted)] sm:text-base" role="status">
        {report.lede}
      </p>
      <dl className="xmr-facts mt-5">
        <div>
          <dt>Since the code shipped</dt>
          <dd>{report.daysLabel}</dd>
          <p>{report.daysNote}</p>
        </div>
        <div>
          <dt>THORNode</dt>
          <dd>
            <time dateTime={report.checkedAt}>{report.checkedLabel}</time>
          </dd>
          <p>{report.shippedLabel}</p>
        </div>
      </dl>
      <ol className="xmr-steps mt-6">
        {report.stages.map((stage, index) => (
          <li key={stage.id} className={`xmr-step is-${stage.state}`} aria-current={stage.state === 'current' ? 'step' : undefined}>
            <div className="xmr-rail">
              <span className="xmr-index" aria-hidden="true">
                {stage.state === 'done' ? '✓' : index + 1}
              </span>
              {index < report.stages.length - 1 ? <span className="xmr-line" aria-hidden="true" /> : null}
            </div>
            <div className="xmr-step-body">
              <p className="xmr-state">{stageStateLabel(stage.state)}</p>
              <h2>{stage.title}</h2>
              <p>{stage.detail}</p>
            </div>
          </li>
        ))}
      </ol>
      {report.privateOffer ? (
        <div className="mt-6">
          <div className="xmr-actions">
            <a className="xmr-cta" href={report.privateOffer.href}>
              {report.privateOffer.label}
            </a>
          </div>
          <p className="mt-2 text-sm leading-relaxed text-[var(--ink-muted)]">{report.privateOffer.note}</p>
        </div>
      ) : null}
      {report.ctas.length > 0 ? (
        <div className="xmr-actions mt-2">
          {report.ctas.map(cta => (
            <a key={cta.href} className={`xmr-cta${cta.label === 'Receive XMR' ? ' is-secondary' : ''}`} href={cta.href}>
              {cta.label}
            </a>
          ))}
        </div>
      ) : null}
      <div className="xmr-share">
        <a href={intentUrl} rel="noreferrer">
          Share on X
        </a>
        <a className="xmr-share-url" href={shareUrl}>
          {shareUrl}
        </a>
        <p>The share link changes when the status changes, so an old card is not reused.</p>
      </div>
      <p className="xmr-links">
        <a href="/nojs/monero">No-JavaScript version</a>
        <span aria-hidden="true"> · </span>
        <a href="/monero.md">Markdown</a>
        <span aria-hidden="true"> · </span>
        <a href="/guides/private-xmr">Private swap guide</a>
      </p>
      <p className="xmr-trademark">{trademark}</p>
    </article>
  )
}
