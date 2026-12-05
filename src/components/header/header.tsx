'use client'

import Image from 'next/image'
import { useTranslations } from 'next-intl'
import { AnnouncementBanner } from '@/components/announcement-banner'
import { OnionSiteButton } from '@/components/onion-site'
import { GlobalMenuButton } from '@/components/global-menu/global-menu-button'
import { ThemeSwitchButton } from '@/components/header/theme-switch-button'
import { TorOnionLogo } from '@/components/tor-onion-logo'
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
  const tor = useTranslations('tor')
  const { openDialog } = useDialog()

  return (
    <>
      <ReplacementOrderWatcher />
      <AnnouncementBanner />
      <header className="sticky inset-x-0 top-0 z-50 flex h-[68px] items-center border-b border-[var(--hairline)] bg-[color-mix(in_oklab,var(--body)_78%,transparent)] backdrop-blur-xl md:h-[96px]">
        <div className="mx-auto flex h-full w-full max-w-[1200px] items-center justify-between gap-2 px-4">
          <a
            href={AppConfig.logoLink || '/'}
            className="flex shrink-0 items-center gap-2.5"
            rel="noopener noreferrer"
            target={AppConfig.logoLink ? '_blank' : '_self'}
          >
            {/* The file is the full poster (mascot plus wordmark, 1152×1712).
                The bar shows the top square — the mascot — so the face matches
                the control size. The name sits beside it as text. */}
            <Image
              src={AppConfig.logo}
              alt="Leprechaun Swap"
              width={1152}
              height={1712}
              sizes="(min-width: 768px) 72px, 48px"
              quality={90}
              priority
              className="size-12 shrink-0 object-cover object-top md:size-[72px]"
            />
            <span className="text-txt-high-contrast hidden text-base leading-none font-semibold tracking-[0.04em] sm:inline md:text-lg">
              Leprechaun Swap
            </span>
          </a>

          <div className="flex min-w-0 flex-1 flex-nowrap items-center justify-end gap-2 sm:gap-3">
            {/* Onion and theme also live in the menu. Below 370px the full row
                wraps out of the 68px bar and the menu button lands on the headline. */}
            <span className="max-[369px]:hidden">
              <OnionSiteButton tone="header" />
            </span>
            <span className="tor-badge" role="status" title={tor('badgeHint')}>
              <TorOnionLogo className="h-3.5 w-auto" />
              {tor('badge')}
            </span>
            <span className="max-[369px]:hidden">
              <ThemeSwitchButton />
            </span>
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
