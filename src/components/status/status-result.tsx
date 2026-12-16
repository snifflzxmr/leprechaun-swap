import { getTranslations } from 'next-intl/server'
import { CopyButton } from '@/components/button-copy'
import { DownloadReceipt } from '@/components/swap/download-receipt'
import { SwapReceipt } from '@/components/swap/swap-receipt'
import { FortuneButton } from '@/components/fortune-card'
import { truncate } from '@/lib/utils'
import type { StatusAmount, StatusLink, StatusLookup } from '@/lib/swap-status'

const badgeClass: Record<string, string> = {
  pending: 'text-txt-high-contrast border-menu-gold',
  confirming: 'text-menu-gold border-menu-gold',
  completed: 'text-green-contrast border-green-default',
  refunded: 'text-txt-med-contrast',
  failed: 'text-lucian border-lucian'
}

export async function StatusResult({ lookup }: { lookup: StatusLookup }) {
  const t = await getTranslations('status')

  if (lookup.kind !== 'found') {
    const title =
      lookup.kind === 'invalid'
        ? t('invalidTitle')
        : lookup.kind === 'unavailable'
          ? t('unavailableTitle')
          : lookup.kind === 'private_unavailable'
            ? t('privateUnavailableTitle')
            : t('notFoundTitle')
    const body =
      lookup.kind === 'invalid'
        ? t('invalidBody')
        : lookup.kind === 'unavailable'
          ? t('unavailableBody')
          : lookup.kind === 'private_unavailable'
            ? t('privateUnavailableBody')
            : t('notFoundBody')

    return (
      <section className="bg-modal mt-6 rounded-2xl border p-4" role="status">
        <h2 className="text-txt-high-contrast text-lg font-semibold">{title}</h2>
        <p className="text-txt-med-contrast mt-2 text-sm leading-relaxed">{body}</p>
      </section>
    )
  }

  const { swap } = lookup

  return (
    <section className="mt-6 space-y-4" role="status">
      <div className="flex flex-wrap items-center gap-3">
        <span className={`rounded-full border px-3 py-1 text-sm font-semibold ${badgeClass[swap.status] ?? ''}`}>
          {t(swap.detail === 'awaiting' ? 'state.awaiting' : `state.${swap.status}`)}
        </span>
        {swap.via === 'maya' && <span className="text-txt-label-small text-xs">{t('viaMaya')}</span>}
        {swap.via === 'private' && <span className="text-txt-label-small text-xs">{t('viaPrivate')}</span>}
      </div>
      <p className="text-txt-med-contrast text-sm leading-relaxed">{t(`detail.${swap.detail}`)}</p>

      <div className="grid gap-3 sm:grid-cols-2">
        <AmountCard label={t('sent')} amount={swap.sent} estimatedLabel={t('estimated')} />
        <AmountCard label={t('received')} amount={swap.received} estimatedLabel={t('estimated')} />
      </div>

      <div className="bg-modal space-y-3 rounded-2xl border p-4 text-sm">
        <AddressRow label={t('fromAddress')} address={swap.sent.address} />
        <AddressRow label={t('toAddress')} address={swap.received.address} />
        <HashRow label={t('inbound')} link={swap.inbound} />
        <HashRow label={t('outbound')} link={swap.outbound} />
      </div>
      {swap.inbound?.hash && (
        <p className="flex flex-wrap gap-4 text-sm">
          <a className="text-green-contrast underline" href={`/track/${encodeURIComponent(swap.inbound.hash)}`}>
            Live stages
          </a>
          <a className="text-green-contrast underline" href={`/rescue#${encodeURIComponent(swap.inbound.hash)}`}>
            Diagnose a stuck swap
          </a>
        </p>
      )}
      {swap.status === 'completed' && swap.sent.amount && swap.sent.ticker !== '—' && swap.received.ticker !== '—' && (
        <SwapReceipt amount={swap.sent.amount} from={swap.sent.ticker} to={swap.received.ticker} />
      )}
      {swap.status === 'completed' && (
        <DownloadReceipt
          input={{
            fromAsset: swap.sent.ticker,
            fromAmount: swap.sent.amount || '',
            toAsset: swap.received.ticker,
            toAmount: swap.received.amount || '',
            inbound: swap.inbound?.hash,
            inboundUrl: swap.inbound?.url,
            outbound: swap.outbound?.hash,
            outboundUrl: swap.outbound?.url,
            route: swap.via === 'maya' ? 'Maya' : 'THORChain',
            when: ''
          }}
        />
      )}
      {swap.status === 'completed' && (
        <FortuneButton
          fields={{
            amountFrom: swap.sent.amount ?? '',
            tickerFrom: swap.sent.ticker,
            chainFrom: swap.sent.caption,
            amountTo: swap.received.amount ?? '',
            tickerTo: swap.received.ticker,
            chainTo: swap.received.caption
          }}
        />
      )}
      <p className="text-txt-label-small text-xs leading-relaxed">{t('shareHint')}</p>
    </section>
  )
}

function AmountCard({ label, amount, estimatedLabel }: { label: string; amount: StatusAmount; estimatedLabel: string }) {
  return (
    <div className="bg-modal rounded-2xl border p-4">
      <div className="text-txt-label-small text-xs">{label}</div>
      <div className="text-txt-high-contrast mt-1 text-lg font-semibold break-all">
        {amount.amount ? amount.amount : '—'} {amount.ticker !== '—' ? amount.ticker : ''}
      </div>
      <div className="text-txt-med-contrast mt-1 text-xs">
        {amount.caption}
        {amount.estimated ? ` · ${estimatedLabel}` : ''}
      </div>
    </div>
  )
}

function AddressRow({ label, address }: { label: string; address?: string }) {
  if (!address) return null
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="text-txt-label-small">{label}</span>
      <span className="text-txt-high-contrast flex items-center gap-2">
        <span title={address}>{truncate(address)}</span>
        <CopyButton text={address} />
      </span>
    </div>
  )
}

function HashRow({ label, link }: { label: string; link?: StatusLink }) {
  if (!link) return null
  const short = truncate(link.hash, 22)
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="text-txt-label-small">{label}</span>
      <span className="flex items-center gap-2">
        {link.url ? (
          <a className="text-green-contrast underline" href={link.url} rel="noopener noreferrer" target="_blank">
            {short}
          </a>
        ) : (
          <span className="text-txt-high-contrast" title={link.hash}>
            {short}
          </span>
        )}
        <CopyButton text={link.hash} />
      </span>
    </div>
  )
}
