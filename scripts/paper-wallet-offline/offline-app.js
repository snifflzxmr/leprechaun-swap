(function () {
  const $ = id => document.getElementById(id)
  let wallet = null
  let extra = []
  let masked = true
  let side = 'front'
  const canvas = $('bill')
  const ctx = canvas.getContext('2d')
  const mint = window.LeprechaunMint
  canvas.width = mint.BILL_WIDTH
  canvas.height = mint.BILL_HEIGHT

  const images = {}
  function loadEmbedded(key, src) {
    if (!src) return
    const image = new Image()
    image.onload = () => {
      images[key] = image
      draw()
    }
    image.src = src
  }
  loadEmbedded('logoMark', window.LEPRECHAUN_MARK_DATA_URI)
  loadEmbedded('logo', window.LEPRECHAUN_MARK_DATA_URI)

  function status() {
    $('net').textContent = navigator.onLine ? 'Online — disconnect before funding a cold bill' : 'Offline'
    $('net').className = navigator.onLine ? 'badge online' : 'badge offline'
  }
  window.addEventListener('online', status)
  window.addEventListener('offline', status)
  status()

  function derivedSerial(address) {
    const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
    let hash = 2166136261
    const text = address + '|offline|serial'
    for (let i = 0; i < text.length; i++) {
      hash ^= text.charCodeAt(i)
      hash = Math.imul(hash, 16777619)
    }
    let body = ''
    for (let i = 0; i < 8; i++) {
      hash = Math.imul(hash ^ (hash >>> 13), 16777619)
      body += alphabet[(hash >>> 0) % alphabet.length]
    }
    return 'XM ' + body + ' ' + String.fromCharCode(65 + ((hash >>> 0) % 26))
  }

  function drawQr(target, text, x, y, size, dark, light) {
    const symbol = window.LeprechaunQr.create(text)
    const n = symbol.modules.size
    const quiet = 2
    const dim = n + quiet * 2
    const cell = size / dim
    target.fillStyle = light || '#fff'
    target.fillRect(x, y, size, size)
    target.fillStyle = dark || '#06110d'
    for (let row = 0; row < n; row++) {
      for (let col = 0; col < n; col++) {
        if (!symbol.modules.get(row, col)) continue
        target.fillRect(x + (col + quiet) * cell, y + (row + quiet) * cell, cell + 0.3, cell + 0.3)
      }
    }
  }

  function currentDesign() {
    const theme = $('theme').value
    const papers = {
      classic: ['#f3ead2', '#1f4d32'],
      leprechaun: ['#0c2a1b', '#d4af37'],
      obsidian: ['#161616', '#ff6600'],
      tor: ['#1a1230', '#c9b6ff']
    }
    const [paper, accent] = papers[theme] || papers.classic
    return {
      theme,
      primary: paper,
      accent,
      guilloche: 'rose',
      density: 8,
      watermark: theme === 'obsidian' ? 'monero' : theme === 'tor' ? 'tor' : 'leprechaun',
      denomination: $('denom').value || '1 XMR',
      title: $('title').value || 'UNITED PRIVACY RESERVE NOTE',
      motto: 'IN CRYPTOGRAPHY WE TRUST',
      serial: '',
      fields: {
        address: true,
        addressQr: true,
        mnemonic: true,
        spendKey: true,
        spendQr: true,
        viewKey: true,
        viewQr: true,
        restore: true,
        foldMarks: true
      }
    }
  }

  function draw() {
    const design = currentDesign()
    const serial = wallet ? derivedSerial(wallet.address) : 'XM UNISSUED A'
    mint.drawBillSide(
      ctx,
      side,
      design,
      {
        wallet,
        address: wallet ? wallet.address : '',
        restoreDate: new Date().toISOString().slice(0, 10),
        restoreHeight: '',
        masked: false,
        serial
      },
      images,
      drawQr
    )

    syncFoilVisibility()
    if (!wallet) return
    $('address').textContent = wallet.address
    $('spend').textContent = masked ? '••••' : wallet.privateSpendKey
    $('view').textContent = masked ? '••••' : wallet.privateViewKey
    $('seed').textContent = masked ? '••••' : wallet.mnemonic
  }

  const foil = $('foil')
  const foilCtx = foil ? foil.getContext('2d') : null
  const FOIL_PANELS = [
    { left: 210, top: 200, right: 2190, bottom: 456 },
    { left: 210, top: 492, right: 910, bottom: 852 },
    { left: 930, top: 492, right: 1630, bottom: 852 }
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
    roundFoilRect(foilCtx, panel.left, panel.top, w, h, 14)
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
    foilCtx.strokeStyle = 'rgba(255, 255, 255, 0.28)'
    for (let y = panel.top; y < panel.bottom; y += 3) {
      foilCtx.beginPath()
      foilCtx.moveTo(panel.left, y)
      foilCtx.lineTo(panel.right, y + 0.4)
      foilCtx.stroke()
    }
    foilCtx.fillStyle = 'rgba(55, 48, 28, 0.55)'
    foilCtx.font = '700 16px "Times New Roman", Georgia, serif'
    foilCtx.textAlign = 'center'
    foilCtx.textBaseline = 'middle'
    const label = 'SCRATCH TO REVEAL · TAMPER-EVIDENT FOIL'
    foilCtx.fillText(label, (panel.left + panel.right) / 2 + 0.7, (panel.top + panel.bottom) / 2 + 0.8)
    foilCtx.fillStyle = 'rgba(255, 252, 240, 0.86)'
    foilCtx.fillText(label, (panel.left + panel.right) / 2, (panel.top + panel.bottom) / 2)
    foilCtx.restore()
    foilCtx.save()
    foilCtx.strokeStyle = 'rgba(90, 78, 42, 0.7)'
    foilCtx.lineWidth = 2
    roundFoilRect(foilCtx, panel.left, panel.top, w, h, 14)
    foilCtx.stroke()
    foilCtx.restore()
  }

  function resealFoil() {
    if (!foil || !foilCtx) return
    foil.width = 2400
    foil.height = 1020
    foilCtx.clearRect(0, 0, 2400, 1020)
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
    foil.style.display = side === 'back' ? 'block' : 'none'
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
    const brush = foilCtx.createRadialGradient(x, y, 5, x, y, 32)
    brush.addColorStop(0, 'rgba(0,0,0,1)')
    brush.addColorStop(0.72, 'rgba(0,0,0,0.88)')
    brush.addColorStop(1, 'rgba(0,0,0,0)')
    foilCtx.fillStyle = brush
    foilCtx.beginPath()
    foilCtx.arc(x, y, 32, 0, Math.PI * 2)
    foilCtx.fill()
    foilCtx.restore()
  }

  function scratchStroke(to) {
    if (!foilLast) scratchAt(to.x, to.y)
    else {
      const dx = to.x - foilLast.x
      const dy = to.y - foilLast.y
      const dist = Math.hypot(dx, dy)
      const steps = Math.max(1, Math.ceil(dist / 11))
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
    masked = true
    side = 'front'
    $('side').value = 'front'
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
  $('flip').onclick = () => {
    side = side === 'front' ? 'back' : 'front'
    $('side').value = side
    syncFoilVisibility()
    draw()
  }
  $('theme').onchange = draw
  $('side').onchange = () => {
    side = $('side').value
    syncFoilVisibility()
    draw()
  }
  $('denom').oninput = draw
  $('title').oninput = draw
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
  draw()
})()
