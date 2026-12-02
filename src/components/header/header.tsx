'use client'

import Image from 'next/image'
import { useTranslations } from 'next-intl'
import { AnnouncementBanner } from '@/components/announcement-banner'
import { GlobalMenuButton } from '@/components/global-menu/global-menu-button'
import { ThemeSwitchButton } from '@/components/header/theme-switch-button'
import { LanguageSwitchButton } from '@/components/header/language-switch-button'
import { TransactionHistoryButton } from '@/components/header/transaction-history-button'
import { useDialog } from '@/components/global-dialog'
import { GenericButton } from '@/components/generic-button'
import { Icon } from '@/components/icons'
import { WalletSidebar } from '@/components/wallet-sidebar/wallet-sidebar'
import { ReplacementOrderWatcher } from '@/components/swap/replacement-order-watcher'
import { AppConfig } from '@/config'

export function Header() {
  const t = useTranslations('header')
  const { openDialog } = useDialog()

  return (
    <>
      <ReplacementOrderWatcher />
      <AnnouncementBanner />
      <header className="sticky inset-x-0 top-0 z-50 border-b border-[var(--hairline)] bg-[color-mix(in_oklab,var(--body)_78%,transparent)] backdrop-blur-xl">
        <div className="mx-auto flex h-14 w-full max-w-[1200px] items-center justify-between gap-2 px-4 md:h-16">
          <a
            href={AppConfig.logoLink || '/'}
            className="flex shrink-0 items-center gap-2.5"
            rel="noopener noreferrer"
            target={AppConfig.logoLink ? '_blank' : '_self'}
          >
            <Image
              src={AppConfig.logo}
              alt="Leprechaun Swap"
              width={432}
              height={642}
              sizes="48px"
              quality={90}
              priority
              className="aspect-[72/107] h-9 w-auto shrink-0 md:h-12"
            />
            <span className="text-txt-high-contrast hidden text-[15px] leading-none font-semibold tracking-[0.04em] sm:inline">Leprechaun Swap</span>
          </a>

          <div className="flex flex-1 flex-wrap items-center justify-end gap-2 sm:gap-3">
            <ThemeSwitchButton />
            <LanguageSwitchButton />
            <TransactionHistoryButton />
            <GenericButton size="medium" className="max-sm:hidden" onClick={() => openDialog(WalletSidebar, {})}>
              {t('wallet')}
            </GenericButton>
            <GenericButton
              size="medium"
              icon={<Icon name="wallet" />}
              aria-label={t('wallet')}
              className="sm:hidden"
              onClick={() => openDialog(WalletSidebar, {})}
            />
            <GlobalMenuButton />
          </div>
        </div>
      </header>
    </>
  )
}
