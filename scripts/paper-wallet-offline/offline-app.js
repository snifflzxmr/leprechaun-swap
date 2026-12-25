(function () {
  const $ = id => document.getElementById(id)
  let wallet = null
  let extra = []
  let masked = true
  const canvas = $('bill')
  const ctx = canvas.getContext('2d')

  function status() {
    $('net').textContent = navigator.onLine ? 'Online — disconnect before funding a cold bill' : 'Offline'
    $('net').className = navigator.onLine ? 'badge online' : 'badge offline'
  }
  window.addEventListener('online', status)
  window.addEventListener('offline', status)
  status()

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

  function draw() {
    const theme = $('theme').value
    const palettes = {
      leprechaun: ['#0b2418', '#d4af37', '#f4e6b3'],
      obsidian: ['#121212', '#ff6600', '#f4f0ea'],
      tor: ['#16122b', '#9b7bff', '#efe8ff'],
      classic: ['#efe6c9', '#1f6b3a', '#1d3b28']
    }
    const [paper, accent, ink] = palettes[theme]
    ctx.fillStyle = paper
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    ctx.strokeStyle = accent
    ctx.lineWidth = 8
    ctx.strokeRect(16, 16, canvas.width - 32, canvas.height - 32)
    ctx.strokeStyle = accent
    ctx.globalAlpha = 0.25
    for (let i = 0; i < 18; i++) {
      ctx.beginPath()
      for (let a = 0; a < Math.PI * 2; a += 0.03) {
        const r = 160 + 40 * Math.sin(a * 5 + i)
        const x = canvas.width / 2 + Math.cos(a + i * 0.2) * r * 1.6
        const y = canvas.height / 2 + Math.sin(a) * r * 0.7
        if (a === 0) ctx.moveTo(x, y)
        else ctx.lineTo(x, y)
      }
      ctx.stroke()
    }
    ctx.globalAlpha = 1
    ctx.fillStyle = accent
    ctx.font = '700 28px Georgia, serif'
    ctx.textAlign = 'center'
    ctx.fillText($('title').value || 'Leprechaun Swap', canvas.width / 2, 58)
    ctx.fillStyle = ink
    ctx.font = '700 42px Georgia, serif'
    ctx.fillText($('denom').value || 'XMR', canvas.width / 2, 110)
    ctx.font = '600 14px sans-serif'
    ctx.fillText($('side').value === 'front' ? 'PUBLIC DEPOSIT SIDE' : 'VAULT COLD STORAGE SIDE', canvas.width / 2, 138)
    if (!wallet) return
    if ($('side').value === 'front') {
      ctx.textAlign = 'left'
      ctx.font = '600 16px monospace'
      ctx.fillText(wallet.address.slice(0, 48), 48, 200)
      ctx.fillText(wallet.address.slice(48), 48, 224)
      drawQr(wallet.address, canvas.width - 280, 170, 220)
    } else {
      ctx.textAlign = 'left'
      ctx.font = '600 14px sans-serif'
      wallet.words.forEach((word, i) => {
        const col = i % 5
        const row = Math.floor(i / 5)
        ctx.fillText((i + 1) + '. ' + (masked ? '••••' : word), 48 + col * 180, 180 + row * 28)
      })
      ctx.font = '600 13px monospace'
      ctx.fillText('Spend: ' + (masked ? '••••' : wallet.privateSpendKey), 48, 360)
      ctx.fillText('View:  ' + (masked ? '••••' : wallet.privateViewKey), 48, 384)
      if (!masked) {
        drawQr(wallet.privateSpendKey, 48, 410, 140)
        drawQr(wallet.privateViewKey, 220, 410, 140)
      }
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
