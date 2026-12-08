import { swapPath, type TimeAsset } from '@/lib/time-machine/assets'
import { compareSwap, type CompareFailure, type CompareResult } from '@/lib/time-machine/calc'
import { utcToday } from '@/lib/time-machine/dates'
import { DISCLAIMER, resultSentence } from '@/lib/time-machine/format'
import { getAssetSeries, seriesForDate } from '@/lib/time-machine/history'
import { parseQuery, type QueryFailure, type RawQuery } from '@/lib/time-machine/query'
import type { PriceSeries } from '@/lib/time-machine/series'

export type HistoryGap = {
  asset: TimeAsset
  side: 'from' | 'to'
  date: string
  series: PriceSeries[]
}

export type ComparisonFailure = QueryFailure | CompareFailure | { code: 'no_history'; gap: HistoryGap } | { code: 'missing_price'; gap: HistoryGap }

export type LoadedComparison =
  | {
      ok: true
      from: TimeAsset
      to: TimeAsset
      fromSeries: PriceSeries
      toSeries: PriceSeries
      result: CompareResult
      sentence: string
      swapHref: string | null
      disclaimer: string
    }
  | {
      ok: false
      failure: ComparisonFailure
    }

function sourceList(series: PriceSeries[]): string {
  if (!series.length) return 'None of the public price sources answered.'
  return series
    .map(item => {
      const window = item.windowNote ? ` ${item.windowNote}` : ''
      return `${item.label} covers ${item.firstDate} through ${item.lastDate}.${window}`
    })
    .join(' ')
}

export function failureMessage(failure: ComparisonFailure, from?: TimeAsset, to?: TimeAsset): string {
  if (failure.code === 'bad_amount') return 'Enter a USD amount greater than zero, up to one billion.'
  if (failure.code === 'bad_date') return 'Enter a real calendar date as YYYY-MM-DD.'
  if (failure.code === 'not_past') return `Pick a date before ${failure.today} (UTC). Today's price is still moving, and a same-day comparison is not a look back.`
  if (failure.code === 'same_asset') return 'Pick two different assets. Holding and swapping the same coin is the same path.'
  if (failure.code === 'unknown_asset') return `${failure.side === 'from' ? 'From' : 'To'} asset “${failure.ticker || 'blank'}” is not in this list.`
  if (failure.code === 'no_later_price') return `A price exists on ${failure.date}, but there is no later day where both assets were published. Later days are left blank.`
  if (failure.code === 'missing_start') {
    const name = failure.side === 'from' ? (from?.ticker ?? 'That asset') : (to?.ticker ?? 'That asset')
    if (!failure.firstDate) return `No daily USD price was published for ${name}. Nothing was filled in.`
    return `No daily USD price for ${name} on ${failure.date}. The series on hand starts ${failure.firstDate}. Earlier days are left blank.`
  }
  if (failure.code === 'no_history') {
    return `No public daily price source answered for ${failure.gap.asset.ticker}. Nothing was filled in.`
  }
  const earliest = [...failure.gap.series].sort((a, b) => (a.firstDate < b.firstDate ? -1 : 1))[0]
  const lead = earliest
    ? `No daily USD price for ${failure.gap.asset.ticker} on ${failure.gap.date}. The earliest price received is ${earliest.firstDate} (${earliest.label}).`
    : `No daily USD price for ${failure.gap.asset.ticker} on ${failure.gap.date}.`
  return `${lead} ${sourceList(failure.gap.series)} Nothing was filled in.`
}

export async function loadComparison(raw: RawQuery, now = Date.now()): Promise<LoadedComparison> {
  const today = utcToday(now)
  const parsed = parseQuery(raw, today)
  if ('code' in parsed) return { ok: false, failure: parsed }

  const [fromSeriesList, toSeriesList] = await Promise.all([getAssetSeries(parsed.from, parsed.date), getAssetSeries(parsed.to, parsed.date)])
  const fromSeries = seriesForDate(fromSeriesList, parsed.date)
  const toSeries = seriesForDate(toSeriesList, parsed.date)
  if (!fromSeries) {
    const gap = { asset: parsed.from, side: 'from' as const, date: parsed.date, series: fromSeriesList }
    return { ok: false, failure: fromSeriesList.length ? { code: 'missing_price', gap } : { code: 'no_history', gap } }
  }
  if (!toSeries) {
    const gap = { asset: parsed.to, side: 'to' as const, date: parsed.date, series: toSeriesList }
    return { ok: false, failure: toSeriesList.length ? { code: 'missing_price', gap } : { code: 'no_history', gap } }
  }

  const compared = compareSwap({
    amountUsd: parsed.amountUsd,
    date: parsed.date,
    today,
    from: fromSeries.points,
    to: toSeries.points
  })
  if ('code' in compared) return { ok: false, failure: compared }
  return {
    ok: true,
    from: parsed.from,
    to: parsed.to,
    fromSeries,
    toSeries,
    result: compared,
    sentence: resultSentence({ amountUsd: parsed.amountUsd, from: parsed.from, to: parsed.to, result: compared }),
    swapHref: swapPath(parsed.from, parsed.to),
    disclaimer: DISCLAIMER
  }
}
