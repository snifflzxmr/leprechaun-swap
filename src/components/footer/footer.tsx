'use client'

import { Separator } from '../ui/separator'

export function FooterContent({ className }: { className?: string }) {
  return (
    <div className={className}>
      <div className="text-txt-med-contrast flex items-center gap-2 text-xs">
        <span>© Leprechaun Swap</span>
        <Separator orientation="vertical" className="h-4" />
        <a href="/faq">FAQ</a>
        <Separator orientation="vertical" className="h-4" />
        <a href="https://x.com/snifflz_XMR" rel="noopener noreferrer" target="_blank">
          X
        </a>
      </div>
    </div>
  )
}

export function Footer() {
  return (
    <footer className="bg-body fixed inset-x-0 bottom-0 mx-auto hidden md:block">
      <FooterContent className="container mx-auto border-t p-4" />
    </footer>
  )
}
