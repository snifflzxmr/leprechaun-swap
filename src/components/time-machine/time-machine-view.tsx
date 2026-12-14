import { TIME_ASSETS } from '@/lib/time-machine/assets'
import { TimeChart } from '@/components/time-machine/time-chart'
import { CopyLink } from '@/components/time-machine/copy-link'
import { addDays, addMonths, datePresets, formatLongDate, utcToday } from '@/lib/time-machine/dates'
import { DISCLAIMER, LOG_NOTE, formatPct, formatQty, formatUsd, resultQuery, shareText, timeSharePage, timeShareStamp, xShareUrl } from '@/lib/time-machine/format'
import { failureMessage, type LoadedComparison } from '@/lib/time-machine/load'
import type { RawQuery } from '@/lib/time-machine/query'

const fieldClass =
  'border-[var(--gold-edge)] bg-[var(--inset)] text-txt-high-contrast min-h-12 w-full rounded-xl border px-3 text-base'

function options(selected: string) {
  const known = TIME_ASSETS.some(asset => asset.ticker === selected)
  return (
    <>
      {!known && selected ? <option value={selected}>{selected}</option> : null}
      {TIME_ASSETS.map(asset => (
        <option key={asset.ticker} value={asset.ticker}>
          {asset.ticker}
          {asset.ticker === 'XMR' ? ' — not swappable here' : ''}
        </option>
      ))}
    </>
  )
}

