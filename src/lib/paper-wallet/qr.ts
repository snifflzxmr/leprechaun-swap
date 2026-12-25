import { create } from 'qrcode'

export type QrGrid = {
  size: number
  modules: boolean[]
}

export function qrGrid(text: string): QrGrid {
  const symbol = create(text, { errorCorrectionLevel: 'M' })
  const size = symbol.modules.size
  const modules: boolean[] = []
  for (let row = 0; row < size; row++) {
    for (let col = 0; col < size; col++) modules.push(Boolean(symbol.modules.get(row, col)))
  }
  return { size, modules }
}

export function drawQr(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  size: number,
  dark = '#06110d',
  light = '#ffffff'
) {
  const grid = qrGrid(text)
  const quiet = 2
  const dim = grid.size + quiet * 2
  const cell = size / dim
  ctx.fillStyle = light
  ctx.fillRect(x, y, size, size)
  ctx.fillStyle = dark
  for (let row = 0; row < grid.size; row++) {
    for (let col = 0; col < grid.size; col++) {
      if (!grid.modules[row * grid.size + col]) continue
      ctx.fillRect(x + (col + quiet) * cell, y + (row + quiet) * cell, cell + 0.4, cell + 0.4)
    }
  }
}

export function qrSvg(text: string, dark = '#06110d', light = '#ffffff'): string {
  const grid = qrGrid(text)
  const quiet = 2
  const dim = grid.size + quiet * 2
  const cells: string[] = []
  for (let row = 0; row < grid.size; row++) {
    for (let col = 0; col < grid.size; col++) {
      if (!grid.modules[row * grid.size + col]) continue
      cells.push(`<rect x="${col + quiet}" y="${row + quiet}" width="1" height="1"/>`)
    }
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${dim} ${dim}" shape-rendering="crispEdges"><rect width="${dim}" height="${dim}" fill="${light}"/><g fill="${dark}">${cells.join('')}</g></svg>`
}
