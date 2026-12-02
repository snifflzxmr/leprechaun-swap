'use client'

import Image from 'next/image'
import * as DialogPrimitive from '@radix-ui/react-dialog'
import { cn } from '@/lib/utils'
import { useTranslations } from 'next-intl'
import { VisuallyHidden } from '@radix-ui/react-visually-hidden'
import { Dialog, DialogPortal } from '@/components/ui/dialog'
import { ThemeSwitchButton } from '@/components/header/theme-switch-button'
import { AppConfig, PRIMARY_HOST, SUBDOMAIN_ROUTES } from '@/config'

const SOCIAL_LINKS = [
  {
    label: AppConfig.xHandle,
    href: AppConfig.xUrl,
    icon: `<svg width="20" height="19" viewBox="0 0 20 19" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M15.8014 0H18.867L12.136 8.06273L20 19H13.8287L8.997 12.3535L3.46551 19H0.399867L7.53082 10.3764L0 0H6.32456L10.6898 6.07159L15.8014 0ZM14.7284 17.107H16.4279L5.43152 1.82288H3.60546L14.7284 17.107Z" fill="#FAFAFA"/></svg>`
  }
]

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
  imageWidth: number
  imageHeight: number
  href: string
  onClick?: () => void
}

// menu-mark.png is a 1024 square of the character, cropped above the wordmark
// and antialiased. logo.png is the full lockup: covering it into this square
// sliced the plaque and, because its transparent pixels are white, left a hard
// fringe once next/image resampled it. Both tiles use the same file so the
// marks stay the same size. 64px below md, 144px from md up.
const menuMarkClass = 'size-full object-contain'
const menuMarkSizes = '(min-width: 768px) 144px, 64px'

function MenuMark({ imageSrc, imageWidth, imageHeight }: Pick<TileProps, 'imageSrc' | 'imageWidth' | 'imageHeight'>) {
  return (
    <Image
      src={imageSrc}
      alt=""
      width={imageWidth}
      height={imageHeight}
      sizes={menuMarkSizes}
      className={menuMarkClass}
    />
  )
}

