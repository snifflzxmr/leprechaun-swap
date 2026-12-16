import { SIGNAL_ASSET_IDS, signalAsset, type SignalAssetId } from '@/lib/signals/asset'

function label(id: SignalAssetId): string {
  if (id === 'base') return 'Base'
  return signalAsset(id).ticker
}

export function CoinPicker({ current }: { current: SignalAssetId | 'all' }) {
  const items: { href: string; label: string; id: string }[] = [
    { href: '/signals/all', label: 'All', id: 'all' },
    ...SIGNAL_ASSET_IDS.map(id => ({ href: signalAsset(id).pagePath, label: label(id), id }))
  ]
  return (
    <nav aria-label="Signal coin" className="mt-4 flex flex-wrap gap-2">
      {items.map(item => {
        const on = item.id === current
        return (
          <a
            key={item.id}
            href={item.href}
            aria-current={on ? 'page' : undefined}
            className={
              on
                ? 'inline-flex min-h-11 items-center rounded-full border border-[var(--eyebrow)] bg-[color-mix(in_oklab,var(--eyebrow)_16%,transparent)] px-3 text-sm font-semibold text-[var(--leah)]'
                : 'inline-flex min-h-11 items-center rounded-full border border-[var(--hairline)] px-3 text-sm text-[var(--eyebrow)] underline-offset-2 hover:underline'
            }
          >
            {item.label}
          </a>
        )
      })}
    </nav>
  )
}
