'use client'

import Image from 'next/image'
import { AppConfig } from '@/config'
import { Separator } from '../ui/separator'

function FooterCredit() {
  return (
    <span className="inline-flex items-center gap-1">
      <span>Made with</span>
      <span className="text-red-600">❤️</span>
      <span>and</span>
      <a href="https://getmonero.org" target="_blank" rel="noopener noreferrer" className="inline-flex items-center">
        <Image src="/monero-symbol.png" alt="Monero" width={20} height={20} className="h-5 w-5" />
      </a>
    </span>
  )
}

function MinimalFooterBar() {
  return (
    <div className="text-txt-med-contrast container mx-auto flex items-center border-t px-4 py-2.5 pr-16 text-xs md:pr-4">
      <FooterCredit />
    </div>
  )
}

export function FooterContent({ className }: { className?: string }) {
  return (
    <div className={className}>
      <div className="text-txt-med-contrast flex flex-wrap items-center gap-2 text-xs">
        <span>© Leprechaun Swap</span>
        <Separator orientation="vertical" className="h-4" />
        <a href="/faq">FAQ</a>
        <Separator orientation="vertical" className="h-4" />
        <a href="/status">Track</a>
        <Separator orientation="vertical" className="h-4" />
        <a href="/swap">Pairs</a>
        <Separator orientation="vertical" className="h-4" />
        <a href={AppConfig.xUrl} rel="noopener noreferrer" target="_blank">
          {AppConfig.xHandle}
        </a>
        <Separator orientation="vertical" className="h-4" />
        <FooterCredit />
      </div>
    </div>
  )
}

export function Footer({ minimal = false }: { minimal?: boolean }) {
  if (minimal) {
    return (
      <footer className="bg-body fixed inset-x-0 bottom-0 mx-auto">
        <MinimalFooterBar />
      </footer>
    )
  }

  return (
    <footer className="bg-body fixed inset-x-0 bottom-0 mx-auto">
      <FooterContent className="container mx-auto hidden border-t p-4 md:block" />
      <div className="md:hidden">
        <MinimalFooterBar />
      </div>
    </footer>
  )
}