function MenuTile({ label, imageSrc, imageWidth, imageHeight, href, onClick }: TileProps) {
  return (
    <a
      href={href}
      onClick={onClick}
      className={cn(
        'flex size-full items-center gap-5 border-b border-menu-tile-border py-5 text-left transition-[background-color,border-color,box-shadow] duration-150',
        'md:rounded-15 md:flex-col md:items-start md:gap-0 md:border md:border-menu-tile-border md:bg-menu-tile md:px-5 md:py-6.25',
        'cursor-pointer hover:bg-menu-tile-hover md:hover:border-menu-gold md:hover:shadow-[0_0_32px_-8px_var(--menu-glow)]'
      )}
    >
      <span className="text-fluid-30 font-medium text-white">{label}</span>
      <div className="hidden w-full grow items-center justify-center md:flex">
        <div className="size-36 overflow-hidden">
          <MenuMark imageSrc={imageSrc} imageWidth={imageWidth} imageHeight={imageHeight} />
        </div>
      </div>
      <div className="-order-1 size-16 shrink-0 overflow-hidden md:hidden">
        <MenuMark imageSrc={imageSrc} imageWidth={imageWidth} imageHeight={imageHeight} />
      </div>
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

  const closeMenu = () => onOpenChange(false)

  const tiles: TileProps[] = [
    // Same square character on both tiles. icon.png still backs the favicon;
    // it keeps a sliver of the wordmark, so the menu does not use it.
    { label: t('swap'), imageSrc: '/menu-mark.png', imageWidth: 1024, imageHeight: 1024, href: resolveHref('/'), onClick: closeMenu },
    { label: 'About', imageSrc: '/menu-mark.png', imageWidth: 1024, imageHeight: 1024, href: '/leprechaun', onClick: closeMenu }
  ]

  return (
    <Dialog open={isOpen} onOpenChange={onOpenChange}>
      <DialogPortal>
        <DialogPrimitive.Content
          className={cn(
            'bg-menu-canvas fixed inset-0 z-50 overflow-y-auto text-white subpixel-antialiased',
            'scrollbar-none pr-3.75 [&::-webkit-scrollbar]:hidden',
            'outline-none [&_*]:outline-none',
            'data-[state=open]:animate-in data-[state=closed]:animate-out',
            'data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0',
            'duration-200'
          )}
        >
          <VisuallyHidden>
            <DialogPrimitive.Title>Navigation Menu</DialogPrimitive.Title>
          </VisuallyHidden>

          <div className="flex min-h-full flex-col">
            {/* Header — fixed, overlaying the content */}
            <div className="menu-header fixed top-0 left-0 z-10 flex w-full items-center justify-between gap-4">
              <a
                href={AppConfig.logoLink || '/'}
                className="flex items-center gap-2.5"
                rel="noopener noreferrer"
                target={AppConfig.logoLink ? '_blank' : '_self'}
                aria-label="Leprechaun Swap"
              >
                {/* public/logo.png is 1152×1712 (72:107). Width is fixed in w-menu-logo. */}
                <Image
                  src={AppConfig.logo}
                  alt="Leprechaun Swap"
                  width={216}
                  height={321}
                  sizes="72px"
                  priority
                  className="w-menu-logo"
                />
                <span className="hidden text-[15px] leading-none font-semibold tracking-[0.06em] text-white md:inline-flex min-[62rem]:text-[22px]">
                  Leprechaun Swap
                </span>
              </a>

              <div className="flex items-center gap-2.5">
                <ThemeSwitchButton tone="onDark" />
                <a
                  href={resolveHref('/')}
                  onClick={closeMenu}
                  className="group menu-launch bg-green-default h-menu-launch desktop:px-6 desktop:py-5 flex items-center gap-2.5 rounded-full border border-black p-3.75 text-base font-medium text-black transition-colors hover:bg-white"
                >
                  <RollingText text={t('launchApp')} />
                  {/* Arrow appears from 992px up */}
                  <span className="desktop:flex relative hidden size-4.25 shrink-0 items-center justify-center overflow-hidden rounded-full border border-black transition-all duration-300 group-hover:scale-150 group-hover:bg-black">
                    <span
                      aria-hidden="true"
                      className="inline-flex size-full items-center justify-center fill-current transition-transform duration-300 group-hover:translate-x-full group-hover:-translate-y-full [&>svg]:size-full"
                    >
                      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 18 18">
                        <path d="M11.945 11.055c0 .26-.14.4-.395.405l-.32.01c-.27.01-.41-.13-.405-.396L10.85 7.7l-.04-.02-4.505 4.506c-.185.185-.385.185-.57 0l-.29-.29c-.185-.185-.18-.38.005-.566l4.505-4.505-.02-.04-3.37.03C6.3 6.82 6.16 6.68 6.17 6.41l.005-.325c.01-.26.15-.39.405-.395l5.365.005z" />
                      </svg>
                    </span>
                    <span
                      aria-hidden="true"
                      className="absolute inset-0 inline-flex size-full -translate-x-full translate-y-full items-center justify-center fill-white transition-transform duration-300 group-hover:translate-x-0 group-hover:translate-y-0 [&>svg]:size-full"
                    >
                      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 18 18">
                        <path d="M11.945 11.055c0 .26-.14.4-.395.405l-.32.01c-.27.01-.41-.13-.405-.396L10.85 7.7l-.04-.02-4.505 4.506c-.185.185-.385.185-.57 0l-.29-.29c-.185-.185-.18-.38.005-.566l4.505-4.505-.02-.04-3.37.03C6.3 6.82 6.16 6.68 6.17 6.41l.005-.325c.01-.26.15-.39.405-.395l5.365.005z" />
                      </svg>
                    </span>
                  </span>
                </a>
                {/* Two crossed bars rather than an X glyph, so hover can straighten them into a dash */}
                <DialogPrimitive.Close
                  className="group size-menu-close desktop:bg-white relative cursor-pointer rounded-full focus:outline-none"
                  aria-label="Close"
                >
                  {['rotate-45', '-rotate-45'].map(rotation => (
                    <span
                      key={rotation}
                      aria-hidden="true"
                      className={cn(
                        'desktop:bg-black desktop:h-0.75 absolute top-1/2 left-1/2 h-0.5 w-5.5 origin-center -translate-x-1/2 rounded-full bg-white',
                        'transition-all duration-300 ease-[cubic-bezier(0.65,0,0.35,1)]',
                        // Hover only: Radix focuses this on open, so a focus variant would
                        // straighten the bars before the X is ever seen.
                        'group-hover:rotate-0',
                        rotation
                      )}
                    />
                  ))}
                </DialogPrimitive.Close>
              </div>
            </div>

            {/* Main content */}
            <div className="menu-content px-menu-gutter 3xl:px-37.5 flex flex-1 flex-wrap items-start justify-center gap-x-10 gap-y-10">
              {/* Tiles nav. Width follows the tiles so the row can sit in the middle
                  and wrap instead of running off the right edge. */}
              <nav className="menu-nav shrink-0">
                <ul className="flex w-full flex-col md:w-auto md:flex-row md:gap-5">
                  {tiles.map(tile => (
                    <li key={tile.label} className="md:size-55">
                      <MenuTile
                        label={tile.label}
                        imageSrc={tile.imageSrc}
                        imageWidth={tile.imageWidth}
                        imageHeight={tile.imageHeight}
                        href={tile.href}
                        onClick={tile.onClick}
                      />
                    </li>
                  ))}
                </ul>
              </nav>

              <div className="flex w-full flex-col gap-7.5 md:w-auto md:max-w-xs md:shrink-0 md:gap-16 md:pt-1">
                <a href="/faq" onClick={closeMenu} className="w-fit text-base font-medium text-white/80 transition-colors hover:text-white">
                  {t('faq')}
                </a>
                <a href="/status" onClick={closeMenu} className="w-fit text-base font-medium text-white/80 transition-colors hover:text-white">
                  {t('track')}
                </a>
                <a href="/swap" onClick={closeMenu} className="w-fit text-base font-medium text-white/80 transition-colors hover:text-white">
                  {t('pairs')}
                </a>
                {/* Single official social: X @LeprechaunSwap. Always show icon + label so one item doesn't sit in a 6-col icon grid. */}
                <div className="gap-fluid-socials flex flex-col">
                  <span className="text-fluid-20 font-medium text-white">{t('socials')}</span>
                  <ul className="flex w-fit flex-col gap-1.5">
                    {SOCIAL_LINKS.map(link => (
                      <li key={link.label}>
                        <a
                          href={link.href}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="group flex min-h-6 items-center gap-3 transition-all duration-150 hover:translate-x-2.5"
                        >
                          <span
                            className="inline-flex h-6 w-5 shrink-0 items-center justify-center [&_svg]:size-full"
                            dangerouslySetInnerHTML={{ __html: link.icon }}
                          />
                          <span className="text-base leading-[1.2] font-medium text-[#808080] transition-colors group-hover:text-white">
                            {link.label}
                          </span>
                        </a>
                      </li>
                    ))}
                  </ul>
                </div>

              </div>
            </div>
          </div>
        </DialogPrimitive.Content>
      </DialogPortal>
    </Dialog>
  )
}
