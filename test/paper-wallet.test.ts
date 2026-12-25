import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { keccak256 } from 'ethers'
import {
  generateWallet,
  inspectWallet,
  isStandardMainnetAddress,
  keccakBytes,
  mnemonicFromSeed,
  scReduce32,
  seedFromMnemonic,
  viewOnlyPayload,
  walletFromHexSpendKey,
  walletFromMnemonic,
  walletFromSeed
} from '../src/lib/paper-wallet/crypto.ts'
import { crc32Text } from '../src/lib/paper-wallet/crc32.ts'
import { MONERO_ENGLISH_WORDS } from '../src/lib/paper-wallet/wordlist.ts'
import { bytesToHex, hexToBytes } from '../src/lib/paper-wallet/bytes.ts'

const VECTORS = [
  {
    spend: 'af6082af29108abda69cc385dfed2102b892a871695367cb22a4b9b6df8b3206',
    view: '157874dc4e2961c872f87aaf4346146d0f596e2f116a51fbac01b693a8e3020a',
    publicSpend: '7aff30fbdc005ecb03f57a11e250e0d665621ffde1d44c6aa84a8212cc0d1236',
    publicView: '25c1b6920540fbcfcb0e36bd2c88f5c1e62e5ef1d621279e7230b47648e64a63',
    address: '46HSxE7KoiDaxWFWR1wmJfcrunNj4TLiPJqiCJkQn345A4JJzgBNhUvbkrYWJX4EVJZS4kJGfGj7CTW8GEUHsbEZCEupMt6',
    mnemonic:
      'spout midst duckling tepid odds glass enhanced avatar ocean rarest eavesdrop egotistic oxygen trying future airport session nanny tedious guru asylum superior cement cunning eavesdrop'
  },
  {
    spend: '11830f8a232b7b0152a709340bb653357d2aa92985f83b6e0dcf7cb2bf11330d',
    view: '21e63fb10d4adad609a327395e42d737bbd772dce53d64d2733c4aacc69eb300',
    publicSpend: '269e626955fe97f3853d768e0ad02bf92d0a95a8c03704fd8a96d5ad6a38c42a',
    publicView: 'b4e0cf1d4c7c60b590081db50e877e7576a36fb2c257f5f94932222d23d34b36',
    address: '435zP7PmQwYhjTJu7AmU8SigKVMsY9j3yjQfnwnfjRZM89Jp2ZxEpsyXNPKkr5hfwBLeYTiZeqfaLihPNWWEzbgN77gqFHp',
    mnemonic:
      'siblings together icing idols sovereign sprig suture aloof egotistic speedy diplomat impel wise glass long cafe perfect awakened ought enforce voted mime fight goggles egotistic'
  },
  {
    spend: '0a0214cf7716292246d277214830411b20d3cd08cd119dcd9e149d7bd1151e02',
    view: 'bd613fbad795df25b8218a7e4f80f4e3158db0646d1cb7d22d84f0b603a0f60b',
    publicSpend: '7e9f73449c1b3a9a83c25a641a95c8f74f7ccd309dd3fba5222ce349052af567',
    publicView: 'fad7d278ee9fedf0034da1812115c5a369d6bd67e1b076afbc4aee579a609ce3',
    address: '46RRCV68frZSqzBsh9TWf9iNDrYhPkABUUd16zFLoPECJPjd3AtuTyeh9RhSWAqiCLULKGf9SC1UHWPra64ykRiTSg3RPmW',
    mnemonic:
      'essential future brunt cajun upper ammo incur smelting usual tyrant tattoo virtual long hectare idols guarded blender usage ghost sample eagle shelter does dozen usage'
  },
  {
    spend: '6ee02ef8647856f4080882a1ec4fabee19ec047ca24d3abb13c0ce589a46f702',
    mnemonic:
      'vinegar talent sorry hybrid ultimate template nimbly jukebox axes inactive veered toenail pride plotting chrome victim agnostic science bailed paddles wounded peaches king laptop king'
  }
] as const

test('keccak-256 uses original Keccak padding, not NIST SHA3-256', () => {
  const empty = keccakBytes(new Uint8Array())
  assert.equal(bytesToHex(empty), 'c5d2460186f7233c927e7db2dcc703c0e500b653ca82273b7bfad8045d85a470')
  assert.equal(keccak256(new Uint8Array()).slice(2), bytesToHex(empty))
  assert.notEqual(bytesToHex(empty), 'a7ffc6f8bf1ed76651c14756a061d662f580ff4de43b49fa82d80a4b80f8434a')
})

