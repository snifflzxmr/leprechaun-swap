'use client'

import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { useTranslations } from 'next-intl'
import { Clover } from '@/components/clover'
import {
  ACHIEVEMENT_IDS,
  clearProgress,
  loadProgress,
  noteFlag,
  saveProgress,
  syncFromTransactions,
  unlocks,
  type AchievementId,
  type CloverProgress
} from '@/lib/achievements'
import { cn } from '@/lib/utils'
import { transactionStore } from '@/store/transaction-store'

const COPY: Record<AchievementId, { title: string; body: string }> = {
  'first-swap': { title: 'firstSwap', body: 'firstSwapBody' },
  'ten-swaps': { title: 'tenSwaps', body: 'tenSwapsBody' },
  'first-cross-chain': { title: 'crossChain', body: 'crossChainBody' },
  'first-stealth': { title: 'stealthSwap', body: 'stealthSwapBody' },
  onion: { title: 'onion', body: 'onionBody' },
  fortune: { title: 'fortune', body: 'fortuneBody' },
  plasma: { title: 'plasma', body: 'plasmaBody' },
  memoless: { title: 'memoless', body: 'memolessBody' }
}

function eventsFromStore() {
  return transactionStore.getState().transactions.map(tx => ({
    uid: tx.uid,
    isSwap: tx.kind !== 'send',
    crossChain: !!tx.assetFrom && !!tx.assetTo && tx.assetFrom.chain !== tx.assetTo.chain
  }))
}

export function useCloverProgress() {
  const [progress, setProgress] = useState<CloverProgress | null>(null)

  useEffect(() => {
    const sync = () => {
      syncFromTransactions(eventsFromStore())
      if (document.documentElement.hasAttribute('data-onion')) noteFlag('onion')
      setProgress(loadProgress())
    }
    sync()
    const unsub = transactionStore.subscribe(sync)
    window.addEventListener('leprechaun-clovers', sync)
    return () => {
      unsub()
      window.removeEventListener('leprechaun-clovers', sync)
    }
  }, [])

  return progress
}

export function AchievementsButton() {
  const t = useTranslations('achievements')
  const progress = useCloverProgress()
  const [open, setOpen] = useState(false)
  const earned = progress ? unlocks(progress) : null
  const done = earned ? ACHIEVEMENT_IDS.filter(id => earned[id]).length : 0

  const onClear = () => {
    const uids = transactionStore.getState().transactions.map(tx => tx.uid)
    saveProgress(clearProgress(loadProgress(), uids))
    if (document.documentElement.hasAttribute('data-onion')) noteFlag('onion')
  }

  useEffect(() => {
    if (!open) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false)
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [open])

  const progressLabel = t('progress', { done, total: ACHIEVEMENT_IDS.length })

  // The header blurs its backdrop, and that makes it the containing block for
  // any fixed descendant. A dialog rendered under the button was therefore
  // centered on the 68px bar and the count sat above the viewport.
  const dialog = open ? (
    <div className="fixed inset-0 z-[80] flex items-end justify-center overflow-y-auto bg-black/60 p-4 sm:items-center" role="presentation" onClick={() => setOpen(false)}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="clover-title"
        className="bg-modal my-auto flex max-h-[88vh] w-full max-w-md flex-col overflow-hidden rounded-3xl border p-4"
        onClick={event => event.stopPropagation()}
      >
        <div className="flex items-baseline justify-between gap-3">
          <h2 id="clover-title" className="text-txt-high-contrast text-lg font-semibold">
            {t('title')}
          </h2>
          <span className="text-txt-label-small shrink-0 text-xs">{progressLabel}</span>
        </div>
        <p className="text-txt-med-contrast mt-2 text-sm leading-relaxed">{t('note')}</p>
            <ul className="mt-3 min-h-0 flex-1 space-y-2 overflow-y-auto pe-1">
              {ACHIEVEMENT_IDS.map(id => {
                const on = !!earned?.[id]
                const copy = COPY[id]
                return (
                  <li key={id} className={cn('flex gap-3 rounded-2xl border p-3', on ? 'border-[var(--gold-line)]' : 'border-transparent bg-sub-container-modal/50')}>
                    <Clover className={cn('mt-0.5 size-5', on ? 'text-green-contrast' : 'text-txt-label-small opacity-40')} />
                    <div>
                      <div className="text-txt-high-contrast text-sm font-semibold">{t(copy.title)}</div>
                      <p className="text-txt-label-small text-xs leading-relaxed">{t(copy.body)}</p>
                      <p className="text-txt-med-contrast mt-1 text-[11px] font-semibold">{on ? t('earned') : t('locked')}</p>
                    </div>
                  </li>
                )
              })}
            </ul>
            <button type="button" className="text-txt-med-contrast mt-4 text-sm underline underline-offset-2" onClick={onClear}>
              {t('clear')}
            </button>
          </div>
        </div>
  ) : null

  return (
    <>
      <button
        type="button"
        className="bg-btn-small-default text-txt-btn-small-default hover:bg-btn-small-hover inline-flex size-10 items-center justify-center rounded-full"
        aria-label={t('openLabel')}
        onClick={() => setOpen(true)}
      >
        <Clover className="text-green-contrast size-5" />
      </button>
      {dialog && createPortal(dialog, document.body)}
    </>
  )
}
