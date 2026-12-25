(function () {
  const $ = id => document.getElementById(id)
  let wallet = null
  let extra = []
  let masked = true
  const canvas = $('bill')
  const ctx = canvas.getContext('2d')
  const W = canvas.width
  const H = canvas.height

  function status() {
    $('net').textContent = navigator.onLine ? 'Online — disconnect before funding a cold bill' : 'Offline'
    $('net').className = navigator.onLine ? 'badge online' : 'badge offline'
  }
  window.addEventListener('online', status)
  window.addEventListener('offline', status)
  status()

  function rgba(hex, alpha) {
    const value = hex.replace('#', '')
    const n = parseInt(value.length === 3 ? value.split('').map(ch => ch + ch).join('') : value, 16)
    return 'rgba(' + ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + alpha + ')'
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

  function panel(x, y, w, h, paper) {
    ctx.fillStyle = rgba(paper, 0.88)
    roundRect(x, y, w, h, 14)
    ctx.fill()
    ctx.strokeStyle = rgba('#ffffff', 0.08)
    ctx.lineWidth = 1
    ctx.stroke()
  }

  function drawQr(text, x, y, size) {
    const symbol = window.LeprechaunQr.create(text)
    const n = symbol.modules.size
    const quiet = 2
    const dim = n + quiet * 2
    const cell = size / dim
    ctx.fillStyle = '#fff'
    ctx.fillRect(x, y, size, size)
    ctx.fillStyle = '#06110d'
    for (let row = 0; row < n; row++) {
      for (let col = 0; col < n; col++) {
        if (!symbol.modules.get(row, col)) continue
        ctx.fillRect(x + (col + quiet) * cell, y + (row + quiet) * cell, cell + 0.3, cell + 0.3)
      }
    }
  }

  function drawGuilloche(accent) {
    ctx.save()
    ctx.strokeStyle = rgba(accent, 0.11)
    ctx.lineWidth = 0.8
    const cx = W / 2
    const cy = H / 2
    for (let i = 0; i < 14; i++) {
      ctx.beginPath()
      for (let a = 0; a <= Math.PI * 2 + 0.02; a += 0.03) {
        const r = 150 + 36 * Math.sin(a * 5 + i)
        const x = cx + Math.cos(a + i * 0.18) * r * 1.7
        const y = cy + Math.sin(a) * r * 0.72
        if (a === 0) ctx.moveTo(x, y)
        else ctx.lineTo(x, y)
      }
      ctx.stroke()
    }
    ctx.restore()
  }

  function drawFrame(accent, ink) {
    ctx.save()
    ctx.strokeStyle = accent
    ctx.lineWidth = 8
    roundRect(16, 16, W - 32, H - 32, 16)
    ctx.stroke()
    ctx.lineWidth = 2
    ctx.strokeStyle = rgba(ink, 0.7)
    roundRect(30, 30, W - 60, H - 60, 12)
    ctx.stroke()
    ctx.restore()
  }

  function drawSeal(x, y, label, accent, ink) {
    ctx.save()
    ctx.translate(x, y)
    ctx.strokeStyle = accent
    ctx.fillStyle = rgba(accent, 0.12)
    ctx.lineWidth = 2
    ctx.beginPath()
    ctx.arc(0, 0, 42, 0, Math.PI * 2)
    ctx.fill()
    ctx.stroke()
    ctx.fillStyle = ink
    ctx.font = '700 13px Georgia, serif'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(String(label).slice(0, 10), 0, 0)
    ctx.restore()
  }

  function draw() {
    const theme = $('theme').value
    const palettes = {
      leprechaun: ['#0b2418', '#d4af37', '#f4e6b3'],
      obsidian: ['#121212', '#ff6600', '#f4f0ea'],
      tor: ['#16122b', '#9b7bff', '#efe8ff'],
      classic: ['#efe6c9', '#1f6b3a', '#1d3b28']
    }
    const [paper, accent, ink] = palettes[theme]
    const denom = $('denom').value || 'XMR'
    const side = $('side').value

    ctx.fillStyle = paper
    ctx.fillRect(0, 0, W, H)
    drawGuilloche(accent)
    drawFrame(accent, ink)
    drawSeal(78, 78, denom, accent, ink)
    drawSeal(W - 78, 78, denom, accent, ink)
    drawSeal(78, H - 78, denom, accent, ink)
    drawSeal(W - 78, H - 78, denom, accent, ink)

    ctx.fillStyle = accent
    ctx.font = '700 28px Georgia, serif'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'alphabetic'
    ctx.fillText($('title').value || 'Leprechaun Swap', W / 2, 62)
    ctx.fillStyle = ink
    ctx.font = '700 40px Georgia, serif'
    ctx.fillText(denom, W / 2, 108)
    ctx.font = '600 14px sans-serif'
    ctx.fillText(side === 'front' ? 'PUBLIC DEPOSIT SIDE' : 'VAULT COLD STORAGE SIDE', W / 2, 134)

    if (!wallet) return

    if (side === 'front') {
      panel(140, 390, 820, 220, paper)
      ctx.fillStyle = rgba(ink, 0.75)
      ctx.font = '600 14px sans-serif'
      ctx.textAlign = 'left'
      ctx.fillText('PRIMARY RECEIVE ADDRESS', 164, 420)
      ctx.fillStyle = ink
      ctx.font = '600 20px ui-monospace, monospace'
      const address = wallet.address
      ctx.fillText(address.slice(0, 24), 164, 456)
      ctx.fillText(address.slice(24, 48), 164, 486)
      ctx.fillText(address.slice(48, 72), 164, 516)
      ctx.fillText(address.slice(72), 164, 546)
      panel(990, 370, 270, 250, paper)
      drawQr(wallet.address, 1010, 386, 220)
      ctx.fillStyle = rgba(ink, 0.75)
      ctx.font = '600 13px sans-serif'
      ctx.textAlign = 'center'
      ctx.fillText('SCAN TO RECEIVE', 1120, 612)
    } else {
      panel(140, 150, 1120, 230, paper)
      ctx.fillStyle = rgba(ink, 0.75)
      ctx.font = '600 14px sans-serif'
      ctx.textAlign = 'left'
      ctx.fillText('25-WORD MONERO SEED', 164, 174)
      wallet.words.forEach((word, i) => {
        const col = i % 5
        const row = Math.floor(i / 5)
        const x = 164 + col * 214
        const y = 188 + row * 36
        ctx.fillStyle = rgba(accent, 0.18)
        roundRect(x, y, 200, 30, 6)
        ctx.fill()
        ctx.fillStyle = accent
        ctx.font = '700 12px sans-serif'
        ctx.fillText(String(i + 1).padStart(2, '0'), x + 10, y + 20)
        ctx.fillStyle = ink
        ctx.font = '600 15px sans-serif'
        ctx.fillText(masked ? '••••••' : word, x + 40, y + 20)
      })

      panel(140, 400, 520, 220, paper)
      ctx.fillStyle = rgba(ink, 0.75)
      ctx.font = '600 13px sans-serif'
      ctx.textAlign = 'left'
      ctx.fillText('PRIVATE SPEND KEY', 160, 424)
      ctx.fillStyle = ink
      ctx.font = '600 13px ui-monospace, monospace'
      const spend = masked ? '••••••••••••••••' : wallet.privateSpendKey
      ctx.fillText(spend.slice(0, 32), 160, 448)
      ctx.fillText(spend.slice(32), 160, 466)
      if (!masked) drawQr(wallet.privateSpendKey, 160, 482, 118)
      ctx.fillStyle = rgba(ink, 0.75)
      ctx.font = '600 12px sans-serif'
      ctx.fillText('Spend Key QR', 294, 548)

      panel(690, 400, 520, 220, paper)
      ctx.fillStyle = rgba(ink, 0.75)
      ctx.font = '600 13px sans-serif'
      ctx.fillText('PRIVATE VIEW KEY', 710, 424)
      ctx.fillStyle = ink
      ctx.font = '600 13px ui-monospace, monospace'
      const view = masked ? '••••••••••••••••' : wallet.privateViewKey
      ctx.fillText(view.slice(0, 32), 710, 448)
      ctx.fillText(view.slice(32), 710, 466)
      if (!masked) drawQr(wallet.privateViewKey, 710, 482, 118)
      ctx.fillStyle = rgba(ink, 0.75)
      ctx.font = '600 12px sans-serif'
      ctx.fillText('View Key QR', 844, 548)
    }

    $('address').textContent = wallet.address
    $('spend').textContent = masked ? '••••' : wallet.privateSpendKey
    $('view').textContent = masked ? '••••' : wallet.privateViewKey
    $('seed').textContent = masked ? '••••' : wallet.mnemonic
  }

  $('generate').onclick = () => {
    wallet = window.LeprechaunWallet.generateWallet(extra.length ? new Uint8Array(extra) : null)
    extra = []
    draw()
  }
  $('inspect').onclick = () => {
    try {
      const seed = $('inspectIn').value.trim()
      wallet = seed.length === 64 ? window.LeprechaunWallet.walletFromSpendKey(seed) : window.LeprechaunWallet.walletFromMnemonic(seed)
      $('inspectOut').textContent = wallet.address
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
  draw()
})()