export function TimeMachineView({
  origin,
  linkOrigin = origin,
  raw,
  loaded
}: {
  origin: string
  linkOrigin?: string
  raw: RawQuery | null
  loaded: LoadedComparison | null
}) {
  const today = utcToday()
  const form = {
    amount: raw ? raw.amount : '500',
    from: raw?.from || 'ETH',
    to: raw?.to || 'XMR',
    date: raw?.date || addMonths(today, -12)
  }
  const presets = datePresets(today)
  const result = loaded?.ok ? loaded : null
  const failure = loaded && !loaded.ok ? loaded.failure : null
  const query = resultQuery({
    amount: result ? String(result.result.amountUsd) : form.amount,
    from: result ? result.from.ticker : form.from,
    to: result ? result.to.ticker : form.to,
    date: result ? result.result.date : form.date
  })
  const stamp = result
    ? timeShareStamp({
        date: result.result.date,
        differencePct: result.result.differencePct,
        swapUsd: result.result.swapUsd,
        holdUsd: result.result.holdUsd
      })
    : ''
  const pageUrl = result ? timeSharePage(linkOrigin, query, stamp) : `${linkOrigin}/time-machine?${query}`
  const unfurlUrl = result ? timeSharePage(origin, query, stamp) : `${origin}/time-machine?${query}`
  const cardUrl = `/time-machine/card?${query}`
  const involvesXmr = form.from === 'XMR' || form.to === 'XMR' || result?.from.ticker === 'XMR' || result?.to.ticker === 'XMR'

  return (
    <div>
      <form key={`${form.amount}|${form.from}|${form.to}|${form.date}`} method="get" action="/time-machine" className="mt-6 rounded-3xl border border-[var(--hairline)] bg-[var(--lawrence)] p-4 sm:p-6">
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="text-txt-high-contrast grid gap-1.5 text-sm font-medium sm:col-span-2">
            USD amount
            <input name="amount" inputMode="decimal" autoComplete="off" required defaultValue={form.amount} className={fieldClass} />
          </label>
          <label className="text-txt-high-contrast grid gap-1.5 text-sm font-medium">
            From
            <select name="from" defaultValue={form.from} className={fieldClass}>
              {options(form.from)}
            </select>
          </label>
          <label className="text-txt-high-contrast grid gap-1.5 text-sm font-medium">
            To
            <select name="to" defaultValue={form.to} className={fieldClass}>
              {options(form.to)}
            </select>
          </label>
          <label className="text-txt-high-contrast grid gap-1.5 text-sm font-medium sm:col-span-2">
            Date (UTC)
            <input name="date" type="date" required max={addDays(today, -1)} defaultValue={form.date} className={fieldClass} />
          </label>
        </div>
        <button type="submit" className="mt-4 inline-flex min-h-12 w-full items-center justify-center rounded-full bg-[var(--eyebrow)] px-5 text-sm font-semibold text-[#1a1204] sm:w-auto">
          Look back
        </button>
        <div className="mt-4 flex gap-2 overflow-x-auto pb-1">
          {presets.map(preset => (
            <a
              key={preset.id}
              href={`/time-machine?${resultQuery({ amount: form.amount || '500', from: form.from, to: form.to, date: preset.date })}`}
              title={preset.hint}
              className="inline-flex min-h-11 shrink-0 items-center rounded-full border border-[var(--gold-edge)] px-3 text-sm text-[var(--leah)]"
            >
              {preset.label}
            </a>
          ))}
        </div>
        <p className="text-txt-med-contrast mt-3 text-xs leading-relaxed">Dates are UTC. The presets only change the date. {DISCLAIMER}</p>
      </form>

      {failure ? (
        <div role="alert" className="mt-4 rounded-2xl border border-[var(--gold-edge)] bg-[color-mix(in_oklab,var(--eyebrow)_10%,transparent)] px-4 py-3 text-sm leading-relaxed text-[var(--leah)]">
          {failureMessage(failure)}
        </div>
      ) : null}

      {result ? (
        <section className="mt-6 rounded-3xl border border-[var(--hairline)] bg-[var(--lawrence)] p-4 sm:p-6">
          <p className="text-txt-high-contrast text-lg leading-relaxed font-medium sm:text-xl">{result.sentence}</p>
          <p className="mt-3 text-3xl font-semibold tracking-tight text-[var(--eyebrow)]">
            {formatPct(result.result.differencePct)} <span className="text-txt-med-contrast text-base font-medium">versus holding {result.from.ticker}</span>
          </p>
          <TimeChart points={result.result.points} fromTicker={result.from.ticker} toTicker={result.to.ticker} />
          <dl className="mt-5 grid gap-3 text-sm sm:grid-cols-2">
            <div className="flex justify-between gap-3 border-b border-[var(--hairline)] pb-2">
              <dt className="text-txt-med-contrast">{result.from.ticker} on {formatLongDate(result.result.date)}</dt>
              <dd>{formatUsd(result.result.fromPriceThen)}</dd>
            </div>
            <div className="flex justify-between gap-3 border-b border-[var(--hairline)] pb-2">
              <dt className="text-txt-med-contrast">{result.to.ticker} on {formatLongDate(result.result.date)}</dt>
              <dd>{formatUsd(result.result.toPriceThen)}</dd>
            </div>
            <div className="flex justify-between gap-3 border-b border-[var(--hairline)] pb-2">
              <dt className="text-txt-med-contrast">{result.from.ticker} held</dt>
              <dd>{formatQty(result.result.fromQty)}</dd>
            </div>
            <div className="flex justify-between gap-3 border-b border-[var(--hairline)] pb-2">
              <dt className="text-txt-med-contrast">{result.to.ticker} from the swap</dt>
              <dd>{formatQty(result.result.toQty)}</dd>
            </div>
            <div className="flex justify-between gap-3 border-b border-[var(--hairline)] pb-2">
              <dt className="text-txt-med-contrast">Hold value {result.result.endDate === result.result.today ? 'today' : `on ${formatLongDate(result.result.endDate)}`}</dt>
              <dd>{formatUsd(result.result.holdUsd)}</dd>
            </div>
            <div className="flex justify-between gap-3 border-b border-[var(--hairline)] pb-2">
              <dt className="text-txt-med-contrast">Swap value {result.result.endDate === result.result.today ? 'today' : `on ${formatLongDate(result.result.endDate)}`}</dt>
              <dd>{formatUsd(result.result.swapUsd)}</dd>
            </div>
          </dl>
          <p className="text-txt-med-contrast mt-4 text-sm leading-relaxed">
            {result.from.ticker}: {result.fromSeries.label}
            {result.fromSeries.stale ? ' (saved copy, live source did not answer)' : ''}, {result.fromSeries.firstDate} through {result.fromSeries.lastDate}. {result.to.ticker}: {result.toSeries.label}
            {result.toSeries.stale ? ' (saved copy, live source did not answer)' : ''}, {result.toSeries.firstDate} through {result.toSeries.lastDate}. Each point is the last published price on that UTC date. {DISCLAIMER}
          </p>
          {result.swapHref ? (
            <p className="mt-4 text-sm">
              <a href={result.swapHref} className="text-[var(--eyebrow)] underline underline-offset-2">
                Try this swap now
              </a>
              <span className="text-txt-med-contrast"> · opens the form with this pair. The quote there includes fees. This page does not.</span>
            </p>
          ) : involvesXmr ? (
            <p className="text-txt-med-contrast mt-4 text-sm leading-relaxed">Leprechaun Swap cannot swap XMR. This is a price comparison only.</p>
          ) : null}
          <div className="mt-6 border-t border-[var(--hairline)] pt-4">
            <h2 className="text-txt-high-contrast text-lg font-semibold">Share this look back</h2>
            <p className="text-txt-med-contrast mt-1 text-sm">The card shows the amount, the assets, the date, and the two outcomes. It has no account and no address.</p>
            {/* Generated for this query, so it is not a static import. */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={cardUrl} alt="Share card for this comparison" width={1200} height={630} className="mt-4 h-auto w-full rounded-2xl border border-[var(--hairline)]" />
            <div className="mt-4 flex flex-col gap-2 sm:flex-row">
              <a
                href={xShareUrl(shareText(result.sentence, result.result.differencePct), unfurlUrl)}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-11 items-center justify-center rounded-full bg-[var(--eyebrow)] px-4 text-sm font-semibold text-[#1a1204]"
              >
                Share on X
              </a>
            </div>
            <CopyLink url={pageUrl} />
          </div>
        </section>
      ) : null}
      <p className="text-txt-med-contrast mt-4 text-xs leading-relaxed">{LOG_NOTE}</p>
    </div>
  )
}
