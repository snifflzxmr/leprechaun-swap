import Link from 'next/link'

export function PlainSiteHeader({ trailing }: { trailing?: React.ReactNode }) {
  return (
    <header className="border-b">
      <div className="container mx-auto flex flex-wrap items-center justify-between gap-x-4 gap-y-2 p-4">
        <Link href="/" className="text-txt-high-contrast text-sm font-semibold">
          Leprechaun Swap
        </Link>
        <nav aria-label="Site" className="flex flex-wrap items-center justify-end gap-x-4 gap-y-1">
          <Link href="/" className="text-txt-med-contrast text-sm underline">
            Swap
          </Link>
          <Link href="/bazaar" className="text-txt-med-contrast text-sm underline">
            Market
          </Link>
          {trailing ?? (
            <Link href="/" className="text-txt-med-contrast text-sm underline">
              Open the swap interface
            </Link>
          )}
        </nav>
      </div>
    </header>
  )
}
