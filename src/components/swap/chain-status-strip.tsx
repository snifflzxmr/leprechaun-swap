'use client'

import { useTranslations } from 'next-intl'
import { useChainStatus } from '@/hooks/use-chain-status'
import { useXmrSwapsEnabled } from '@/hooks/use-xmr-swaps'
import { pausedNetworks, type ChainLive } from '@/lib/chain-status'
import { withoutXmr } from '@/lib/xmr'
import { cn } from '@/lib/utils'

function networkLabel(t: (key: string) => string, network: 'thor' | 'maya') {
  return network === 'thor' ? t('status.thor') : t('status.maya')
}

export function ChainStatusStrip() {
  const t = useTranslations('swap')
  const { rows, ready } = useChainStatus()
  const xmrEnabled = useXmrSwapsEnabled()
  const visible = withoutXmr(rows, xmrEnabled)
  if (!ready || visible.length === 0) return null

  const paused = visible.filter(row => pausedNetworks(row).length > 0 && [row.thor, row.maya].every(flag => flag === 'absent' || flag === 'paused'))
  const up = visible.length - paused.length
  const summary = paused.length
    ? t('status.summaryPaused', { count: up, names: paused.map(row => row.chain).join(', ') })
    : t('status.summaryUp', { count: up })

  return (
    <details className="mb-3 rounded-2xl border border-[var(--surface-border)] bg-[color-mix(in_oklab,var(--modal)_88%,transparent)] px-3 py-2">
      <summary className="text-txt-high-contrast cursor-pointer text-sm font-semibold">{summary}</summary>
      <ul className="mt-2 grid grid-cols-1 gap-1 min-[420px]:grid-cols-2" aria-label={t('status.title')}>
        {visible.map(row => (
          <ChainRow key={row.chain} row={row} />
        ))}
      </ul>
    </details>
  )
}

function ChainRow({ row }: { row: ChainLive }) {
  const t = useTranslations('swap')
  const paused = pausedNetworks(row)
  const fully = paused.length > 0 && [row.thor, row.maya].every(flag => flag === 'absent' || flag === 'paused')
  const bits = (['thor', 'maya'] as const)
    .filter(network => row[network] !== 'absent')
    .map(network => `${networkLabel(t, network)} ${row[network] === 'paused' ? t('status.paused') : t('status.up')}`)

  return (
    <li className={cn('flex items-center justify-between gap-2 rounded-xl px-2 py-1 text-xs', fully ? 'text-jacob' : 'text-txt-high-contrast')}>
      <span className="font-semibold">{row.chain}</span>
      <span className="text-end">{bits.join(' · ')}</span>
    </li>
  )
}
