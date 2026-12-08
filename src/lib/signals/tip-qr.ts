import { create } from 'qrcode'

export function qrCells(text: string): boolean[][] {
  const symbol = create(text, { errorCorrectionLevel: 'M' })
  const size = symbol.modules.size
  const rows: boolean[][] = []
  for (let row = 0; row < size; row++) {
    const cells: boolean[] = []
    for (let col = 0; col < size; col++) cells.push(Boolean(symbol.modules.get(row, col)))
    rows.push(cells)
  }
  return rows
}

export function qrSvg(text: string, label: string): string {
  const rows = qrCells(text)
  const count = rows.length
  const margin = 2
  const dim = count + margin * 2
  const cells: string[] = []
  for (let row = 0; row < count; row++) {
    for (let col = 0; col < count; col++) {
      if (!rows[row]?.[col]) continue
      cells.push(`<rect x="${col + margin}" y="${row + margin}" width="1" height="1"/>`)
    }
  }
  const safeLabel = label.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;')
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${dim} ${dim}" shape-rendering="crispEdges" role="img" aria-label="${safeLabel}"><rect width="${dim}" height="${dim}" fill="#ffffff"/><g fill="#06110d">${cells.join('')}</g></svg>`
}
