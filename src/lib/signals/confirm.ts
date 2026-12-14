import type { SignalSide } from '@/lib/signals/types'

/**
 * The published call stays put until the raw call has agreed for `confirmBars`
 * closes in a row. One bar is the legacy path: the published call is the raw call.
 */
export function applyConfirmation(raw: SignalSide[], confirmBars: number): SignalSide[] {
  const need = Number.isFinite(confirmBars) ? Math.max(1, Math.floor(confirmBars)) : 1
  const out: SignalSide[] = []
  let published: SignalSide = 'HOLD'
  let pending: SignalSide | null = null
  let count = 0
  for (const side of raw) {
    if (need <= 1 || side === published) {
      published = side
      pending = null
      count = 0
    } else if (side === pending) {
      count += 1
      if (count >= need) {
        published = side
        pending = null
        count = 0
      }
    } else {
      pending = side
      count = 1
      if (count >= need) {
        published = side
        pending = null
        count = 0
      }
    }
    out.push(published)
  }
  return out
}
