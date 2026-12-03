'use client'

import { useEffect, useId, useRef, useState } from 'react'
import * as DialogPrimitive from '@radix-ui/react-dialog'
import { XIcon } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { create } from 'zustand'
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

function OnionIcon({ className }: { className?: string }) {
  const id = `onion-${useId().replace(/[^a-zA-Z0-9]/g, '')}`

  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" aria-hidden="true" focusable="false">
      <path d="M14.15 3.15c1.35-.15 2.55-.95 3.2-1.7-1.15.75-2.35 1.15-3.45 1.2.2.15.2.35.25.5z" fill="#c4b5fd" />
      <path d="M12 3.35c.25 1.05.05 1.95-.55 2.7" stroke="#ddd6fe" strokeWidth="1.5" strokeLinecap="round" />
      <path
        d="M12 6.35c-3.75.2-6.35 2.75-6.35 6.25C5.65 16.15 8.4 18.6 12 18.6s6.35-2.45 6.35-6c0-3.5-2.6-6.05-6.35-6.25z"
        fill={`url(#${id})`}
      />
      <path d="M9.15 11.15c.35-1.25 1.15-2.2 1.85-2.55" stroke="#f5f3ff" strokeWidth="1.05" strokeLinecap="round" opacity="0.75" />
      <path d="M12 8.65c-2.35.4-4 2.1-4 4.2 0 2.2 1.65 3.8 4 3.8" stroke="#f5f3ff" strokeWidth="1.15" strokeLinecap="round" opacity="0.92" />
      <path d="M12 10.55c-1.3.28-2.15 1.28-2.15 2.5 0 1.28.9 2.2 2.15 2.2" stroke="#ede9fe" strokeWidth="1" strokeLinecap="round" opacity="0.85" />
      <defs>
        <linearGradient id={id} x1="6" y1="6" x2="18" y2="19" gradientUnits="userSpaceOnUse">
          <stop stopColor="#ddd6fe" />
          <stop offset="0.42" stopColor="#8b5cf6" />
          <stop offset="1" stopColor="#5b21b6" />
        </linearGradient>
      </defs>
    </svg>
  )
}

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
              <OnionIcon />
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
          <OnionIcon />
          <span className="onion-pill-label">{t('button')}</span>
        </button>
      </span>
      <span className="onion-here">
        <span className={`onion-badge onion-badge-${tone}`} role="status" aria-label={t('badge')}>
          <OnionIcon />
          <span className="onion-pill-label">{t('badge')}</span>
        </span>
      </span>
    </>
  )
}
