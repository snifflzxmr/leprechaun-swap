'use client'

import Image from 'next/image'
import * as DialogPrimitive from '@radix-ui/react-dialog'
import { cn } from '@/lib/utils'
import { useTranslations } from 'next-intl'
import { VisuallyHidden } from '@radix-ui/react-visually-hidden'
import { Dialog, DialogPortal } from '@/components/ui/dialog'
import { ThemeSwitchButton } from '@/components/header/theme-switch-button'
import { LanguageSwitchButton } from '@/components/header/language-switch-button'
import { OnionSiteButton } from '@/components/onion-site'
import { AppConfig, officialChannels, PRIMARY_HOST, SUBDOMAIN_ROUTES } from '@/config'
import { logoHref } from '@/lib/onion'
import { MONERO_NODE_LOGO_PNG, MONERO_NODE_LOGO_WEBP } from '@/lib/monero-node'

const SOCIAL_ICONS: Record<string, string> = {
  [AppConfig.xUrl]: `<svg width="20" height="19" viewBox="0 0 20 19" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><path d="M15.8014 0H18.867L12.136 8.06273L20 19H13.8287L8.997 12.3535L3.46551 19H0.399867L7.53082 10.3764L0 0H6.32456L10.6898 6.07159L15.8014 0ZM14.7284 17.107H16.4279L5.43152 1.82288H3.60546L14.7284 17.107Z" fill="currentColor"/></svg>`,
  [AppConfig.telegramLink]: `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><path d="M17.1949 3.38774L2.10065 8.98083C2.09167 8.98414 2.08296 8.9881 2.0746 8.99267C1.9522 9.05907 1.09801 9.55937 2.30248 10.0079L2.31485 10.0123L5.90905 11.1242C5.93647 11.1327 5.96551 11.1354 5.99413 11.1321C6.02275 11.1287 6.05026 11.1194 6.07474 11.1048L14.9894 5.7789C15.0113 5.76583 15.0356 5.75704 15.0611 5.75302C15.1851 5.73339 15.5422 5.6966 15.3163 5.97122C15.0607 6.28294 8.97165 11.5079 8.29585 12.0874C8.25688 12.1209 8.23277 12.1674 8.22846 12.2174L7.93353 15.5839C7.93349 15.6182 7.9418 15.652 7.95779 15.6827C7.97378 15.7133 7.99702 15.74 8.02566 15.7606C8.06629 15.7851 8.11408 15.7965 8.16197 15.793C8.20986 15.7895 8.25531 15.7714 8.29162 15.7413L10.4271 13.9137C10.4608 13.8848 10.5039 13.8679 10.5491 13.8657C10.5942 13.8635 10.6389 13.8761 10.6755 13.9015L14.4012 16.4919L14.4132 16.4997C14.5034 16.553 15.4774 17.0957 15.7587 15.8837L18.3304 4.17419C18.334 4.1371 18.3688 3.72938 18.0644 3.48842C17.7447 3.23656 17.2923 3.36374 17.2242 3.37745C17.2142 3.38013 17.2044 3.38357 17.1949 3.38774Z" fill="currentColor"/></svg>`
}

const SOCIAL_LINKS = officialChannels.map(channel => ({
  label: channel.label,
  href: channel.href,
  icon: SOCIAL_ICONS[channel.href]
}))

function RollingText({ text }: { text: string }) {
  return (
    <span className="overflow-hidden" aria-label={text}>
      {text.split('').map((char, i) => (
        <span
          key={i}
          aria-hidden="true"
          className="inline-block whitespace-pre-wrap transition-transform duration-300 text-shadow-[0_1.5em_0_currentColor] group-hover:-translate-y-full"
          style={{ transitionDelay: `${i * 0.008}s` }}
        >
          {char}
        </span>
      ))}
    </span>
  )
}

interface TileProps {
  label: string
  imageSrc: string
  imageFallback?: string
  framed?: boolean
  href: string
  onClick?: () => void
  delay: number
}

function MenuTile({ label, imageSrc, imageFallback, framed, href, onClick, delay }: TileProps) {
  const frame = Boolean(imageFallback || framed)
  const mark = imageFallback ? (
    <picture>
      <source srcSet={imageSrc} type="image/webp" />
      <img src={imageFallback} alt="" width={512} height={512} className="size-full object-cover" />
    </picture>
  ) : (
    // SVG marks stay unoptimized so the vectors are not resampled.
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={imageSrc}
      alt=""
      width={256}
      height={256}
      className={cn('size-full', frame ? 'object-cover' : 'origin-center scale-125 object-contain')}
    />
  )
  return (
    <a
      href={href}
      onClick={onClick}
      style={{ animationDelay: `${delay}ms` }}
      className={cn(
        'menu-tile group flex h-24 items-center gap-3 rounded-2xl border border-menu-tile-border bg-menu-tile px-4 text-left',
        'transition-[background-color,border-color,box-shadow,transform] duration-150',
        'hover:-translate-y-0.5 hover:border-menu-gold hover:bg-menu-tile-hover hover:shadow-[0_0_32px_-10px_var(--menu-glow)]',
        'focus-visible:border-menu-gold focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--menu-gold)]',
        'md:h-52 md:flex-col md:items-stretch md:gap-0 md:px-4 md:pt-4 md:pb-4'
      )}
    >
      <span className="line-clamp-2 min-w-0 flex-1 text-base leading-tight font-medium text-white md:h-12 md:flex-none md:text-lg">{label}</span>
      <span className="flex size-16 shrink-0 items-center justify-center md:size-auto md:min-h-0 md:w-full md:flex-1">
        <span className={cn('size-16 md:size-24', frame && 'overflow-hidden rounded-xl')}>{mark}</span>
      </span>
    </a>
  )
}