test('the English wordlist has 1626 unique words and unique 3-letter prefixes', () => {
  assert.equal(MONERO_ENGLISH_WORDS.length, 1626)
  assert.equal(new Set(MONERO_ENGLISH_WORDS).size, 1626)
  assert.equal(new Set(MONERO_ENGLISH_WORDS.map(word => word.slice(0, 3))).size, 1626)
  assert.equal(MONERO_ENGLISH_WORDS[0], 'abbey')
  assert.equal(MONERO_ENGLISH_WORDS[1625], 'zoom')
})

test('published spend keys derive the official view keys, public keys, address, and 25-word seed', () => {
  for (const vector of VECTORS) {
    const wallet = walletFromHexSpendKey(vector.spend)
    assert.equal(wallet.privateSpendKey, vector.spend)
    assert.equal(wallet.mnemonic, vector.mnemonic)
    assert.equal(wallet.words.length, 25)
    assert.equal(wallet.address.length, 95)
    assert.equal(wallet.address.startsWith('4'), true)
    assert.equal(isStandardMainnetAddress(wallet.address), true)
    if ('view' in vector) {
      assert.equal(wallet.privateViewKey, vector.view)
      assert.equal(wallet.publicSpendKey, vector.publicSpend)
      assert.equal(wallet.publicViewKey, vector.publicView)
      assert.equal(wallet.address, vector.address)
    }
  }
})

test('mnemonic round-trips to the same spend key, view key, and address', () => {
  for (const vector of VECTORS) {
    const fromWords = walletFromMnemonic(vector.mnemonic)
    assert.equal(fromWords.privateSpendKey, vector.spend)
    const seed = seedFromMnemonic(vector.mnemonic)
    assert.equal(bytesToHex(seed), vector.spend)
    assert.equal(mnemonicFromSeed(seed).join(' '), vector.mnemonic)
    if ('address' in vector) assert.equal(fromWords.address, vector.address)
  }
})

test('an unreduced seed is reduced before keys and the mnemonic are produced', () => {
  const raw = hexToBytes('ffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffff')
  assert.ok(raw)
  const reduced = scReduce32(raw)
  const wallet = walletFromSeed(raw)
  assert.equal(wallet.privateSpendKey, bytesToHex(reduced))
  assert.notEqual(wallet.privateSpendKey, bytesToHex(raw))
  assert.equal(walletFromMnemonic(wallet.mnemonic).address, wallet.address)
})

test('inspect mode restores a published wallet and rejects a bad checksum', () => {
  const ok = inspectWallet({ mnemonic: VECTORS[0].mnemonic })
  assert.equal(ok.error, null)
  assert.equal(ok.wallet?.address, VECTORS[0].address)
  const bad = inspectWallet({ mnemonic: VECTORS[0].mnemonic.replace(/eavesdrop$/, 'abbey') })
  assert.equal(bad.wallet, null)
  assert.match(bad.error ?? '', /checksum/i)
})

test('generated wallets are real mainnet addresses and never reuse a seed', () => {
  const first = generateWallet()
  const second = generateWallet([new Uint8Array([1, 2, 3, 4])])
  assert.equal(isStandardMainnetAddress(first.address), true)
  assert.equal(first.privateSpendKey.length, 64)
  assert.equal(first.privateViewKey.length, 64)
  assert.equal(first.words.length, 25)
  assert.notEqual(first.address, second.address)
  assert.equal(walletFromMnemonic(first.mnemonic).address, first.address)
})

test('view-only export includes the address and view key, and never the spend key', () => {
  const wallet = walletFromHexSpendKey(VECTORS[0].spend)
  const text = viewOnlyPayload(wallet, '2026-12-25')
  assert.match(text, new RegExp(wallet.address))
  assert.match(text, new RegExp(wallet.privateViewKey))
  assert.equal(text.includes(wallet.privateSpendKey), false)
  assert.equal(text.includes(wallet.mnemonic), false)
})

