(function () {
  const $ = id => document.getElementById(id)
  let wallet = null
  let extra = []
  let masked = true
  const canvas = $('bill')
  const ctx = canvas.getContext('2d')
  const W = 2100
  const H = 894
  canvas.width = W
  canvas.height = H

  const assets = window.PAPER_WALLET_ASSETS || { plates: {}, fonts: {} }
  const images = { plates: {} }
  const denomFitCache = new Map()

  const THEMES = {
    leprechaun: { ink: '#e6c86a', muted: '#c6b57a', gold: '#f3d77a', qrDark: '#0b2418', dark: true },
    obsidian: { ink: '#ece7df', muted: '#b7aea4', gold: '#f0c36a', qrDark: '#111111', dark: true },
    tor: { ink: '#4a2f78', muted: '#6b4f96', gold: '#b8860b', qrDark: '#2a1848', dark: false },
    classic: { ink: '#1d3b28', muted: '#3f5c45', gold: '#b8860b', qrDark: '#1d3b28', dark: false }
  }

  const FRONT_CORNERS = [
    { cx: 185.0, cy: 140.5, a: 51, b: 72, gold: false },
    { cx: 1914.5, cy: 140.5, a: 51, b: 72, gold: false },
    { cx: 184.5, cy: 703.0, a: 51, b: 72, gold: false },
    { cx: 1915.0, cy: 703.0, a: 51, b: 72, gold: true }
  ]
  const BACK_CORNERS = [
    { cx: 184.5, cy: 142.0, a: 50, b: 40, gold: false },
    { cx: 1915.5, cy: 142.0, a: 50, b: 40, gold: false }
  ]
  const SEED_COLS = [330, 690, 1050, 1410, 1770]
  const SEED_ROWS = [292, 338, 384, 430, 476]
  const BACK_HEADER_PLAQUE = { cx: 1049, cy: 113.5, maxWidth: 500, startSize: 40, spacing: 3 }

  function status() {
    $('net').textContent = navigator.onLine ? 'Online — disconnect before funding a cold bill' : 'Offline'
    $('net').className = navigator.onLine ? 'badge online' : 'badge offline'
  }
  window.addEventListener('online', status)
  window.addEventListener('offline', status)
  status()

  function font(family, weight, size) {
    return weight + ' ' + size + 'px "' + family + '", "Times New Roman", serif'
  }

  function setSpacing(spacing) {
    if ('letterSpacing' in ctx) ctx.letterSpacing = spacing + 'px'
  }

  function inkCenterY(text, cy) {
    const metrics = ctx.measureText(text)
    const ascent = metrics.actualBoundingBoxAscent || 0
    const descent = metrics.actualBoundingBoxDescent || 0
    return cy + (ascent - descent) / 2
  }

  function fillInkCentered(text, cx, cy, spacing) {
    ctx.textAlign = 'center'
    ctx.textBaseline = 'alphabetic'
    setSpacing(spacing || 0)
    ctx.fillText(text, cx, inkCenterY(text, cy))
    setSpacing(0)
  }

  function fitTextSize(text, family, weight, start, maxWidth, spacing) {
    let size = start
    while (size > 8) {
      ctx.font = font(family, weight, size)
      setSpacing(spacing)
      const width = ctx.measureText(text).width
      setSpacing(0)
      if (width <= maxWidth) return size
      size -= 1
    }
    return size
  }

  function drawImageBox(image, x, y, w, h) {
    if (!image) return
    const iw = image.naturalWidth || image.width || w
    const ih = image.naturalHeight || image.height || h
    const scale = Math.min(w / iw, h / ih)
    const dw = iw * scale
    const dh = ih * scale
    ctx.drawImage(image, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh)
  }

  function drawArcText(text, cx, cy, radius, start, end, invert) {
    const chars = Array.from(text)
    if (!chars.length) return
    ctx.save()
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    const span = end - start
    chars.forEach((ch, i) => {
      const t = chars.length === 1 ? 0.5 : i / (chars.length - 1)
      const angle = start + span * t
      ctx.save()
      ctx.translate(cx + Math.cos(angle) * radius, cy + Math.sin(angle) * radius)
      ctx.rotate(angle + (invert ? -Math.PI / 2 : Math.PI / 2))
      ctx.fillText(ch, 0, 0)
      ctx.restore()
    })
    ctx.restore()
  }

  function parseInk(color) {
    const hex = String(color || '').trim()
    if (hex.charAt(0) === '#' && (hex.length === 7 || hex.length === 4)) {
      if (hex.length === 4) {
        return [parseInt(hex.charAt(1) + hex.charAt(1), 16), parseInt(hex.charAt(2) + hex.charAt(2), 16), parseInt(hex.charAt(3) + hex.charAt(3), 16)]
      }
      return [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)]
    }
    return [29, 59, 40]
  }

  function clampByte(value) {
    return Math.max(0, Math.min(255, value))
  }

  function scaleRgb(rgb, factor) {
    return [clampByte(rgb[0] * factor), clampByte(rgb[1] * factor), clampByte(rgb[2] * factor)]
  }

  function mixRgb(a, b, t) {
    return [clampByte(a[0] * (1 - t) + b[0] * t), clampByte(a[1] * (1 - t) + b[1] * t), clampByte(a[2] * (1 - t) + b[2] * t)]
  }

  function shiftMask(mask, width, height, dx, dy) {
    const out = new Float32Array(width * height)
    const xs0 = Math.max(0, dx)
    const xs1 = Math.min(width, width + dx)
    const ys0 = Math.max(0, dy)
    const ys1 = Math.min(height, height + dy)
    for (let y = ys0; y < ys1; y++) {
      const srcY = y - dy
      for (let x = xs0; x < xs1; x++) out[y * width + x] = mask[srcY * width + (x - dx)]
    }
    return out
  }

  function morphMask(mask, width, height, px, mode) {
    const radius = Math.max(0, Math.round(px))
    if (radius === 0) return mask
    const tmp = new Float32Array(width * height)
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        let value = mode === 'min' ? 1 : 0
        const x0 = Math.max(0, x - radius)
        const x1 = Math.min(width - 1, x + radius)
        for (let xx = x0; xx <= x1; xx++) {
          const sample = mask[y * width + xx]
          value = mode === 'min' ? Math.min(value, sample) : Math.max(value, sample)
        }
        tmp[y * width + x] = value
      }
    }
    const out = new Float32Array(width * height)
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        let value = mode === 'min' ? 1 : 0
        const y0 = Math.max(0, y - radius)
        const y1 = Math.min(height - 1, y + radius)
        for (let yy = y0; yy <= y1; yy++) {
          const sample = tmp[yy * width + x]
          value = mode === 'min' ? Math.min(value, sample) : Math.max(value, sample)
        }
        out[y * width + x] = value
      }
    }
    return out
  }

  function blurMask(mask, width, height, radius) {
    const r = Math.max(1, Math.round(radius * 2))
    const sigma = Math.max(0.6, radius)
    const kernel = []
    let sum = 0
    for (let i = -r; i <= r; i++) {
      const w = Math.exp(-(i * i) / (2 * sigma * sigma))
      kernel.push(w)
      sum += w
    }
    for (let i = 0; i < kernel.length; i++) kernel[i] /= sum
    const tmp = new Float32Array(width * height)
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        let acc = 0
        for (let k = -r; k <= r; k++) {
          const xx = Math.max(0, Math.min(width - 1, x + k))
          acc += mask[y * width + xx] * kernel[k + r]
        }
        tmp[y * width + x] = acc
      }
    }
    const out = new Float32Array(width * height)
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        let acc = 0
        for (let k = -r; k <= r; k++) {
          const yy = Math.max(0, Math.min(height - 1, y + k))
          acc += tmp[yy * width + x] * kernel[k + r]
        }
        out[y * width + x] = acc
      }
    }
    return out
  }

  function overPixel(dst, index, rgb, alpha) {
    if (alpha <= 0) return
    const srcA = Math.max(0, Math.min(1, alpha))
    const dstA = dst[index + 3] / 255
    const outA = srcA + dstA * (1 - srcA)
    if (outA <= 0) return
    dst[index] = clampByte((rgb[0] * srcA + dst[index] * dstA * (1 - srcA)) / outA)
    dst[index + 1] = clampByte((rgb[1] * srcA + dst[index + 1] * dstA * (1 - srcA)) / outA)
    dst[index + 2] = clampByte((rgb[2] * srcA + dst[index + 2] * dstA * (1 - srcA)) / outA)
    dst[index + 3] = clampByte(outA * 255)
  }

  function mixInto(dst, index, rgb, alpha) {
    if (alpha <= 0 || dst[index + 3] <= 0) return
    const t = Math.max(0, Math.min(1, alpha))
    dst[index] = clampByte(dst[index] * (1 - t) + rgb[0] * t)
    dst[index + 1] = clampByte(dst[index + 1] * (1 - t) + rgb[1] * t)
    dst[index + 2] = clampByte(dst[index + 2] * (1 - t) + rgb[2] * t)
  }

  function shadeMetrics(maskHeight) {
    const h = Math.max(8, maskHeight)
    return {
      offset: Math.max(2, Math.round(h * 0.035)),
      strokePx: Math.max(2, Math.round(h * 0.028)),
      hatchPeriod: Math.max(4, Math.round(h * 0.055)),
      inlineWidth: Math.max(1, Math.round(h * 0.018))
    }
  }

  function maskFromImageData(data, width, height) {
    const mask = new Float32Array(width * height)
    for (let i = 0; i < width * height; i++) mask[i] = (data[i * 4 + 3] || 0) / 255
    return mask
  }

  function shadedInkFitsEllipse(mask, width, height, a, b) {
    let minY = height
    let maxY = 0
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        if (mask[y * width + x] > 0.16) {
          if (y < minY) minY = y
          if (y > maxY) maxY = y
        }
      }
    }
    const metrics = shadeMetrics(Math.max(8, maxY - minY + 1))
    const dilated = morphMask(mask, width, height, metrics.strokePx, 'max')
    const shadow = shiftMask(dilated, width, height, metrics.offset, metrics.offset)
    const cx = (width - 1) / 2
    const cy = (height - 1) / 2
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const ink = Math.max(dilated[y * width + x], shadow[y * width + x])
        if (ink <= 0.16) continue
        const dx = (x - cx) / a
        const dy = (y - cy) / b
        if (dx * dx + dy * dy > 1) return false
      }
    }
    return true
  }

  function renderShadedNumeral(mask, width, height, ink, dark, gold) {
    const out = new Uint8ClampedArray(width * height * 4)
    let minY = height
    let maxY = 0
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        if (mask[y * width + x] > 0.08) {
          if (y < minY) minY = y
          if (y > maxY) maxY = y
        }
      }
    }
    const metrics = shadeMetrics(Math.max(8, maxY - minY + 1))
    const dilated = morphMask(mask, width, height, metrics.strokePx, 'max')
    const inner = morphMask(mask, width, height, metrics.strokePx + 1, 'min')
    const inset = Math.max(2, metrics.strokePx)
    const e1 = morphMask(mask, width, height, inset, 'min')
    const e2 = morphMask(mask, width, height, inset + metrics.inlineWidth, 'min')
    const inlineRing = new Float32Array(width * height)
    for (let i = 0; i < inlineRing.length; i++) inlineRing[i] = Math.max(0, e1[i] - e2[i])
    const inlineShifted = shiftMask(inlineRing, width, height, -1, -1)
    let stroke
    let shadow
    let hatchCol
    let inline
    let shadowA
    let body = ink
    if (dark) {
      stroke = scaleRgb(ink, 1.08)
      shadow = [0, 0, 0]
      hatchCol = scaleRgb(ink, 0.55)
      inline = mixRgb(scaleRgb(ink, 0.45), [255, 250, 230], 0.55)
      shadowA = 0.55
    } else {
      stroke = scaleRgb(ink, 0.45)
      shadow = scaleRgb(ink, 0.25)
      hatchCol = scaleRgb(ink, 0.45)
      inline = [250, 246, 232]
      shadowA = 0.45
    }
    if (gold) {
      stroke = dark ? [70, 44, 6] : [92, 60, 8]
      shadow = dark ? [0, 0, 0] : [60, 40, 6]
      hatchCol = [150, 100, 18]
      inline = [255, 248, 214]
    }
    const shiftedShadow = blurMask(shiftMask(mask, width, height, metrics.offset, metrics.offset), width, height, 1.2)
    const hatchOn = gold ? 0.22 : 0.28
    for (let y = 0; y < height; y++) {
      const t = height <= 1 ? 0 : y / (height - 1)
      let goldBody = body
      if (gold) {
        const top = [255, 226, 120]
        const mid = [232, 176, 52]
        const bot = [176, 118, 22]
        goldBody = t < 0.45 ? mixRgb(top, mid, t / 0.45) : mixRgb(mid, bot, (t - 0.45) / 0.55)
      }
      for (let x = 0; x < width; x++) {
        const i = y * width + x
        const p = i * 4
        const m = mask[i]
        const sh = Math.max(0, shiftedShadow[i] - m) * shadowA
        overPixel(out, p, shadow, sh)
        const ring = Math.max(0, dilated[i] - m)
        overPixel(out, p, stroke, ring)
        if (m > 0) {
          let fill = gold ? goldBody : body
          if (gold) {
            const band = Math.exp(-Math.pow(x * 0.6 + y - height * 0.55, 2) / (2 * 16 * 16))
            fill = mixRgb(fill, [255, 246, 200], 0.35 * band)
          }
          overPixel(out, p, fill, m)
        }
        const hatch = y % metrics.hatchPeriod < Math.max(1, Math.floor(metrics.hatchPeriod / 4)) ? 1 : 0
        mixInto(out, p, hatchCol, hatch * inner[i] * hatchOn)
        mixInto(out, p, inline, inlineShifted[i] * m * 0.85)
      }
    }
    return out
  }

  function rasterDenomMask(text, size) {
    const off = document.createElement('canvas')
    const octx = off.getContext('2d', { willReadFrequently: true })
    if (!octx) return null
    octx.font = font('PaperPlayfair', 800, size)
    const metrics = octx.measureText(text)
    const shadePad = Math.ceil(size * 0.18) + 20
    const textWidth = Math.ceil(metrics.width || size * Math.max(1, text.length) * 0.7)
    const ascent = metrics.actualBoundingBoxAscent || size
    const descent = metrics.actualBoundingBoxDescent || size * 0.28
    off.width = Math.max(32, textWidth + shadePad * 2)
    off.height = Math.max(32, Math.ceil(ascent + descent) + shadePad * 2)
    octx.clearRect(0, 0, off.width, off.height)
    octx.font = font('PaperPlayfair', 800, size)
    octx.fillStyle = '#000'
    octx.textAlign = 'center'
    octx.textBaseline = 'middle'
    octx.fillText(text, off.width / 2, off.height / 2)
    const pixels = octx.getImageData(0, 0, off.width, off.height)
    return { mask: maskFromImageData(pixels.data, off.width, off.height), width: off.width, height: off.height }
  }

  function glyphFitsEllipse(mask, width, height, a, b) {
    const cx = (width - 1) / 2
    const cy = (height - 1) / 2
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        if (mask[y * width + x] <= 0.16) continue
        const dx = (x - cx) / a
        const dy = (y - cy) / b
        if (dx * dx + dy * dy > 1) return false
      }
    }
    return true
  }

  function fitDenomSize(text, a, b) {
    const key = text + '|' + a + '|' + b
    if (denomFitCache.has(key)) return denomFitCache.get(key)
    const safeA = Math.max(8, a - 2)
    const safeB = Math.max(8, b - 2)
    let size = 8
    for (let candidate = 280; candidate >= 8; candidate--) {
      const raster = rasterDenomMask(text, candidate)
      if (!raster) return 48
      if (glyphFitsEllipse(raster.mask, raster.width, raster.height, safeA, safeB)) {
        size = candidate
        break
      }
    }
    for (; size >= 8; size--) {
      const raster = rasterDenomMask(text, size)
      if (!raster) return 48
      if (shadedInkFitsEllipse(raster.mask, raster.width, raster.height, safeA, safeB)) {
        denomFitCache.set(key, size)
        return size
      }
    }
    denomFitCache.set(key, 8)
    return 8
  }

  function drawDenomination(text, corner, ink, dark) {
    const size = fitDenomSize(text, corner.a, corner.b)
    const raster = rasterDenomMask(text, size)
    if (!raster) return
    const shaded = renderShadedNumeral(raster.mask, raster.width, raster.height, parseInk(ink), dark, corner.gold)
    const overlay = document.createElement('canvas')
    overlay.width = raster.width
    overlay.height = raster.height
    const overlayCtx = overlay.getContext('2d')
    if (!overlayCtx || !overlayCtx.createImageData) return
    const image = overlayCtx.createImageData(raster.width, raster.height)
    image.data.set(shaded)
    overlayCtx.putImageData(image, 0, 0)
    ctx.drawImage(overlay, corner.cx - raster.width / 2, corner.cy - raster.height / 2)
  }

  function drawGuillocheRosette(cx, cy, radius, ink, alpha) {
    ctx.save()
    ctx.globalAlpha = alpha
    ctx.strokeStyle = ink
    ctx.lineWidth = 0.55
    for (let i = 0; i < 11; i++) {
      ctx.beginPath()
      for (let t = 0; t <= Math.PI * 2 + 0.02; t += 0.045) {
        const r = radius * (0.42 + 0.58 * Math.sin(t * 3 + i * 0.37))
        const x = cx + Math.cos(t + i * 0.28) * r
        const y = cy + Math.sin(t * 1.04 + i * 0.19) * r * 0.78
        if (t === 0) ctx.moveTo(x, y)
        else ctx.lineTo(x, y)
      }
      ctx.stroke()
    }
    ctx.beginPath()
    for (let t = 0; t <= Math.PI * 2 + 0.02; t += 0.04) {
      const r = radius * 0.34 * (1 + 0.18 * Math.sin(t * 8))
      const x = cx + Math.cos(t) * r * 1.15
      const y = cy + Math.sin(t) * r * 0.9
      if (t === 0) ctx.moveTo(x, y)
      else ctx.lineTo(x, y)
    }
    ctx.stroke()
    ctx.restore()
  }

  function drawMicroprintTrack(y, x0, x1, ink) {
    ctx.save()
    ctx.fillStyle = ink
    ctx.globalAlpha = 0.84
    ctx.font = font('PaperCinzel', 700, 7)
    ctx.textAlign = 'left'
    ctx.textBaseline = 'middle'
    const unit = 'THE MONERO CRYPTOGRAPHIC RESERVE · PRIVATE · UNTRACEABLE · FUNGIBLE · LEPRECHAUNSWAP.IO · '
    let x = x0
    while (x < x1) {
      ctx.fillText(unit, x, y)
      x += ctx.measureText(unit).width
    }
    ctx.restore()
  }

  function drawRibbonMotifs(denom, ink) {
    ctx.save()
    ctx.beginPath()
    ctx.rect(1338, 78, 50, 600)
    ctx.clip()
    ctx.fillStyle = ink
    ctx.font = font('PaperCinzel', 700, 8)
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    const glyphs = ['XMR', denom, 'XMR', '2026']
    for (let y = 96, i = 0; y < 670; y += 22, i++) {
      ctx.globalAlpha = 0.16 + (i % 3) * 0.05
      ctx.fillText(glyphs[i % glyphs.length], 1363, y)
    }
    ctx.restore()
  }

  function drawPanelFiligree(panel, ink) {
    ctx.save()
    ctx.strokeStyle = ink
    ctx.globalAlpha = 0.28
    ctx.lineWidth = 0.8
    const marks = [
      [panel.left + 10, panel.top + 10, 16, 16],
      [panel.right - 10, panel.top + 10, -16, 16],
      [panel.left + 10, panel.bottom - 10, 16, -16],
      [panel.right - 10, panel.bottom - 10, -16, -16]
    ]
    marks.forEach(mark => {
      ctx.beginPath()
      ctx.moveTo(mark[0], mark[1] + mark[3])
      ctx.lineTo(mark[0], mark[1])
      ctx.lineTo(mark[0] + mark[2], mark[1])
      ctx.stroke()
    })
    ctx.restore()
  }

  function drawFrontIntaglio(theme, denom) {
    const fieldAlpha = theme.dark ? 0.09 : 0.08
    const leprechaun = $('theme').value === 'leprechaun'
    drawGuillocheRosette(292, 268, 46, theme.ink, fieldAlpha)
    drawGuillocheRosette(1768, 268, 46, theme.ink, fieldAlpha)
    if (!leprechaun) {
      drawGuillocheRosette(300, 530, 52, theme.ink, fieldAlpha)
      drawGuillocheRosette(1760, 530, 52, theme.ink, fieldAlpha)
    } else {
      drawGuillocheRosette(300, 545, 44, theme.ink, fieldAlpha)
      drawGuillocheRosette(1760, 545, 44, theme.ink, fieldAlpha)
    }
    ctx.save()
    ctx.globalAlpha = theme.dark ? 0.1 : 0.08
    ctx.fillStyle = theme.ink
    ctx.font = font('PaperPlayfair', 800, 92)
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText('M', 300, 530)
    ctx.restore()
    drawRibbonMotifs(denom, theme.ink)
    drawMicroprintTrack(43, 268, 1832, theme.ink)
    drawMicroprintTrack(851, 268, 1488, theme.ink)
  }

  function drawBackIntaglio(theme) {
    drawGuillocheRosette(250, 384, 70, theme.ink, 0.06)
    drawGuillocheRosette(1850, 384, 70, theme.ink, 0.06)
  }

  function roundRect(x, y, w, h, r) {
    const radius = Math.min(r, w / 2, h / 2)
    ctx.beginPath()
    ctx.moveTo(x + radius, y)
    ctx.arcTo(x + w, y, x + w, y + h, radius)
    ctx.arcTo(x + w, y + h, x, y + h, radius)
    ctx.arcTo(x, y + h, x, y, radius)
    ctx.arcTo(x, y, x + w, y, radius)
    ctx.closePath()
  }

  function drawQr(text, x, y, size, dark) {
    const symbol = window.LeprechaunQr.create(text)
    const n = symbol.modules.size
    const quiet = 2
    const dim = n + quiet * 2
    const cell = size / dim
    ctx.fillStyle = '#fff'
    ctx.fillRect(x, y, size, size)
    ctx.fillStyle = dark
    for (let row = 0; row < n; row++) {
      for (let col = 0; col < n; col++) {
        if (!symbol.modules.get(row, col)) continue
        ctx.fillRect(x + (col + quiet) * cell, y + (row + quiet) * cell, cell + 0.3, cell + 0.3)
      }
    }
  }

  function drawQrInBox(text, x, y, w, h, darkTheme, qrDark) {
    const size = Math.min(w, h) - 8
    const qx = x + (w - size) / 2
    const qy = y + (h - size) / 2
    if (darkTheme) {
      ctx.fillStyle = '#f7f1de'
      roundRect(x + 4, y + 4, w - 8, h - 8, 8)
      ctx.fill()
    }
    drawQr(text, qx, qy, size, qrDark)
  }

  function normalizeDenom(value) {
    const trimmed = String(value || '').trim().replace(/\s*XMR$/i, '')
    if (!trimmed) return '1'
    if (trimmed === '∞' || trimmed.toLowerCase() === 'inf' || trimmed.toLowerCase() === 'infinity') return '∞'
    return trimmed
  }

  function maskValue(value) {
    if (!masked) return value
    return '•'.repeat(Math.min(48, Math.max(12, value.length)))
  }

  function hexLines(value) {
    return [value.slice(0, 16), value.slice(16, 32), value.slice(32, 48), value.slice(48, 64)]
  }

  function drawFront(theme, denom) {
    const title = 'THE MONERO CRYPTOGRAPHIC RESERVE'
    const titleSize = fitTextSize(title, 'PaperCinzel', 800, 46, 500, 3)
    ctx.fillStyle = theme.ink
    ctx.font = font('PaperCinzel', 800, titleSize)
    fillInkCentered(title, 1048, 62, 3)

    ctx.fillStyle = theme.ink
    ctx.font = font('PaperPinyon', 400, 50)
    fillInkCentered('M. Reserve', 470, 195)
    fillInkCentered('Leprechaun', 1630, 225)
    ctx.font = font('PaperBaskerville', 700, 12)
    fillInkCentered('RESERVE KEEPER', 470, 228, 1.5)
    fillInkCentered('PRIVACY MINT', 1630, 258, 1.5)

    drawImageBox(images.mascot, 894.5, 178, 306, 440)
    drawImageBox(images.monero, 406, 360, 80, 80)
    drawImageBox(images.tor, 1584, 379, 104, 42)

    ctx.fillStyle = theme.ink
    ctx.font = font('PaperCinzel', 800, 13)
    drawArcText('MONERO RESERVE', 446, 400, 56, Math.PI * 1.15, Math.PI * 1.85, false)
    ctx.font = font('PaperCinzel', 800, 11)
    drawArcText('MAINNET · XMR', 446, 400, 56, Math.PI * 0.82, Math.PI * 0.18, true)
    ctx.font = font('PaperCinzel', 800, 12)
    drawArcText('TOR ONION PRIVACY MINT', 1636, 400, 56, Math.PI * 1.18, Math.PI * 1.82, false)
    ctx.font = font('PaperCinzel', 800, 11)
    drawArcText('SERIES 2026', 1636, 400, 56, Math.PI * 0.78, Math.PI * 0.22, true)

    if ($('theme').value === 'leprechaun') {
      drawImageBox(images.cannabis, 187, 325, 135, 134)
      drawImageBox(images.cannabis, 1763, 337, 137, 136)
    }

    FRONT_CORNERS.forEach(corner => drawDenomination(denom, corner, theme.ink, theme.dark))

    if (wallet) {
      const address = wallet.address
      const mid = Math.ceil(address.length / 2)
      const line1 = address.slice(0, mid)
      const line2 = address.slice(mid)
      let size = 25
      ctx.font = font('PaperCourier', 700, size)
      setSpacing(0.5)
      while (size > 12 && Math.max(ctx.measureText(line1).width, ctx.measureText(line2).width) > 790) {
        size -= 1
        ctx.font = font('PaperCourier', 700, size)
      }
      const lineHeight = size + 2
      const blockHeight = lineHeight + 8 + lineHeight + 10 + 14
      const top = 692 + (774 - 692 - blockHeight) / 2
      ctx.fillStyle = theme.ink
      ctx.font = font('PaperCourier', 700, size)
      fillInkCentered(line1, 889.5, top + lineHeight / 2, 0.5)
      fillInkCentered(line2, 889.5, top + lineHeight + 8 + lineHeight / 2, 0.5)
      ctx.font = font('PaperCinzel', 700, 14)
      ctx.fillStyle = theme.muted
      fillInkCentered('PUBLIC DEPOSIT ADDRESS', 889.5, top + lineHeight + 8 + lineHeight + 10 + 7, 3)
      setSpacing(0)

      if (theme.dark) {
        ctx.fillStyle = '#f7f1de'
        roundRect(1526, 612, 176, 160, 8)
        ctx.fill()
      }
      drawQrInBox(wallet.address, 1518, 604, 192, 176, false, theme.qrDark)
    }
  }

  function drawKeyPanel(title, value, panel, qrSide, qrValue, theme) {
    const innerTop = 648
    const innerBottom = 800
    const qrSize = 112
    const qrX = qrSide === 'right' ? panel.right - qrSize - 28 : panel.left + 28
    const qrY = innerTop + (innerBottom - innerTop - qrSize) / 2
    const textLeft = qrSide === 'right' ? panel.left + 36 : qrX + qrSize + 18
    const textRight = qrSide === 'right' ? qrX - 14 : panel.right - 36
    const textCx = (textLeft + textRight) / 2
    ctx.fillStyle = theme.muted
    ctx.font = font('PaperCinzel', 700, 14)
    fillInkCentered(title, textCx, innerTop + 18, 1.5)
    ctx.fillStyle = theme.ink
    ctx.font = font('PaperCourier', 700, 16)
    hexLines(value).forEach((line, i) => fillInkCentered(line, textCx, innerTop + 44 + i * 26))
    drawQrInBox(qrValue, qrX, qrY, qrSize, qrSize, theme.dark, theme.qrDark)
  }

  function drawBack(theme, denom) {
    const header = 'IN CRYPTOGRAPHY WE TRUST'
    const headerSize = fitTextSize(header, 'PaperCinzel', 800, BACK_HEADER_PLAQUE.startSize, BACK_HEADER_PLAQUE.maxWidth, BACK_HEADER_PLAQUE.spacing)
    ctx.fillStyle = theme.ink
    ctx.font = font('PaperCinzel', 800, headerSize)
    fillInkCentered(header, BACK_HEADER_PLAQUE.cx, BACK_HEADER_PLAQUE.cy, BACK_HEADER_PLAQUE.spacing)

    BACK_CORNERS.forEach(corner => drawDenomination(denom, corner, theme.ink, theme.dark))

    ctx.fillStyle = theme.ink
    ctx.font = font('PaperCinzel', 700, 18)
    fillInkCentered('TWENTY-FIVE WORD RECOVERY SEED', 1050, 246, 3)

    if (wallet) {
      wallet.words.forEach((word, index) => {
        const col = index % 5
        const row = Math.floor(index / 5)
        const x = SEED_COLS[col]
        const y = SEED_ROWS[row]
        ctx.fillStyle = theme.muted
        ctx.font = font('PaperBaskerville', 700, 18)
        ctx.textAlign = 'right'
        ctx.textBaseline = 'middle'
        ctx.fillText(String(index + 1).padStart(2, '0'), x - 118, y)
        ctx.fillStyle = theme.ink
        ctx.font = font('PaperBaskerville', 700, 30)
        ctx.textAlign = 'left'
        ctx.fillText(word, x - 104, y)
      })
      drawPanelFiligree({ left: 150, top: 575, right: 890, bottom: 830 }, theme.ink)
      drawKeyPanel('PRIVATE SPEND KEY', wallet.privateSpendKey, { left: 150, top: 575, right: 890, bottom: 830 }, 'right', wallet.privateSpendKey, theme)
      drawPanelFiligree({ left: 1210, top: 575, right: 1950, bottom: 830 }, theme.ink)
      drawKeyPanel('PRIVATE VIEW KEY', wallet.privateViewKey, { left: 1210, top: 575, right: 1950, bottom: 830 }, 'left', wallet.privateViewKey, theme)
    }

    ctx.fillStyle = theme.muted
    ctx.font = font('PaperCinzel', 700, 13)
    fillInkCentered('RESTORE', 1050, 668, 2)
    fillInkCentered('HEIGHT', 1050, 686, 2)
    ctx.fillStyle = theme.ink
    ctx.font = font('PaperBaskerville', 700, 22)
    fillInkCentered(($('restore') && $('restore').value.trim()) || '—', 1050, 724)
  }

  function draw() {
    const themeId = $('theme').value
    const theme = THEMES[themeId] || THEMES.leprechaun
    const denom = normalizeDenom($('denom').value)
    const side = $('side').value
    const plate = images.plates[themeId + '-' + side]
    ctx.clearRect(0, 0, W, H)
    if (plate) ctx.drawImage(plate, 0, 0, W, H)
    else {
      ctx.fillStyle = theme.dark ? '#0b2418' : '#efe6c9'
      ctx.fillRect(0, 0, W, H)
    }
    if (side === 'front') {
      drawFrontIntaglio(theme, denom)
      drawFront(theme, denom)
    } else {
      drawBackIntaglio(theme)
      drawBack(theme, denom)
    }
    syncFoilVisibility()

    if (wallet) {
      $('address').textContent = wallet.address
      $('spend').textContent = masked ? '••••' : wallet.privateSpendKey
      $('view').textContent = masked ? '••••' : wallet.privateViewKey
      $('seed').textContent = masked ? '••••' : wallet.mnemonic
    }
  }

  function loadImage(src) {
    return new Promise(resolve => {
      if (!src) return resolve(null)
      const image = new Image()
      image.onload = () => resolve(image)
      image.onerror = () => resolve(null)
      image.src = src
    })
  }

  async function loadFonts() {
    const fonts = assets.fonts || {}
    const specs = [
      ['PaperCinzel', fonts.cinzel800, '800'],
      ['PaperCinzel', fonts.cinzel700, '700'],
      ['PaperPlayfair', fonts.playfair800, '800'],
      ['PaperBaskerville', fonts.baskerville700, '700'],
      ['PaperPinyon', fonts.pinyon, '400'],
      ['PaperCourier', fonts.courierBold, '700']
    ]
    if (typeof FontFace === 'undefined') return
    await Promise.all(specs.map(async spec => {
      if (!spec[1]) return
      const face = new FontFace(spec[0], 'url(' + spec[1] + ')', { weight: spec[2], style: 'normal' })
      document.fonts.add(await face.load())
    }))
    await document.fonts.ready
  }

  async function boot() {
    await loadFonts()
    const plates = assets.plates || {}
    await Promise.all(Object.keys(plates).map(async key => {
      images.plates[key] = await loadImage(plates[key])
    }))
    images.mascot = await loadImage(assets.mascot)
    images.monero = await loadImage(assets.monero)
    images.tor = await loadImage(assets.tor)
    images.cannabis = await loadImage(assets.cannabis)
    draw()
  }

  const foil = $('foil')
  const foilCtx = foil ? foil.getContext('2d') : null
  const FOIL_PANELS = [
    { left: 176, top: 216, right: 1924, bottom: 524 },
    { left: 150, top: 575, right: 890, bottom: 830 },
    { left: 1210, top: 575, right: 1950, bottom: 830 }
  ]
  let foilScratching = false
  let foilLast = null

  function roundFoilRect(c, x, y, w, h, r) {
    const radius = Math.min(r, w / 2, h / 2)
    c.beginPath()
    c.moveTo(x + radius, y)
    c.arcTo(x + w, y, x + w, y + h, radius)
    c.arcTo(x + w, y + h, x, y + h, radius)
    c.arcTo(x, y + h, x, y, radius)
    c.arcTo(x, y, x + w, y, radius)
    c.closePath()
  }

  function paintFoilPanel(panel) {
    if (!foilCtx) return
    const w = panel.right - panel.left
    const h = panel.bottom - panel.top
    foilCtx.save()
    roundFoilRect(foilCtx, panel.left, panel.top, w, h, 10)
    foilCtx.clip()
    const metal = foilCtx.createLinearGradient(panel.left, panel.top, panel.right, panel.bottom)
    metal.addColorStop(0, '#d9dde3')
    metal.addColorStop(0.18, '#f4f1e4')
    metal.addColorStop(0.36, '#b7c0c8')
    metal.addColorStop(0.52, '#efe6c4')
    metal.addColorStop(0.7, '#c5ccd3')
    metal.addColorStop(0.86, '#f7f3e6')
    metal.addColorStop(1, '#aeb6be')
    foilCtx.fillStyle = metal
    foilCtx.fillRect(panel.left, panel.top, w, h)
    const holo = foilCtx.createLinearGradient(panel.left, panel.bottom, panel.right, panel.top)
    holo.addColorStop(0, 'rgba(255, 120, 180, 0.16)')
    holo.addColorStop(0.25, 'rgba(120, 220, 255, 0.18)')
    holo.addColorStop(0.5, 'rgba(255, 220, 90, 0.16)')
    holo.addColorStop(0.75, 'rgba(160, 120, 255, 0.16)')
    holo.addColorStop(1, 'rgba(120, 255, 190, 0.14)')
    foilCtx.fillStyle = holo
    foilCtx.fillRect(panel.left, panel.top, w, h)
    foilCtx.strokeStyle = 'rgba(70, 78, 88, 0.22)'
    foilCtx.lineWidth = 0.7
    for (let x = panel.left - h; x < panel.right + h; x += 5) {
      foilCtx.beginPath()
      foilCtx.moveTo(x, panel.top)
      foilCtx.lineTo(x + h, panel.bottom)
      foilCtx.stroke()
    }
    foilCtx.fillStyle = 'rgba(55, 48, 28, 0.55)'
    foilCtx.font = '700 13px "PaperCinzel", "Times New Roman", serif'
    foilCtx.textAlign = 'center'
    foilCtx.textBaseline = 'middle'
    const label = 'SCRATCH TO REVEAL · TAMPER-EVIDENT FOIL'
    foilCtx.fillText(label, (panel.left + panel.right) / 2 + 0.6, (panel.top + panel.bottom) / 2 + 0.7)
    foilCtx.fillStyle = 'rgba(255, 252, 240, 0.82)'
    foilCtx.fillText(label, (panel.left + panel.right) / 2, (panel.top + panel.bottom) / 2)
    foilCtx.restore()
    foilCtx.save()
    foilCtx.strokeStyle = 'rgba(90, 78, 42, 0.7)'
    foilCtx.lineWidth = 2
    roundFoilRect(foilCtx, panel.left, panel.top, w, h, 10)
    foilCtx.stroke()
    foilCtx.restore()
  }

  function resealFoil() {
    if (!foil || !foilCtx) return
    foil.width = 2100
    foil.height = 894
    foilCtx.clearRect(0, 0, 2100, 894)
    FOIL_PANELS.forEach(paintFoilPanel)
    updateFoilStatus(0)
    syncFoilVisibility()
  }

  function foilRatio() {
    if (!foilCtx) return 0
    let total = 0
    let cleared = 0
    FOIL_PANELS.forEach(panel => {
      const w = panel.right - panel.left
      const h = panel.bottom - panel.top
      const data = foilCtx.getImageData(panel.left, panel.top, w, h).data
      for (let i = 3; i < data.length; i += 16) {
        total += 1
        if (data[i] < 40) cleared += 1
      }
    })
    return total ? cleared / total : 0
  }

  function updateFoilStatus(ratio) {
    if (!$('foilStatus')) return
    if (ratio <= 0.01) $('foilStatus').textContent = 'Scratch Foil: sealed'
    else if (ratio >= 0.98) $('foilStatus').textContent = 'Scratch Foil: revealed'
    else $('foilStatus').textContent = 'Scratch Foil: ' + Math.round(ratio * 100) + '% scratched'
  }

  function syncFoilVisibility() {
    if (!foil) return
    foil.style.display = $('side').value === 'back' ? 'block' : 'none'
  }

  function foilPoint(event) {
    const rect = foil.getBoundingClientRect()
    return {
      x: ((event.clientX - rect.left) / rect.width) * foil.width,
      y: ((event.clientY - rect.top) / rect.height) * foil.height
    }
  }

  function scratchAt(x, y) {
    if (!foilCtx) return
    foilCtx.save()
    foilCtx.globalCompositeOperation = 'destination-out'
    const brush = foilCtx.createRadialGradient(x, y, 4, x, y, 28)
    brush.addColorStop(0, 'rgba(0,0,0,1)')
    brush.addColorStop(0.72, 'rgba(0,0,0,0.88)')
    brush.addColorStop(1, 'rgba(0,0,0,0)')
    foilCtx.fillStyle = brush
    foilCtx.beginPath()
    foilCtx.arc(x, y, 28, 0, Math.PI * 2)
    foilCtx.fill()
    foilCtx.restore()
  }

  function scratchStroke(to) {
    if (!foilLast) scratchAt(to.x, to.y)
    else {
      const dx = to.x - foilLast.x
      const dy = to.y - foilLast.y
      const dist = Math.hypot(dx, dy)
      const steps = Math.max(1, Math.ceil(dist / 10))
      for (let i = 1; i <= steps; i++) scratchAt(foilLast.x + dx * i / steps, foilLast.y + dy * i / steps)
    }
    foilLast = to
    updateFoilStatus(foilRatio())
  }

  if (foil) {
    foil.style.touchAction = 'none'
    foil.onpointerdown = event => {
      foil.setPointerCapture(event.pointerId)
      foilScratching = true
      foilLast = null
      scratchStroke(foilPoint(event))
    }
    foil.onpointermove = event => {
      if (!foilScratching) return
      scratchStroke(foilPoint(event))
    }
    foil.onpointerup = foil.onpointercancel = () => {
      foilScratching = false
      foilLast = null
    }
  }
  if ($('revealFoil')) $('revealFoil').onclick = () => {
    if (foilCtx) foilCtx.clearRect(0, 0, foil.width, foil.height)
    updateFoilStatus(1)
  }
  if ($('resealFoil')) $('resealFoil').onclick = resealFoil

  $('generate').onclick = () => {
    wallet = window.LeprechaunWallet.generateWallet(extra.length ? new Uint8Array(extra) : null)
    extra = []
    resealFoil()
    draw()
  }
  $('inspect').onclick = () => {
    try {
      const seed = $('inspectIn').value.trim()
      wallet = seed.length === 64 ? window.LeprechaunWallet.walletFromSpendKey(seed) : window.LeprechaunWallet.walletFromMnemonic(seed)
      $('inspectOut').textContent = wallet.address
      resealFoil()
      draw()
    } catch (error) {
      $('inspectOut').textContent = error.message
    }
  }
  $('mask').onclick = () => {
    masked = !masked
    draw()
  }
  $('theme').onchange = draw
  $('side').onchange = draw
  $('denom').oninput = draw
  if ($('restore')) $('restore').oninput = draw
  $('entropy').onmousemove = event => {
    extra.push(event.clientX & 255, event.clientY & 255, Date.now() & 255)
    if (extra.length > 4096) extra = extra.slice(-4096)
    $('meter').textContent = Math.min(256, Math.floor(extra.length / 3)) + ' extra samples mixed on generate'
  }
  $('print').onclick = () => window.print()
  $('png').onclick = () => {
    const link = document.createElement('a')
    link.download = 'leprechaun-monero-bill.png'
    link.href = canvas.toDataURL('image/png')
    link.click()
  }
  resealFoil()
  boot()
})()
