import Image from 'next/image'
import { getTranslations } from 'next-intl/server'
import { CannabisLeaf } from '@/components/cannabis-leaf'
import { BuildStamp } from '@/components/footer/build-stamp'
import { SiteFooter } from '@/components/footer/footer-frame'
import { ScanGrades } from '@/components/footer/scan-grades'
import { InstallAppButton } from '@/components/install-app'
import { OnionSiteButton } from '@/components/onion-site'
import { TelegramSupportButton } from '@/components/telegram-support-button'
import { AppConfig, officialChannels } from '@/config'

function FooterCredit({ createdOn }: { createdOn: string }) {
  return (
    <div className="inline-flex flex-wrap items-center gap-x-3 gap-y-1">
      <span className="inline-flex items-center gap-1 whitespace-nowrap">
        <span>Made with</span>
        <span className="text-red-600">❤️</span>
        <span>and</span>
        <a href="https://getmonero.org" target="_blank" rel="noopener noreferrer" className="inline-flex items-center">
          <Image src="/monero-symbol.png" alt="Monero" width={20} height={20} className="h-5 w-5" />
        </a>
      </span>

      <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
        <span className="text-[var(--ink-muted)]" aria-hidden="true">
          ·
        </span>
        <a
          href="https://thorchain.org"
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 text-[var(--ink-muted)] transition-colors hover:text-[var(--ink)]"
          aria-label="Powered by THORChain"
        >
        <span className="text-xs">Powered by</span>
        {/* Official THORChain lightning bolt logo */}
        <svg
          xmlns="http://www.w3.org/2000/svg"
          viewBox="0 0 267.15 306.44"
          width="16"
          height="18"
          className="shrink-0"
          aria-hidden="true"
        >
          <defs>
            <linearGradient id="thor-gradient" y1="153.22" x2="267.15" y2="153.22" gradientUnits="userSpaceOnUse">
              <stop offset="0" stopColor="#0cf" />
              <stop offset="1" stopColor="#3f9" />
            </linearGradient>
          </defs>
          <path fill="url(#thor-gradient)" d="M0,306.44l213.93-90.1-67.67-68.63ZM78.57,79.08l67.69,68.63L267.15,0Z" />
        </svg>
        <span className="text-xs font-medium">THORChain</span>
        </a>
      </span>

      <span className="footer-created inline-flex items-center gap-1.5 whitespace-nowrap">
        <span className="text-[var(--ink-muted)]" aria-hidden="true">
          ·
        </span>
        <span className="inline-flex items-center gap-1 text-xs">
          <span>{createdOn}</span>
          <CannabisLeaf className="footer-created-leaf h-5 w-5" />
        </span>
      </span>
    </div>
  )
}

function MinimalFooterBar({ noJs, createdOn }: { noJs: string; createdOn: string }) {
  return (
    <div className="container mx-auto flex flex-col gap-2 px-4 py-2.5 pr-16 text-xs md:pr-4">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <span className="support-footer-wide">
          <TelegramSupportButton tone="footer" />
        </span>
        <FooterCredit createdOn={createdOn} />
        <BuildStamp />
        <OnionSiteButton tone="footer" />
        <a href="/nojs" className="underline-offset-2 hover:underline">
          {noJs}
        </a>
        <InstallAppButton className="cursor-pointer underline-offset-2 hover:underline" />
      </div>
      <ScanGrades />
    </div>
  )
}

export function FooterContent({ className, createdOn = 'Created on' }: { className?: string; createdOn?: string }) {
  return (
    <div className={className}>
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <span className="shrink-0 whitespace-nowrap">© Leprechaun Swap</span>
        <FooterCredit createdOn={createdOn} />
        <BuildStamp />
        <ScanGrades />
      </div>
    </div>
  )
}

