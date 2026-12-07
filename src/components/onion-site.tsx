'use client'

import { useEffect, useRef, useState } from 'react'
import * as DialogPrimitive from '@radix-ui/react-dialog'
import { XIcon } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { create } from 'zustand'
import { TorOnionLogo } from '@/components/tor-onion-logo'
import { onionUrl } from '@/lib/onion'

type CopyState = 'idle' | 'copied' | 'failed'

type OnionDialogStore = {
  open: boolean
  href: string
  openDialog: () => void
  setOpen: (open: boolean) => void
}

export const useOnionDialog = create<OnionDialogStore>(set => ({
  open: false,
  href: onionUrl('/'),
  openDialog: () =>
    set({
      open: true,
      href: typeof window === 'undefined' ? onionUrl('/') : onionUrl(window.location.pathname, window.location.search)
    }),
  setOpen: open => set({ open })
}))

async function copyText(value: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(value)
      return true
    }
  } catch {
    // The selection fallback below covers a denied clipboard permission.
  }

  try {
    const area = document.createElement('textarea')
    area.value = value
    area.setAttribute('readonly', '')
    area.style.position = 'fixed'
    area.style.top = '0'
    area.style.left = '0'
    area.style.opacity = '0'
    document.body.appendChild(area)
    area.focus()
    area.select()
    const ok = document.execCommand('copy')
    area.remove()
    return ok
  } catch {
    return false
  }
}

export function OnionDialogHost() {
  const t = useTranslations('onion')
  const tCommon = useTranslations('common')
  const open = useOnionDialog(state => state.open)
  const href = useOnionDialog(state => state.href)
  const setOpen = useOnionDialog(state => state.setOpen)
  const [copyState, setCopyState] = useState<CopyState>('idle')
  const timer = useRef<number | null>(null)

  useEffect(() => {
    if (!open) setCopyState('idle')
  }, [open])

  useEffect(
    () => () => {
      if (timer.current) window.clearTimeout(timer.current)
    },
    []
  )

  const onCopy = async () => {
    const ok = await copyText(href)
    setCopyState(ok ? 'copied' : 'failed')
    if (timer.current) window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => setCopyState('idle'), 2000)
  }

  const copyLabel = copyState === 'copied' ? t('copied') : copyState === 'failed' ? t('copyFailed') : t('copy')

  return (
    <DialogPrimitive.Root open={open} onOpenChange={setOpen}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="onion-overlay" />
        <DialogPrimitive.Content className="onion-modal data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=closed]:zoom-out-95 data-[state=open]:zoom-in-95">
          <div className="onion-modal-heading">
            <span className="onion-modal-mark">
              <TorOnionLogo className="h-7 w-auto" />
            </span>
            <DialogPrimitive.Title className="onion-modal-title">{t('title')}</DialogPrimitive.Title>
          </div>
          <DialogPrimitive.Description className="onion-modal-body">{t('body')}</DialogPrimitive.Description>
          <div className="onion-address-row">
            <p className="onion-address">{href}</p>
            <button type="button" className="onion-copy" data-state={copyState} onClick={onCopy} aria-live="polite">
              {copyLabel}
            </button>
          </div>
          <a className="onion-open" href={href} target="_blank" rel="noopener noreferrer">
            {t('open')}
          </a>
          <p className="onion-note">{t('note')}</p>
          <p className="onion-note">
            {t('noJs')}{' '}
            <a className="underline underline-offset-2" href="/nojs">
              {t('noJsLink')}
            </a>
          </p>
          <DialogPrimitive.Close className="onion-close" aria-label={tCommon('close')}>
            <XIcon />
          </DialogPrimitive.Close>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  )
}

export function OnionSiteButton({ tone, beforeOpen }: { tone: 'header' | 'menu' | 'footer'; beforeOpen?: () => void }) {
  const t = useTranslations('onion')
  const openDialog = useOnionDialog(state => state.openDialog)

  return (
    <>
      <span className="onion-offer">
        <button
          type="button"
          className={`onion-pill onion-pill-${tone}`}
          aria-label={t('buttonLabel')}
          aria-haspopup="dialog"
          onClick={() => {
            beforeOpen?.()
            openDialog()
          }}
        >
          <TorOnionLogo className="h-[18px] w-auto" />
          <span className="onion-pill-label">{t('button')}</span>
        </button>
      </span>
      <span className="onion-here">
        <span className={`onion-badge onion-badge-${tone}`} role="status" aria-label={t('badge')}>
          <TorOnionLogo className="h-[18px] w-auto" />
          <span className="onion-pill-label">{t('badge')}</span>
        </span>
      </span>
    </>
  )
}
