import { CopyAddress } from '@/components/signals/copy-address'
import { qrCells } from '@/lib/signals/tip-qr'
import { TIP_ADDRESS, TIP_URI } from '@/lib/signals/tip'

export function TipJar() {
  const rows = qrCells(TIP_URI)
  const count = rows.length
  const margin = 2
  const dim = count + margin * 2
  const cells = []
  for (let row = 0; row < count; row++) {
    for (let col = 0; col < count; col++) {
      if (!rows[row]?.[col]) continue
      cells.push(<rect key={`${row}-${col}`} x={col + margin} y={row + margin} width={1} height={1} />)
    }
  }

  return (
    <section id="tip" className="mt-10 rounded-3xl border border-[var(--hairline)] bg-[var(--lawrence)] p-4 sm:p-6">
      <p className="text-xs font-medium tracking-[0.14em] text-[var(--eyebrow)] uppercase">XMR donations</p>
      <h2 className="text-txt-high-contrast mt-2 text-2xl font-semibold">Buy me a Blunt</h2>
      <p className="text-txt-med-contrast mt-2 text-sm leading-relaxed">Scan the QR code or copy the Monero address below to send an XMR tip.</p>
      <div className="mt-4 grid gap-4 sm:grid-cols-[180px_minmax(0,1fr)] sm:items-center">
        <div className="mx-auto w-44 rounded-2xl bg-white p-2">
          <svg viewBox={`0 0 ${dim} ${dim}`} role="img" aria-label="Monero QR code for the tip address" shapeRendering="crispEdges" className="h-auto w-full">
            <rect width={dim} height={dim} fill="#ffffff" />
            <g fill="#06110d">{cells}</g>
          </svg>
        </div>
        <div className="min-w-0">
          <p className="text-txt-high-contrast font-mono text-sm leading-relaxed break-all">{TIP_ADDRESS}</p>
          <p className="text-txt-med-contrast mt-2 text-xs break-all">QR payload: {TIP_URI}</p>
          <div className="mt-3">
            <CopyAddress address={TIP_ADDRESS} />
          </div>
          <p className="text-txt-med-contrast mt-3 text-xs leading-relaxed">This is a tip for the operator. It is not a swap deposit address, and nothing you type into the planner is included.</p>
        </div>
      </div>
    </section>
  )
}