test('the offline runtime derives the published mainnet vector', async () => {
  const { OFFLINE_RUNTIME_SOURCE } = await import('../src/lib/paper-wallet/offline-runtime-source.ts')
  const { createContext, runInContext } = await import('node:vm')
  const ctx: Record<string, unknown> = {
    window: {},
    document: {
      createElement: () => ({
        width: 0,
        height: 0,
        getContext: () => ({
          drawImage() {},
          clearRect() {},
          fillText() {},
          measureText: () => ({ width: 10 }),
          getImageData: () => ({ data: new Uint8ClampedArray(16) }),
          createImageData: (w: number, h: number) => ({ data: new Uint8ClampedArray(Math.max(4, w * h * 4)) }),
          putImageData() {},
          fillStyle: '',
          font: '',
          textAlign: '',
          textBaseline: ''
        })
      }),
      getElementById: (id: string) => {
        if (id === 'bill') {
          return {
            getContext: () =>
              new Proxy(
                {
                  fillStyle: '',
                  strokeStyle: '',
                  lineWidth: 1,
                  globalAlpha: 1,
                  font: '',
                  textAlign: '',
                  textBaseline: '',
                  canvas: { width: 2100, height: 894 }
                },
                {
                  get(target, prop) {
                    if (prop in target) return target[prop as keyof typeof target]
                    if (prop === 'createLinearGradient' || prop === 'createRadialGradient') {
                      return () => ({ addColorStop() {} })
                    }
                    if (prop === 'measureText') return () => ({ width: 10 })
                    if (prop === 'getImageData') return () => ({ data: new Uint8ClampedArray(16) })
                    return () => undefined
                  },
                  set(target, prop, value) {
                    target[prop as keyof typeof target] = value
                    return true
                  }
                }
              ),
            width: 2100,
            height: 894
          }
        }
        if (id === 'foil') {
          return {
            width: 2100,
            height: 894,
            style: {},
            getContext: () => ({
              clearRect() {},
              fillRect() {},
              fillText() {},
              save() {},
              restore() {},
              beginPath() {},
              closePath() {},
              moveTo() {},
              lineTo() {},
              arc() {},
              arcTo() {},
              clip() {},
              stroke() {},
              fill() {},
              createLinearGradient: () => ({ addColorStop() {} }),
              createRadialGradient: () => ({ addColorStop() {} }),
              getImageData: () => ({ data: new Uint8ClampedArray(400) })
            }),
            getBoundingClientRect: () => ({ left: 0, top: 0, width: 10, height: 10 }),
            setPointerCapture() {}
          }
        }
        return { textContent: '', className: '', value: 'leprechaun', onclick: null, onchange: null, oninput: null, onmousemove: null, style: {} }
      }
    },
    TextEncoder,
    crypto: globalThis.crypto,
    unescape,
    encodeURIComponent,
    navigator: { onLine: false },
    addEventListener() {},
    Image: class {
      onload: (() => void) | null = null
      set src(_value: string) {}
    },
    Path2D: class {
      constructor() {}
    },
    console
  }
  ctx.window = ctx
  createContext(ctx)
  runInContext(OFFLINE_RUNTIME_SOURCE, ctx)
  const walletApi = (ctx.window as { LeprechaunWallet: { walletFromSpendKey: (hex: string) => { address: string; privateViewKey: string; mnemonic: string } } }).LeprechaunWallet
  const wallet = walletApi.walletFromSpendKey('af6082af29108abda69cc385dfed2102b892a871695367cb22a4b9b6df8b3206')
  assert.equal(wallet.address, '46HSxE7KoiDaxWFWR1wmJfcrunNj4TLiPJqiCJkQn345A4JJzgBNhUvbkrYWJX4EVJZS4kJGfGj7CTW8GEUHsbEZCEupMt6')
  assert.equal(wallet.privateViewKey, '157874dc4e2961c872f87aaf4346146d0f596e2f116a51fbac01b693a8e3020a')
  assert.match(wallet.mnemonic, /^spout midst duckling /)
})

test('crc32 matches the IEEE check value', () => {
  assert.equal(crc32Text('123456789'), 0xcbf43926)
})