export async function Footer({ minimal = false }: { minimal?: boolean }) {
  const t = await getTranslations('footer')
  const columns = [
    {
      title: 'Product',
      links: [
        { href: '/', label: 'Swap' },
        { href: '/swap', label: 'Pairs' },
        { href: '/track', label: 'Track' },
        { href: '/rescue', label: 'Rescue' },
        { href: '/pay', label: t('pay') },
        { href: '/signals', label: 'Signals' },
        { href: '/monero', label: 'Monero' },
        { href: '/bazaar', label: 'Bazaar' },
        { href: '/node', label: t('moneroNode') },
        { href: '/time-machine', label: 'Time machine' },
        { href: '/nojs', label: t('noJs') },
        { href: '/faq', label: 'FAQ' }
      ]
    },
    {
      title: 'Learn',
      links: [
        { href: '/#how', label: 'How it works' },
        { href: '/guides', label: 'Guides' },
        { href: '/about', label: 'About' },
        { href: '/leprechaun', label: 'The leprechaun' },
        { href: '/faq', label: 'FAQ' }
      ]
    },
    {
      title: 'Developers',
      links: [
        { href: '/developers', label: 'Developer portal' },
        { href: '/developers/quickstart', label: 'Quickstart' },
        { href: '/developers/api', label: 'REST API' },
        { href: '/developers/mcp', label: 'MCP' },
        { href: '/AGENTS.md', label: 'AGENTS.md' },
        { href: '/llms.txt', label: 'llms.txt' }
      ]
    },
    {
      title: 'Legal',
      links: [
        { href: '/privacy', label: 'Privacy' },
        { href: '/privacy-proof', label: t('privacyProof') },
        { href: '/verify', label: 'Verify build' },
        { href: '/terms', label: 'Terms' },
        { href: '/contact', label: 'Contact' }
      ]
    }
  ]
  const trademark = (
    <div className="flex max-w-3xl flex-col gap-1">
      <p className="text-[11px] leading-relaxed text-[var(--ink-muted)]">{t('torTrademark')}</p>
      <p className="monero-note text-[11px] leading-relaxed text-[var(--ink-muted)]">{t('moneroNote')}</p>
    </div>
  )
  if (minimal) {
    return (
      <SiteFooter minimal>
        <MinimalFooterBar noJs={t('noJs')} createdOn={t('createdOn')} />
        <div className="container mx-auto px-4 pb-2 pr-16 md:pr-4">{trademark}</div>
      </SiteFooter>
    )
  }

  return (
    <SiteFooter minimal={false}>
      <div className="footer-brand mx-auto flex w-full max-w-6xl items-center gap-3 px-4 pt-12">
        <Image
          src={AppConfig.logo}
          alt=""
          width={1152}
          height={1712}
          className="size-14 shrink-0 rounded-2xl object-cover object-top shadow-[0_12px_28px_-16px_rgba(0,0,0,0.55)]"
        />
        <p className="footer-name text-txt-high-contrast text-2xl leading-none">Leprechaun Swap</p>
      </div>
      <div className="mx-auto grid w-full max-w-6xl grid-cols-2 gap-8 px-4 py-10 sm:grid-cols-2 md:py-12 lg:grid-cols-4">
        {columns.map(column => (
          <div key={column.title}>
            <h2 className="eyebrow">{column.title}</h2>
            <ul className="mt-3 space-y-2">
              {column.links.map(link => (
                <li key={column.title + link.href + link.label}>
                  <a href={link.href} className="text-sm text-[var(--ink-muted)] underline-offset-2 hover:underline">
                    {link.label}
                  </a>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <div className="support-clear mx-auto flex w-full max-w-6xl flex-col gap-3 border-t border-[var(--hairline)] px-4 py-4 pr-16 text-xs sm:flex-row sm:items-center sm:justify-between md:pr-4">
        <span className="shrink-0 whitespace-nowrap">© Leprechaun Swap</span>
        <div className="flex min-w-0 flex-col items-start gap-2 sm:items-end">
          <div className="flex flex-wrap items-center gap-3">
            <OnionSiteButton tone="footer" />
            <a href="/nojs" className="underline-offset-2 hover:underline">
              {t('noJs')}
            </a>
            {officialChannels.map(channel =>
              channel.name === 'Telegram' ? (
                <TelegramSupportButton key={channel.href} tone="footer" />
              ) : (
                <a
                  key={channel.href}
                  href={channel.href}
                  rel="noopener noreferrer"
                  target="_blank"
                  className="underline-offset-2 hover:underline"
                >
                  {channel.label}
                </a>
              )
            )}
            <InstallAppButton className="cursor-pointer underline-offset-2 hover:underline" />
            <FooterCredit createdOn={t('createdOn')} />
            <BuildStamp />
          </div>
          <ScanGrades align="end" />
        </div>
      </div>
      <div className="support-clear mx-auto w-full max-w-6xl px-4 pb-6 pr-16 md:pr-4">{trademark}</div>
    </SiteFooter>
  )
}
