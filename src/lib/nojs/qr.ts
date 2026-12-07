import { create } from 'qrcode'

// The deposit QR is the inbound address alone. The memo is not encoded: a
// wallet that scanned a payment URI would send without it, and the swap flow
// shows the memo beside the code for that reason.
//
// The drawing is built from the module grid. The address never appears in the
// markup, so nothing here is filtered with a tag pattern.
export function inboundQrSvg(address: string): string {
  const symbol = create(address, { errorCorrectionLevel: 'M' })
  const count = symbol.modules.size
  const margin = 1
  const dim = count + margin * 2
  const cells: string[] = []
  for (let row = 0; row < count; row++) {
    for (let col = 0; col < count; col++) {
      if (!symbol.modules.get(row, col)) continue
      cells.push(`<rect x="${col + margin}" y="${row + margin}" width="1" height="1"/>`)
    }
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${dim} ${dim}" shape-rendering="crispEdges"><rect width="${dim}" height="${dim}" fill="#ffffff"/><g fill="#06110d">${cells.join('')}</g></svg>`
}
