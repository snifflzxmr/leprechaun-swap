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

  function inkFitsEllipse(data, width, height, a, b) {
    const cx = (width - 1) / 2
    const cy = (height - 1) / 2
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        if (data[(y * width + x) * 4 + 3] <= 40) continue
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
    const off = document.createElement('canvas')
    const octx = off.getContext('2d', { willReadFrequently: true })
    if (!octx) return 48
    const safeA = Math.max(8, a - 2)
    const safeB = Math.max(8, b - 2)
    for (let size = 280; size >= 8; size--) {
      const pad = Math.ceil(size * 0.6) + 8
      off.width = pad * 2
      off.height = pad * 2
      octx.clearRect(0, 0, off.width, off.height)
      octx.font = font('PaperPlayfair', 800, size)
      octx.fillStyle = '#000'
      octx.textAlign = 'center'
      octx.textBaseline = 'middle'
      octx.fillText(text, pad, pad)
      const pixels = octx.getImageData(0, 0, off.width, off.height)
      if (inkFitsEllipse(pixels.data, off.width, off.height, safeA, safeB)) {
        denomFitCache.set(key, size)
        return size
      }
    }
    denomFitCache.set(key, 8)
    return 8
  }

  function drawDenomination(text, corner, ink, gold) {
    const size = fitDenomSize(text, corner.a, corner.b)
    ctx.save()
    ctx.font = font('PaperPlayfair', 800, size)
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.lineJoin = 'round'
    ctx.miterLimit = 2
    ctx.fillStyle = corner.gold ? 'rgba(90, 58, 8, 0.45)' : 'rgba(0, 0, 0, 0.28)'
    ctx.fillText(text, corner.cx + 1.35, corner.cy + 1.55)
    if (corner.gold) {
      const gradient = ctx.createLinearGradient(corner.cx - corner.a, corner.cy - corner.b, corner.cx + corner.a, corner.cy + corner.b)
      gradient.addColorStop(0, '#8a6410')
      gradient.addColorStop(0.22, gold)
      gradient.addColorStop(0.48, '#fff4c2')
      gradient.addColorStop(0.72, gold)
      gradient.addColorStop(1, '#7a560c')
      ctx.fillStyle = gradient
    } else {
      ctx.fillStyle = ink
    }
    ctx.fillText(text, corner.cx, corner.cy)
    ctx.strokeStyle = corner.gold ? '#6d4e0c' : ink
    ctx.lineWidth = Math.max(1.05, size / 78)
    ctx.strokeText(text, corner.cx, corner.cy)
    ctx.strokeStyle = corner.gold ? '#fff6cc' : 'rgba(255,255,255,0.55)'
    ctx.lineWidth = Math.max(0.55, size / 140)
    ctx.strokeText(text, corner.cx - 0.35, corner.cy - 0.4)
    ctx.restore()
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
    ctx.save()
    ctx.fillStyle = theme.ink
    ctx.font = font('PaperCinzel', 700, 11)
    fillInkCentered('SERIES 2026', 300, 628, 1.4)
    ctx.font = font('PaperCinzel', 700, 9)
    fillInkCentered('A1', 268, 652, 1)
    fillInkCentered('FW B26', 1768, 560, 1)
    ctx.font = font('PaperBaskerville', 700, 9)
    fillInkCentered('THIS NOTE IS PRIVATE TENDER FOR ALL DEBTS, PUBLIC AND PRIVATE', 889.5, 668, 0.6)
    ctx.restore()
  }

  function drawBackIntaglio(theme) {
    drawGuillocheRosette(250, 384, 70, theme.ink, 0.06)
    drawGuillocheRosette(1850, 384, 70, theme.ink, 0.06)
    drawMicroprintTrack(43, 268, 1832, theme.ink)
    drawMicroprintTrack(851, 268, 1832, theme.ink)
    ctx.save()
    ctx.fillStyle = theme.muted
    ctx.font = font('PaperCinzel', 700, 11)
    fillInkCentered('COLD STORAGE VAULT · FOLD & SEAL TO PROTECT RECOVERY SEED', 1050, 548, 1.2)
    ctx.restore()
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

    FRONT_CORNERS.forEach(corner => drawDenomination(denom, corner, theme.ink, theme.gold))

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

    BACK_CORNERS.forEach(corner => drawDenomination(denom, corner, theme.ink, theme.gold))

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