test('the offline bill renderer uses the steel-engraved plates and drops serial numbers', () => {
  const app = readFileSync(new URL('../scripts/paper-wallet-offline/offline-app.js', import.meta.url), 'utf8')
  const layout = readFileSync(new URL('../src/lib/paper-wallet/bill-layout.ts', import.meta.url), 'utf8')
  const draw = readFileSync(new URL('../src/lib/paper-wallet/bill-draw.ts', import.meta.url), 'utf8')
  assert.match(app, /PUBLIC DEPOSIT ADDRESS/)
  assert.match(app, /IN CRYPTOGRAPHY WE TRUST/)
  assert.match(app, /cy: 113\.5/)
  assert.match(app, /PAPER_WALLET_ASSETS/)
  assert.match(app, /renderShadedNumeral/)
  assert.match(app, /255, 226, 120/)
  assert.match(app, /LEPRECHAUNSWAP\.IO/)
  assert.match(app, /SCRATCH TO REVEAL · TAMPER-EVIDENT FOIL/)
  assert.match(app, /destination-out/)
  assert.equal(app.includes('serial'), false)
  assert.equal(app.includes('THIS NOTE IS PRIVATE TENDER FOR ALL DEBTS, PUBLIC AND PRIVATE'), false)
  assert.equal(app.includes('COLD STORAGE VAULT · FOLD & SEAL TO PROTECT RECOVERY SEED'), false)
  assert.match(readFileSync(new URL('../src/lib/paper-wallet/scratch-foil.ts', import.meta.url), 'utf8'), /SCRATCH TO REVEAL/)
  assert.match(readFileSync(new URL('../src/components/paper-wallet/studio.tsx', import.meta.url), 'utf8'), /Re-Seal Foil/)
  assert.match(readFileSync(new URL('../src/lib/paper-wallet/offline-html.ts', import.meta.url), 'utf8'), /id="foil"/)
  assert.match(layout, /cy: 113\.5/)
  assert.match(layout, /top: 80/)
  assert.match(layout, /bottom: 147/)
  assert.match(draw, /BACK_HEADER_PLAQUE/)
  assert.match(draw, /renderShadedNumeral/)
  assert.match(draw, /measureText\(text\)/)
  assert.match(app, /measureText\(text\)/)
  assert.match(readFileSync(new URL('../src/lib/paper-wallet/denom-shade.ts', import.meta.url), 'utf8'), /24k|255, 226, 120/)
  assert.equal(draw.includes('payload.serial'), false)
  assert.equal(draw.includes('TREASURY_MOTTO'), false)
  assert.equal(draw.includes('BACK_FOLD_LINE'), false)
  assert.match(readFileSync(new URL('../src/lib/paper-wallet/offline-html.ts', import.meta.url), 'utf8'), /width="2100" height="894"/)
})

test('paper wallet plate and logo assets are present for every theme', () => {
  const files = [
    'us-mint-classic-front.webp',
    'us-mint-classic-back.webp',
    'leprechaun-reserve-front.webp',
    'leprechaun-reserve-back.webp',
    'monero-obsidian-front.webp',
    'monero-obsidian-back.webp',
    'tor-sovereign-front.webp',
    'tor-sovereign-back.webp',
    'monero-official.png',
    'tor-official.png',
    'leprechaun-swap.png',
    'cannabis-7blade.png',
    'fonts/Cinzel-ExtraBold.woff2',
    'fonts/PlayfairDisplay-ExtraBold.woff2',
    'fonts/PinyonScript-Regular.woff2',
    'fonts/LibreBaskerville-Bold.woff2',
    'fonts/CourierPrime-Bold.woff2'
  ]
  for (const file of files) {
    const bytes = readFileSync(new URL(`../public/paper-wallet/${file}`, import.meta.url))
    assert.ok(bytes.length > 1000, file)
  }
})

test('the offline QR bundle escapes backslashes before Unicode prefixes', () => {
  const bundle = readFileSync(new URL('../scripts/paper-wallet-offline/offline-qr-bundle.js', import.meta.url), 'utf8')
  assert.match(bundle, /kanji = kanji\.replace\(\/\\\\\/g, '\\\\\\\\'\)\.replace\(\/u\/g, '\\\\u'\)/)
  assert.equal(bundle.includes("kanji = kanji.replace(/u/g, '\\\\u')"), false)
})

test('the paper wallet page is linked from the site chrome and sitemap', () => {
  const read = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8')
  assert.match(read('src/app/sitemap.ts'), /\/paper-wallet/)
  assert.match(read('src/components/footer/footer.tsx'), /\/paper-wallet/)
  assert.match(read('src/components/global-menu/global-menu.tsx'), /\/paper-wallet/)
  assert.match(read('src/app/paper-wallet/page.tsx'), /PaperWalletStudio/)
})

test('paper wallet sources never persist secrets or call the network', () => {
  const files = [
    'src/lib/paper-wallet/crypto.ts',
    'src/lib/paper-wallet/entropy.ts',
    'src/components/paper-wallet/studio.tsx',
    'src/app/paper-wallet/page.tsx',
    'src/lib/paper-wallet/scratch-foil.ts',
    'src/lib/paper-wallet/bill-draw.ts',
    'src/lib/paper-wallet/denom-shade.ts',
    'src/lib/paper-wallet/bill-fonts.ts',
    'src/lib/paper-wallet/offline-html.ts',
    'scripts/paper-wallet-offline/offline-app.js'
  ]
  for (const file of files) {
    const text = readFileSync(new URL(`../${file}`, import.meta.url), 'utf8')
    assert.equal(text.includes('localStorage'), false, file)
    assert.equal(text.includes('sessionStorage'), false, file)
    assert.equal(text.includes('document.cookie'), false, file)
    assert.equal(/\bfetch\s*\(/.test(text), false, file)
    assert.equal(text.includes('console.log'), false, file)
  }
})
