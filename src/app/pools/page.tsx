import type { Metadata } from 'next'
import { Footer } from '@/components/footer/footer'
import { Header } from '@/components/header/header'
import { AppConfig } from '@/config'
import { buildPageMetadata } from '@/lib/page-metadata'
import { loadPoolBoard } from '@/lib/pools/load'
import { formatRatio, formatRunePrice, formatUsd, parsePoolSort, parseSortDir, poolTotals, sortPoolRows, type PoolSort } from '@/lib/pools/stats'

export const revalidate = 60

const title = 'THORChain pool stats'
const description = 'Depth, 24h volume, APR, and status for every THORChain pool published by Midgard or THORNode. No account. ZEC is omitted. XMR is shown only when a real pool exists, and this site does not swap it.'
const canonical = `${AppConfig.baseUrl}/pools`

export const metadata: Metadata = {
  ...buildPageMetadata({ title, description }),
  alternates: { canonical },
  openGraph: { ...buildPageMetadata({ title, description }).openGraph, url: canonical }
}

const COLUMNS: { sort: PoolSort; label: string; numeric: boolean }[] = [
  { sort: 'asset', label: 'Asset', numeric: false },
  { sort: 'status', label: 'Status', numeric: false },
  { sort: 'depth', label: 'Depth', numeric: true },
  { sort: 'volume', label: '24h volume', numeric: true },
  { sort: 'apr', label: 'APR', numeric: true },
  { sort: 'apy', label: 'APY', numeric: true },
  { sort: 'earnings', label: 'Earnings', numeric: true }
]

function sortHref(sort: PoolSort, current: PoolSort, dir: 'asc' | 'desc'): string {
  const next = current === sort && dir === 'desc' ? 'asc' : 'desc'
  return `/pools?sort=${sort}&dir=${next}`
}

