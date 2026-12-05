// Official Tor onion mark, copied unmodified from
// https://styleguide.torproject.org/static/images/tor-logo/color.svg
// Height is set by the caller. Width follows the file's aspect ratio.

export function TorOnionLogo({ className }: { className?: string }) {
  return (
    // next/image would run the file through the optimizer. The mark has to stay the official SVG.
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src="/tor-onion-logo.svg"
      alt=""
      width={151}
      height={91}
      draggable={false}
      className={className ?? 'h-4 w-auto'}
    />
  )
}
