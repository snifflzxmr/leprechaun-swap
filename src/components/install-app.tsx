'use client'

import { useEffect, useState, useSyncExternalStore } from 'react'
import { useTranslations } from 'next-intl'
import { X } from 'lucide-react'
import { GenericButton } from '@/components/generic-button'

const DISMISS_KEY = 'pwa-install-dismissed'

type InstallPromptEvent = Event & {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

let deferred: InstallPromptEvent | null = null
const listeners = new Set<() => void>()

function emit() {
  for (const listener of listeners) listener()
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

function snapshot() {
  return deferred
}

export function useInstallPrompt() {
  return useSyncExternalStore(subscribe, snapshot, () => null)
}

export async function runInstallPrompt(): Promise<'accepted' | 'dismissed' | 'unavailable'> {
  if (!deferred) return 'unavailable'
  await deferred.prompt()
  const choice = await deferred.userChoice
  deferred = null
  emit()
  return choice.outcome === 'accepted' ? 'accepted' : 'dismissed'
}

export function PwaRegister() {
  useEffect(() => {
    if (!('serviceWorker' in navigator)) return

    const onPrompt = (event: Event) => {
      event.preventDefault()
      deferred = event as InstallPromptEvent
      emit()
    }
    const onInstalled = () => {
      deferred = null
      try {
        localStorage.setItem(DISMISS_KEY, '1')
      } catch {
        // The card hides on the next check.
      }
      emit()
    }

    window.addEventListener('beforeinstallprompt', onPrompt)
    window.addEventListener('appinstalled', onInstalled)
    navigator.serviceWorker.register('/sw.js').catch(() => {
      // Private mode can refuse the worker. The site still loads.
    })

    return () => {
      window.removeEventListener('beforeinstallprompt', onPrompt)
      window.removeEventListener('appinstalled', onInstalled)
    }
  }, [])

  return null
}

export function InstallPrompt() {
  const t = useTranslations('install')
  const prompt = useInstallPrompt()
  const [open, setOpen] = useState(false)
  const [note, setNote] = useState<string | null>(null)

  useEffect(() => {
    const alone = window.matchMedia('(display-mode: standalone)').matches || window.location.pathname.startsWith('/widget')
    let dismissed = false
    try {
      dismissed = localStorage.getItem(DISMISS_KEY) === '1'
    } catch {
      dismissed = false
    }
    setOpen(!alone && !dismissed)
  }, [prompt])

  if (!open) return null

  const dismiss = () => {
    setOpen(false)
    try {
      localStorage.setItem(DISMISS_KEY, '1')
    } catch {
      // Storage can be blocked. The card stays gone until reload.
    }
  }

  return (
    <div className="border-stroke-swap-bloc bg-modal fixed end-4 bottom-20 z-40 w-[min(100%-2rem,20rem)] rounded-2xl border p-4 shadow-lg">
      <div className="flex items-start gap-3">
        <p className="text-txt-high-contrast min-w-0 flex-1 text-sm leading-relaxed">{t('prompt')}</p>
        <button type="button" onClick={dismiss} aria-label={t('later')} className="text-txt-label-small hover:text-txt-high-contrast shrink-0 cursor-pointer">
          <X className="size-4" />
        </button>
      </div>
      {note && <p className="text-txt-label-small mt-2 text-xs leading-relaxed">{note}</p>}
      <div className="mt-3 flex gap-2">
        <GenericButton
          size="small"
          colorType="3"
          onClick={() => {
            void runInstallPrompt().then(result => {
              if (result === 'unavailable') setNote(t('unavailable'))
              if (result === 'accepted') dismiss()
            })
          }}
        >
          {t('action')}
        </GenericButton>
        <button type="button" className="text-txt-label-small cursor-pointer px-2 text-sm" onClick={dismiss}>
          {t('later')}
        </button>
      </div>
    </div>
  )
}

export function InstallAppButton({ className }: { className?: string }) {
  const t = useTranslations('footer')
  const install = useTranslations('install')
  const [note, setNote] = useState<string | null>(null)

  return (
    <span className="inline-flex flex-col">
      <button
        type="button"
        className={className}
        onClick={() => {
          void runInstallPrompt().then(result => {
            if (result === 'unavailable') setNote(install('unavailable'))
            if (result === 'accepted') {
              try {
                localStorage.setItem(DISMISS_KEY, '1')
              } catch {
                // The prompt card hides itself on appinstalled.
              }
            }
          })
        }}
      >
        {t('installApp')}
      </button>
      {note && <span className="text-txt-label-small max-w-xs text-[11px] leading-relaxed">{note}</span>}
    </span>
  )
}
