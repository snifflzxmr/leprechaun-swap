'use client'

import { useEffect, useRef, useState } from 'react'
import { useTheme } from 'next-themes'
import { useTranslations } from 'next-intl'
import { TorOnionLogo } from '@/components/tor-onion-logo'
import { cn } from '@/lib/utils'

const THEMES = ['light', 'dark', 'plasma', 'tor'] as const
type ThemeName = (typeof THEMES)[number]

function ThemeGlyph({ name }: { name: ThemeName }) {
  if (name === 'light') {
    return (
      <svg viewBox="0 0 24 24" className="size-5" aria-hidden="true">
        <circle cx="12" cy="12" r="3.2" fill="none" stroke="currentColor" strokeWidth="1.7" />
        <path d="M12 3.5v2.2M12 18.3v2.2M3.5 12h2.2M18.3 12h2.2M6 6l1.6 1.6M16.4 16.4 18 18M18 6l-1.6 1.6M7.6 16.4 6 18" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
      </svg>
    )
  }
  if (name === 'plasma') {
    return (
      <svg viewBox="0 0 24 24" className="size-5" aria-hidden="true">
        <path d="M12 3.2c2.4 3.2 2 5.2.6 6.8 1.8-.4 3.2.4 3.6 2.2.6 2.4-1 4.6-3.2 5.2.8-1.6.4-3-.8-4 1.2 3.4-.4 6.2-3.4 7.4 1-4.2-.6-6.6-2.6-8.2C8 10.6 9.2 6.8 12 3.2Z" fill="currentColor" />
      </svg>
    )
  }
  if (name === 'tor') {
    // The closed toggle stays a glyph. The official onion mark is only the
    // picker’s Tor row, so it does not sit next to the same mark on the onion pill.
    return (
      <svg viewBox="0 0 24 24" className="size-5" aria-hidden="true">
        <circle cx="12" cy="12" r="2.4" fill="currentColor" />
        <circle cx="12" cy="12" r="5.4" fill="none" stroke="currentColor" strokeWidth="1.6" />
        <circle cx="12" cy="12" r="8.6" fill="none" stroke="currentColor" strokeWidth="1.6" />
      </svg>
    )
  }
  return (
    <svg viewBox="0 0 24 24" className="size-5" aria-hidden="true">
      <path d="M16.5 14.2A6.2 6.2 0 0 1 9.8 6 6.4 6.4 0 1 0 16.5 14.2Z" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" />
    </svg>
  )
}

export const ThemeSwitchButton = ({ tone = 'default' }: { tone?: 'default' | 'onDark' }) => {
  const t = useTranslations('header')
  const { theme, setTheme } = useTheme()
  const [open, setOpen] = useState(false)
  const [mounted, setMounted] = useState(false)
  const root = useRef<HTMLDivElement>(null)

  useEffect(() => setMounted(true), [])

  useEffect(() => {
    if (!open) return
    const onPointer = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false)
    }
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false)
    }
    document.addEventListener('pointerdown', onPointer)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('pointerdown', onPointer)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  const current: ThemeName = mounted && (THEMES as readonly string[]).includes(theme ?? '') ? (theme as ThemeName) : 'dark'
  const labelFor = (name: ThemeName) =>
    name === 'light' ? t('themeLight') : name === 'plasma' ? t('themePlasma') : name === 'tor' ? t('themeTor') : t('themeForest')

  return (
    <div className="relative" ref={root}>
      <button
        type="button"
        className={cn(
          'focus-visible:ring-menu-gold inline-flex size-10 items-center justify-center rounded-full focus-visible:ring-2 focus-visible:ring-offset-2',
          tone === 'onDark'
            ? 'border border-menu-gold/80 bg-transparent text-white hover:bg-white/10 focus-visible:ring-offset-[#06140f]'
            : 'bg-btn-small-default text-txt-btn-small-default hover:bg-btn-small-hover focus-visible:ring-offset-body'
        )}
        aria-label={t('themeMenu')}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen(value => !value)}
      >
        <span className="theme-icon theme-icon-light">
          <ThemeGlyph name="light" />
        </span>
        <span className="theme-icon theme-icon-dark">
          <ThemeGlyph name="dark" />
        </span>
        <span className="theme-icon theme-icon-plasma">
          <ThemeGlyph name="plasma" />
        </span>
        <span className="theme-icon theme-icon-tor">
          <ThemeGlyph name="tor" />
        </span>
      </button>
      {open && (
        <ul
          role="listbox"
          aria-label={t('themeMenu')}
          className="theme-menu bg-modal absolute end-0 z-50 mt-2 w-44 rounded-2xl border p-1.5 shadow-lg"
        >
          {THEMES.map(name => (
            <li key={name}>
              <button
                type="button"
                role="option"
                aria-selected={mounted && current === name}
                className={cn(
                  'flex w-full items-center gap-2 rounded-xl px-3 py-2 text-start text-sm font-medium',
                  mounted && current === name ? 'bg-sub-container-modal text-txt-high-contrast' : 'text-txt-med-contrast hover:bg-sub-container-modal/70'
                )}
                onClick={() => {
                  setTheme(name)
                  setOpen(false)
                }}
              >
                {name === 'tor' ? <TorOnionLogo className="h-[18px] w-auto" /> : <ThemeGlyph name={name} />}
                {labelFor(name)}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
