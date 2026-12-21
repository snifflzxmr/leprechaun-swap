'use client'

import Image from 'next/image'
import { useTranslations } from 'next-intl'
import { AnnouncementBanner } from '@/components/announcement-banner'
import { OnionSiteButton } from '@/components/onion-site'
import { GlobalMenuButton } from '@/components/global-menu/global-menu-button'
import { ThemeSwitchButton } from '@/components/header/theme-switch-button'
import { LanguageSwitchButton } from '@/components/header/language-switch-button'
import { TransactionHistoryButton } from '@/components/header/transaction-history-button'
import { useDialog } from '@/components/global-dialog'
import { GenericButton } from '@/components/generic-button'
import { Icon } from '@/components/icons'
import { ReplacementOrderWatcher } from '@/components/swap/replacement-order-watcher'
import { TelegramSupportButton } from '@/components/telegram-support-button'
import { logoHref } from '@/lib/onion'

export function Header() {
  const t = useTranslations('header')
  const { openDialog } = useDialog()

  return (
    <>
      <ReplacementOrderWatcher />
      <AnnouncementBanner />
      <header className="site-header sticky inset-x-0 top-11 z-50 flex h-[80px] items-center border-b border-[var(--hairline)] bg-[color-mix(in_oklab,var(--body)_74%,transparent)] backdrop-blur-xl md:h-[114px]">
        <div className="mx-auto flex h-full w-full max-w-[1200px] items-center justify-between gap-2 px-4">
          <a href={logoHref()} className="flex shrink-0 items-center gap-2.5">
            {/* The file is the full poster (mascot plus wordmark, 1152×1712).
                The bar shows the top square — the mascot — so the face matches
                the control size. The name sits beside it as text. */}
            <Image
              src="/logo-mark.png"
              alt="Leprechaun Swap"
              width={256}
              height={256}
              sizes="(min-width: 768px) 90px, 60px"
              quality={80}
              priority
              className="size-[60px] shrink-0 object-cover md:size-[90px]"
            />
            <span className="footer-name text-txt-high-contrast hidden text-lg leading-none sm:inline md:text-xl">Leprechaun Swap</span>
          </a>

          <div className="flex min-w-0 flex-1 flex-nowrap items-center justify-end gap-1.5 min-[390px]:gap-2 sm:gap-3">
            {/* Onion and theme also live in the menu. Below 370px the full row
                wraps out of the bar and the menu button lands on the headline.
                Under 390px the control gap is one step tighter so the larger
                mark still fits on a 375px screen. */}
            <span className="max-[369px]:hidden">
              <OnionSiteButton tone="header" />
            </span>
            <span className="max-[369px]:hidden">
              <ThemeSwitchButton />
            </span>
            <LanguageSwitchButton />
            <TransactionHistoryButton />
            <GenericButton
              size="medium"
              className="max-sm:hidden"
              onClick={() => {
                void import('@/components/wallet-sidebar/wallet-sidebar').then(({ WalletSidebar }) => openDialog(WalletSidebar, {}))
              }}
            >
              {t('wallet')}
            </GenericButton>
            <GenericButton
              size="medium"
              icon={<Icon name="wallet" />}
              aria-label={t('wallet')}
              className="sm:hidden"
              onClick={() => {
                void import('@/components/wallet-sidebar/wallet-sidebar').then(({ WalletSidebar }) => openDialog(WalletSidebar, {}))
              }}
            />
            {/* The action row is full below 1100px. The pill moves into the
                hero on the swap page and to the corner on other pages. */}
            <span className="support-header">
              <TelegramSupportButton tone="header" />
            </span>
            <GlobalMenuButton />
          </div>
        </div>
      </header>
    </>
  )
}
