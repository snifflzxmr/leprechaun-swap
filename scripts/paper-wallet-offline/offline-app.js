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
        masked,
        serial
      },
      images,
      drawQr
    )

    if (!wallet) return
    $('address').textContent = wallet.address
    $('spend').textContent = masked ? '••••' : wallet.privateSpendKey
    $('view').textContent = masked ? '••••' : wallet.privateViewKey
    $('seed').textContent = masked ? '••••' : wallet.mnemonic
  }

  $('generate').onclick = () => {
    wallet = window.LeprechaunWallet.generateWallet(extra.length ? new Uint8Array(extra) : null)
    extra = []
    masked = true
    side = 'front'
    $('side').value = 'front'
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
  $('flip').onclick = () => {
    side = side === 'front' ? 'back' : 'front'
    $('side').value = side
    draw()
  }
  $('theme').onchange = draw
  $('side').onchange = () => {
    side = $('side').value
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
  draw()
})()