export default async function PoolsPage({ searchParams }: { searchParams: Promise<{ sort?: string; dir?: string }> }) {
  const params = await searchParams
  const sort = parsePoolSort(params.sort)
  const dir = parseSortDir(params.dir, sort)
  const board = await loadPoolBoard()
  const rows = sortPoolRows(board.rows, sort, dir)
  const totals = poolTotals(rows)
  const paused = board.chains.filter(chain => chain.trading === 'paused' || chain.signing === 'paused')
  const xmr = rows.some(row => row.xmr)

  return (
    <main className="bg-body min-h-screen">
      <Header />
      <div className="mx-auto w-full max-w-6xl px-4 py-8 pb-28">
        <p className="text-xs font-medium tracking-[0.16em] text-[var(--eyebrow)] uppercase">THORChain</p>
        <h1 className="text-txt-high-contrast mt-3 text-3xl font-semibold tracking-tight sm:text-4xl">Pool stats</h1>
        <p className="text-txt-med-contrast mt-3 max-w-3xl text-sm leading-relaxed sm:text-base">
          Every pool the public endpoints returned, with depth in USD. This page does not add or withdraw liquidity. That form stays at{' '}
          <a className="text-[var(--eyebrow)] underline underline-offset-2" href="/pool">
            /pool
          </a>
          .
        </p>
        {paused.length ? (
          <aside className="mt-4 rounded-2xl border border-[var(--gold-edge)] bg-[color-mix(in_oklab,var(--eyebrow)_10%,transparent)] px-4 py-3 text-sm leading-relaxed text-[var(--leah)]">
            <strong>Chain pause.</strong>{' '}
            {paused.map(chain => `${chain.chain} ${chain.trading === 'paused' ? 'trading paused' : 'trading'} · ${chain.signing === 'paused' ? 'signing paused' : 'signing'}`).join('; ')}
            .{' '}
            <a className="text-[var(--eyebrow)] underline underline-offset-2" href="/rescue">
              Open rescue
            </a>{' '}
            if a swap is stuck.
          </aside>
        ) : (
          <p className="text-txt-med-contrast mt-4 text-sm">{board.pausesKnown ? 'No listed chain is paused for trading or signing.' : 'Chain pause status was not available.'}</p>
        )}
        {xmr ? (
          <aside className="mt-4 rounded-2xl border border-[var(--gold-edge)] bg-[color-mix(in_oklab,var(--eyebrow)_10%,transparent)] px-4 py-3 text-sm leading-relaxed text-[var(--leah)]">
            <strong>XMR.</strong> THORChain published an XMR pool, so it is listed here. Leprechaun Swap does not swap XMR on THORChain.{' '}
            <a href="/sell-XMR-buy-BTC?private=true">XMR · Private swaps</a> are a separate route through kyc.rip.
          </aside>
        ) : null}
        <div className="mt-6 grid gap-3 sm:grid-cols-3">
          <div className="rounded-2xl border border-[var(--hairline)] bg-[var(--lawrence)] px-4 py-3">
            <p className="text-txt-med-contrast text-xs">Total value locked</p>
            <p className="text-txt-high-contrast mt-1 text-2xl font-semibold tabular-nums">{formatUsd(totals.tvlUsd)}</p>
            <p className="text-txt-med-contrast text-xs">Sum of pool depths</p>
          </div>
          <div className="rounded-2xl border border-[var(--hairline)] bg-[var(--lawrence)] px-4 py-3">
            <p className="text-txt-med-contrast text-xs">24h volume</p>
            <p className="text-txt-high-contrast mt-1 text-2xl font-semibold tabular-nums">{formatUsd(totals.volume24hUsd)}</p>
            <p className="text-txt-med-contrast text-xs">{board.midgard ? 'Midgard' : 'Waiting on Midgard'}</p>
          </div>
          <div className="rounded-2xl border border-[var(--hairline)] bg-[var(--lawrence)] px-4 py-3">
            <p className="text-txt-med-contrast text-xs">RUNE price</p>
            <p className="text-txt-high-contrast mt-1 text-2xl font-semibold tabular-nums">{formatRunePrice(board.runePriceUsd)}</p>
            <p className="text-txt-med-contrast text-xs">{totals.count} pools</p>
          </div>
        </div>
        {board.error ? (
          <p className="mt-6 rounded-2xl border border-[var(--hairline)] bg-[var(--lawrence)] px-4 py-3 text-sm" role="status">
            {board.error} Nothing below is a made-up pool.
          </p>
        ) : (
          <div className="mt-6 overflow-x-auto rounded-3xl border border-[var(--hairline)] bg-[var(--lawrence)]">
            <table className="w-full min-w-[52rem] text-left text-sm">
              <thead className="text-txt-med-contrast text-xs">
                <tr>
                  {COLUMNS.map(column => (
                    <th key={column.sort} className={`px-4 py-3 font-medium ${column.numeric ? 'text-right' : ''}`} aria-sort={sort === column.sort ? (dir === 'asc' ? 'ascending' : 'descending') : 'none'}>
                      <a className="underline underline-offset-2" href={sortHref(column.sort, sort, dir)}>
                        {column.label}
                        {sort === column.sort ? (dir === 'asc' ? ' ↑' : ' ↓') : ''}
                      </a>
                    </th>
                  ))}
                  <th className="px-4 py-3 text-right font-medium">Savers</th>
                  <th className="px-4 py-3 text-right font-medium">Synth</th>
                </tr>
              </thead>
              <tbody>
                {rows.map(row => (
                  <tr key={row.asset} className="border-t border-[var(--hairline)]">
                    <td className="px-4 py-3">
                      <span className="inline-flex items-center gap-2">
                        {row.icon ? (
                          // Local chain mark. The ticker is the accessible name.
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={row.icon} alt="" width={20} height={20} className="h-5 w-5 rounded-full" />
                        ) : (
                          <span className="bg-modal inline-flex h-5 w-5 items-center justify-center rounded-full text-[10px]">{row.chain.slice(0, 1)}</span>
                        )}
                        <span>
                          <span className="text-txt-high-contrast font-semibold">{row.ticker}</span>
                          <span className="text-txt-med-contrast"> · {row.asset}</span>
                          {row.xmr ? <span className="text-txt-med-contrast block text-xs">Not a THORChain swap. Private tab via kyc.rip</span> : null}
                        </span>
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      {row.status}
                      {row.tradingHalted ? <span className="text-txt-med-contrast block text-xs">trading halted</span> : null}
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums">{formatUsd(row.depthUsd)}</td>
                    <td className="px-4 py-3 text-right tabular-nums">{formatUsd(row.volume24hUsd)}</td>
                    <td className="px-4 py-3 text-right tabular-nums">{formatRatio(row.apr)}</td>
                    <td className="px-4 py-3 text-right tabular-nums">{formatRatio(row.apy)}</td>
                    <td className="px-4 py-3 text-right tabular-nums">{formatUsd(row.earningsUsd)}</td>
                    <td className="px-4 py-3 text-right tabular-nums">
                      {row.saversApr === null && row.saversDepthUsd === null ? '—' : `${formatRatio(row.saversApr)} · ${formatUsd(row.saversDepthUsd)}`}
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums">
                      {formatUsd(row.synthSupplyUsd)}
                      {row.synthMintPaused ? <span className="text-txt-med-contrast block text-xs">mint paused</span> : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <p className="text-txt-med-contrast mt-4 text-sm leading-relaxed">{board.note}</p>
        <p className="mt-4 text-sm">
          <a className="text-[var(--eyebrow)] underline underline-offset-2" href={`/nojs/pools?sort=${sort}&dir=${dir}`}>
            No-JavaScript snapshot
          </a>
          <span className="text-txt-med-contrast"> · </span>
          <a className="text-[var(--eyebrow)] underline underline-offset-2" href="/pools.md">
            Markdown
          </a>
          <span className="text-txt-med-contrast"> · </span>
          <a className="text-[var(--eyebrow)] underline underline-offset-2" href="/status">
            Network status
          </a>
        </p>
      </div>
      <Footer />
    </main>
  )
}
