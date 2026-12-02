'use client'

import { useEffect, useState } from 'react'
import { useTheme } from 'next-themes'
import { useTranslations } from 'next-intl'
import { Icon } from '@/components/icons'
import { GenericButton } from '@/components/generic-button'
import { cn } from '@/lib/utils'

// Icons are both in the DOM and CSS shows one, so the server and the first
// client render match. The accessible name waits until after mount, when the
// resolved theme is known, and then says which theme the button will switch to.
export const ThemeSwitchButton = ({ tone = 'default' }: { tone?: 'default' | 'onDark' }) => {
  const t = useTranslations('header')
  const { resolvedTheme, setTheme } = useTheme()
  const [mounted, setMounted] = useState(false)

  useEffect(() => {
    setMounted(true)
  }, [])

  const isDark = mounted && resolvedTheme === 'dark'
  const label = !mounted ? t('colorTheme') : isDark ? t('switchToLight') : t('switchToDark')

  return (
    <GenericButton
      type="button"
      size="medium"
      aria-label={label}
      title={label}
      aria-pressed={mounted ? isDark : undefined}
      className={cn(
        'focus-visible:ring-menu-gold focus-visible:ring-2 focus-visible:ring-offset-2',
        tone === 'onDark'
          ? 'border border-menu-gold/80 bg-transparent text-white hover:bg-white/10 hover:text-white focus-visible:ring-offset-[#06140f]'
          : 'focus-visible:ring-offset-body'
      )}
      icon={
        <>
          <Icon name="light-mode" className="dark:hidden" />
          <Icon name="dark-mode" className="hidden dark:block" />
        </>
      }
      onClick={() => {
        const dark = document.documentElement.classList.contains('dark')
        setTheme(dark ? 'light' : 'dark')
      }}
    />
  )
}
