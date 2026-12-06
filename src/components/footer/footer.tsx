'use client'

import Image from 'next/image'
import { useTranslations } from 'next-intl'
import { InstallAppButton } from '@/components/install-app'
import { OnionSiteButton } from '@/components/onion-site'
import { AppConfig } from '@/config'

function FooterCredit() {
  return (
    <div className="inline-flex flex-wrap items-center gap-x-3 gap-y-1">
      <span className="inline-flex items-center gap-1">
        <span>Made with</span>
        <span className="text-red-600">❤️</span>
        <span>and</span>
        <a href="https://getmonero.org" target="_blank" rel="noopener noreferrer" className="inline-flex items-center">
          <Image src="/monero-symbol.png" alt="Monero" width={20} height={20} className="h-5 w-5" />
        </a>
      </span>

    </div>
  )
}

function MinimalFooterBar() {
  return (
    <div className="container mx-auto flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-2.5 pr-16 text-xs md:pr-4">
      <FooterCredit />
      <OnionSiteButton tone="footer" />
      <InstallAppButton className="cursor-pointer underline-offset-2 hover:underline" />
    </div>
  )
}

export function FooterContent({ className }: { className?: string }) {
  return (
    <div className={className}>
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <span>© Leprechaun Swap</span>
        <FooterCredit />
      </div>
    </div>
  )
}

export function Footer({ minimal = false }: { minimal?: boolean }) {
  const t = useTranslations('footer')
  const columns = [
    {
      title: 'Product',
      links: [
        { href: '/', label: 'Swap' },
        { href: '/swap', label: 'Pairs' },
        { href: '/status', label: 'Track' },
        { href: '/faq', label: 'FAQ' }
      ]
    },
    {
      title: 'Learn',
      links: [
        { href: '/#how', label: 'How it works' },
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
      <footer className="site-footer fixed inset-x-0 bottom-0 mx-auto">
        <MinimalFooterBar />
        <div className="container mx-auto px-4 pb-2 pr-16 md:pr-4">{trademark}</div>
      </footer>
    )
  }

  return (
    <footer className="site-footer">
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
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-3 border-t border-[var(--hairline)] px-4 py-4 pr-16 text-xs sm:flex-row sm:items-center sm:justify-between md:pr-4">
        <span>© Leprechaun Swap</span>
        <div className="flex flex-wrap items-center gap-3">
          <OnionSiteButton tone="footer" />
          <a href={AppConfig.xUrl} rel="noopener noreferrer" target="_blank" className="underline-offset-2 hover:underline">
            {AppConfig.xHandle}
          </a>
          <InstallAppButton className="cursor-pointer underline-offset-2 hover:underline" />
          <FooterCredit />
        </div>
      </div>
      <div className="mx-auto w-full max-w-6xl px-4 pb-6 pr-16 md:pr-4">{trademark}</div>
    </footer>
  )
}