interface SendMemoMenuProps {
  isOpen: boolean
  onOpenChange: (open: boolean) => void
}

const SUBDOMAIN_HOSTS: Record<string, string> = {
  '/': PRIMARY_HOST,
  ...Object.fromEntries(SUBDOMAIN_ROUTES.map(({ path, host }) => [path, host]))
}

function resolveHref(path: string): string {
  if (typeof window === 'undefined') return path
  const [pathname, search = ''] = path.split('?')
  const host = SUBDOMAIN_HOSTS[pathname]
  if (host && window.location.hostname.endsWith('.thorchain.org')) {
    const suffix = search ? `?${search}` : ''
    return `https://${host}/${suffix}`
  }
  return path
}

export function GlobalMenu({ isOpen, onOpenChange }: SendMemoMenuProps) {
  const t = useTranslations('menu')
  const home = useTranslations('home')
  const footer = useTranslations('footer')

  const closeMenu = () => onOpenChange(false)

  const tiles: TileProps[] = [
    { label: t('swap'), imageSrc: '/menu-swap.svg', framed: true, href: resolveHref('/'), onClick: closeMenu, delay: 40 },
    { label: t('track'), imageSrc: '/menu-track.svg', href: '/track', onClick: closeMenu, delay: 80 },
    { label: t('rescue'), imageSrc: '/menu-rescue.svg', href: '/rescue', onClick: closeMenu, delay: 85 },
    { label: t('signals'), imageSrc: '/menu-signals.svg', href: '/signals', onClick: closeMenu, delay: 90 },
    { label: t('pools'), imageSrc: '/networks/thor.svg', framed: true, href: '/pools', onClick: closeMenu, delay: 91 },
    { label: t('monero'), imageSrc: '/monero-symbol.svg', framed: true, href: '/monero', onClick: closeMenu, delay: 92 },
    { label: t('node'), imageSrc: MONERO_NODE_LOGO_WEBP, imageFallback: MONERO_NODE_LOGO_PNG, href: '/node', onClick: closeMenu, delay: 93 },
    { label: t('timeMachine'), imageSrc: '/menu-time.svg', href: '/time-machine', onClick: closeMenu, delay: 95 },
    { label: t('noJs'), imageSrc: '/menu-nojs.svg', href: '/nojs', onClick: closeMenu, delay: 100 },
    { label: t('pairs'), imageSrc: '/menu-pairs.svg', href: '/swap', onClick: closeMenu, delay: 120 },
    { label: home('aboutEyebrow'), imageSrc: '/menu-about.svg', framed: true, href: '/leprechaun', onClick: closeMenu, delay: 160 },
    { label: t('faq'), imageSrc: '/menu-faq.svg', href: '/faq', onClick: closeMenu, delay: 200 },
    { label: footer('privacyProof'), imageSrc: '/menu-proof.svg', href: '/privacy-proof', onClick: closeMenu, delay: 240 },
    { label: footer('developers'), imageSrc: '/menu-dev.svg', href: '/developers', onClick: closeMenu, delay: 280 }
  ]

  const legal = [
    { href: '/privacy', label: 'Privacy' },
    { href: '/terms', label: 'Terms' },
    { href: '/contact', label: 'Contact' }
  ]

  return (
    <Dialog open={isOpen} onOpenChange={onOpenChange}>
      <DialogPortal>
        <DialogPrimitive.Content
          className={cn(
            'bg-menu-canvas fixed inset-0 z-50 overflow-y-auto text-white subpixel-antialiased',
            'data-[state=open]:animate-in data-[state=closed]:animate-out',
            'data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0',
            'duration-200'
          )}
        >
          <VisuallyHidden>
            <DialogPrimitive.Title>Navigation Menu</DialogPrimitive.Title>
          </VisuallyHidden>

          <div className="flex min-h-full flex-col">
            <div className="menu-header fixed top-0 left-0 z-10 flex w-full items-center justify-between gap-4">
              <a
                href={logoHref()}
                className="flex items-center gap-2.5 rounded-xl focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--menu-gold)]"
                aria-label="Leprechaun Swap"
              >
                <Image
                  src={AppConfig.logo}
                  alt=""
                  width={1152}
                  height={1712}
                  sizes="(min-width: 62rem) 88px, 56px"
                  priority
                  className="w-menu-logo"
                />
                <span className="hidden text-base leading-none font-semibold tracking-[0.06em] text-white md:inline-flex min-[62rem]:text-xl">
                  Leprechaun Swap
                </span>
              </a>

              <div className="flex items-center gap-2.5">
                <a
                  href={resolveHref('/')}
                  onClick={closeMenu}
                  className="group menu-launch bg-green-default h-menu-launch desktop:px-6 desktop:py-5 flex items-center gap-2.5 rounded-full border border-black p-3.75 text-base font-medium text-black transition-colors hover:bg-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                >
                  <RollingText text={t('launchApp')} />
                  <span className="desktop:flex relative hidden size-4.25 shrink-0 items-center justify-center overflow-hidden rounded-full border border-black transition-all duration-300 group-hover:scale-150 group-hover:bg-black">
                    <span aria-hidden="true" className="inline-flex size-full items-center justify-center fill-current transition-transform duration-300 group-hover:translate-x-full group-hover:-translate-y-full [&>svg]:size-full">
                      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 18 18">
                        <path d="M11.945 11.055c0 .26-.14.4-.395.405l-.32.01c-.27.01-.41-.13-.405-.396L10.85 7.7l-.04-.02-4.505 4.506c-.185.185-.385.185-.57 0l-.29-.29c-.185-.185-.18-.38.005-.566l4.505-4.505-.02-.04-3.37.03C6.3 6.82 6.16 6.68 6.17 6.41l.005-.325c.01-.26.15-.39.405-.395l5.365.005z" />
                      </svg>
                    </span>
                    <span aria-hidden="true" className="absolute inset-0 inline-flex size-full -translate-x-full translate-y-full items-center justify-center fill-white transition-transform duration-300 group-hover:translate-x-0 group-hover:translate-y-0 [&>svg]:size-full">
                      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 18 18">
                        <path d="M11.945 11.055c0 .26-.14.4-.395.405l-.32.01c-.27.01-.41-.13-.405-.396L10.85 7.7l-.04-.02-4.505 4.506c-.185.185-.385.185-.57 0l-.29-.29c-.185-.185-.18-.38.005-.566l4.505-4.505-.02-.04-3.37.03C6.3 6.82 6.16 6.68 6.17 6.41l.005-.325c.01-.26.15-.39.405-.395l5.365.005z" />
                      </svg>
                    </span>
                  </span>
                </a>
                <DialogPrimitive.Close
                  className="group size-menu-close desktop:bg-white relative cursor-pointer rounded-full focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                  aria-label="Close"
                >
                  {['rotate-45', '-rotate-45'].map(rotation => (
                    <span
                      key={rotation}
                      aria-hidden="true"
                      className={cn(
                        'desktop:bg-black desktop:h-0.75 absolute top-1/2 left-1/2 h-0.5 w-5.5 origin-center -translate-x-1/2 rounded-full bg-white',
                        'transition-all duration-300 ease-[cubic-bezier(0.65,0,0.35,1)]',
                        'group-hover:rotate-0',
                        rotation
                      )}
                    />
                  ))}
                </DialogPrimitive.Close>
              </div>
            </div>

            <div className="flex flex-1 flex-col pt-24 md:pt-32">
            <div className="mx-auto flex w-full max-w-6xl flex-1 flex-col justify-center gap-6 px-4 py-6 md:px-8 lg:flex-row lg:items-center">
              <nav aria-label="Navigation Menu" className="grid flex-1 grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                {tiles.map(tile => (
                  <MenuTile key={tile.href} {...tile} />
                ))}
              </nav>

              <aside className="flex w-full flex-col gap-4 rounded-3xl border border-white/10 bg-black/25 p-4 lg:w-64 lg:shrink-0">
                <OnionSiteButton tone="menu" beforeOpen={closeMenu} />
                <div className="flex flex-wrap items-center gap-2">
                  <ThemeSwitchButton tone="onDark" />
                  <LanguageSwitchButton />
                </div>
                <div className="flex flex-col gap-2">
                  <span className="text-sm font-medium text-white/70">{t('socials')}</span>
                  <ul>
                    {SOCIAL_LINKS.map(link => (
                      <li key={link.label}>
                        <a
                          href={link.href}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex min-h-11 items-center gap-3 text-base font-medium text-white/80 hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--menu-gold)]"
                        >
                          <span className="inline-flex size-5 items-center justify-center [&_svg]:size-full" dangerouslySetInnerHTML={{ __html: link.icon }} />
                          {link.label}
                        </a>
                      </li>
                    ))}
                  </ul>
                </div>
                <ul className="flex flex-wrap gap-x-4 gap-y-2">
                  {legal.map(link => (
                    <li key={link.href}>
                      <a
                        href={link.href}
                        onClick={closeMenu}
                        className="inline-flex min-h-11 items-center text-sm text-white/70 underline-offset-2 hover:text-white hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--menu-gold)]"
                      >
                        {link.label}
                      </a>
                    </li>
                  ))}
                </ul>
              </aside>
            </div>
            </div>
          </div>
        </DialogPrimitive.Content>
      </DialogPortal>
    </Dialog>
  )
}
