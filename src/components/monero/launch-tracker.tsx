import Image from 'next/image'
import { CopyText } from '@/components/monero/copy-text'
import type { LaunchReport, MimirGate, StageMeter } from '@/lib/monero-launch'
import { stageStateLabel } from '@/lib/monero-stamp'

function meterPercent(meter: StageMeter): number {
  if (meter.max <= 0) return 0
  return Math.max(0, Math.min(100, Math.round((meter.value / meter.max) * 100)))
}

function Meter({ meter }: { meter: StageMeter }) {
  const percent = meterPercent(meter)
  return (
    <div
      className="xmr-meter"
      role="meter"
      aria-valuemin={0}
      aria-valuenow={meter.value}
      aria-valuemax={Math.max(meter.max, meter.value)}
      aria-label={meter.label}
    >
      <span style={{ width: `${percent}%` }} />
    </div>
  )
}

function dash(value: string | null | undefined): string {
  return value && value.length > 0 ? value : '—'
}

function Stats({ report }: { report: LaunchReport }) {
  const vote = report.gates.find(gate => gate.key === 'ENABLEMONOVAULTKEYGEN')
  const voteValue =
    vote?.toward != null && vote.required != null ? `${vote.toward.toLocaleString('en-US')} / ${vote.required.toLocaleString('en-US')}` : null
  const churn =
    report.churn.blocksRemaining == null
      ? null
      : report.churn.migrating
        ? 'Migrating'
        : report.churn.blocksRemaining > 0
          ? (report.churn.etaLabel ?? `${report.churn.blocksRemaining.toLocaleString('en-US')} blocks`)
          : 'Height reached'
  const pool =
    report.pool.listed == null ? null : report.pool.listed ? (report.pool.status ?? 'Listed') : 'Not listed'
  const nodes =
    report.nodes.state === 'ready' && report.nodes.ready != null && report.nodes.active != null
      ? `${report.nodes.ready.toLocaleString('en-US')} / ${report.nodes.active.toLocaleString('en-US')}`
      : null
  return (
    <dl className="xmr-facts mt-5">
      <div>
        <dt>Active nodes on v{report.nodes.floor}+</dt>
        <dd>{dash(nodes)}</dd>
        <p>{report.nodes.percent != null ? `${report.nodes.percent}% of active nodes` : 'Not checked'}</p>
      </div>
      <div>
        <dt>Keygen votes</dt>
        <dd>{dash(voteValue)}</dd>
        <p>{vote?.statusLabel ?? 'Not checked'}</p>
      </div>
      <div>
        <dt>Next churn</dt>
        <dd>{dash(churn)}</dd>
        <p>{report.churn.paused == null ? 'Not checked' : report.churn.paused ? 'Churning is paused' : 'Churning is not paused'}</p>
      </div>
      <div>
        <dt>XMR.XMR pool</dt>
        <dd>{dash(pool)}</dd>
        <p>
          {report.pool.depthAsset || report.pool.depthRune
            ? `${report.pool.depthAsset ?? '—'} XMR · ${report.pool.depthRune ?? '—'} RUNE`
            : report.pool.listed === false
              ? 'No pool depth yet'
              : 'Not checked'}
        </p>
      </div>
    </dl>
  )
}

function voteSummary(gate: MimirGate): string {
  if (!gate.votesKnown) return 'Votes not checked.'
  if (gate.votes.length === 0) return 'No active node has voted.'
  const buckets = gate.votes.map(bucket => `${bucket.count.toLocaleString('en-US')} voting ${bucket.value.toLocaleString('en-US')}`).join(', ')
  const inactive =
    gate.inactiveVotes != null && gate.inactiveVotes > 0
      ? ` ${gate.inactiveVotes.toLocaleString('en-US')} from nodes that are not active are not counted.`
      : ''
  return `${buckets}.${inactive}`
}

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
  const voters = report.voters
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
      <p className="mt-2 text-sm text-[var(--ink-muted)]">
        <time dateTime={report.checkedAt}>{report.checkedLabel}</time>
        {report.missing.length > 0 && report.ok ? ` · Not checked: ${report.missing.join(', ')}` : null}
      </p>
      <Stats report={report} />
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
              {stage.meter ? (
                <>
                  <Meter meter={stage.meter} />
                  <p className="xmr-meter-label">{stage.meter.label}</p>
                </>
              ) : null}
            </div>
          </li>
        ))}
      </ol>
      {report.gates.length > 0 ? (
        <section className="xmr-gates" aria-label="Mimir gates">
          <h2>Mimir gates</h2>
          <ul>
            {report.gates.map(gate => (
              <li key={gate.key}>
                <div className="xmr-gate-top">
                  <code>{gate.key}</code>
                  <span className={`xmr-pill${gate.open ? ' is-open' : ''}`}>{gate.statusLabel}</span>
                </div>
                <p className="xmr-gate-kind">
                  {gate.kind === 'economic' ? 'Economic · two thirds of active nodes' : 'Operational · minimum matching votes'}
                  {gate.effectiveKnown ? ` · effective ${gate.effective == null ? 'not set' : gate.effective.toLocaleString('en-US')}` : ''}
                  {gate.required != null ? ` · ${gate.required.toLocaleString('en-US')} required` : ''}
                </p>
                <p>{gate.explanation}</p>
                <p>{voteSummary(gate)}</p>
                {gate.meter ? (
                  <>
                    <Meter meter={gate.meter} />
                    <p className="xmr-meter-label">{gate.meter.label}</p>
                  </>
                ) : null}
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      {voters && voters.length > 0 ? (
        <details className="xmr-voters">
          <summary>
            {voters.length.toLocaleString('en-US')} {voters.length === 1 ? 'node has' : 'nodes have'} voted to enable XMR keygen
          </summary>
          <ul>
            {voters.map(voter => (
              <li key={voter.address}>
                <span className="xmr-addr">{voter.address}</span>
                <span>{voter.version ?? '—'}</span>
                <span>{voter.bondRune ? `${voter.bondRune} RUNE` : '—'}</span>
              </li>
            ))}
          </ul>
        </details>
      ) : null}
      {report.pool.inbound === 'listed' && report.pool.inboundAddress ? (
        <div className="xmr-inbound">
          <p>XMR inbound address</p>
          <code>{report.pool.inboundAddress}</code>
          <CopyText text={report.pool.inboundAddress} label="Copy address" />
        </div>
      ) : null}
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
      <dl className="xmr-facts mt-6">
        <div>
          <dt>Since the code shipped</dt>
          <dd>{report.daysLabel}</dd>
          <p>{report.daysNote}</p>
        </div>
        <div>
          <dt>Code</dt>
          <dd>{report.shippedLabel}</dd>
          <p>The day count is not a launch date.</p>
        </div>
      </dl>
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
