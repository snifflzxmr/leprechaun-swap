'use client'

import { useEffect, useMemo, useRef, useState, type PointerEvent } from 'react'
import {
  generateWallet,
  inspectWallet,
  viewOnlyPayload,
  type MoneroWallet
} from '@/lib/paper-wallet/crypto'
import {
  appendPointer,
  derivedSerial,
  emptyEntropyPool,
  entropyBits,
  extraEntropyBytes,
  mixIndicator,
  pointerSample,
  todayStamp,
  type EntropyPool
} from '@/lib/paper-wallet/entropy'
import { BILL_HEIGHT, BILL_WIDTH, drawBillSide, loadBillImages, type BillSide } from '@/lib/paper-wallet/bill-draw'
import { downloadBillPng, downloadTextFile } from '@/lib/paper-wallet/export'
import { buildOfflineHtml } from '@/lib/paper-wallet/offline-html'
import {
  BILL_THEMES,
  DENOMINATIONS,
  GUILLOCHE_STYLES,
  THEME_PRESETS,
  WATERMARKS,
  applyTheme,
  defaultDesign,
  type BillDesign,
  type BillFields
} from '@/lib/paper-wallet/themes'

type Mode = 'generate' | 'existing' | 'inspect'
type Preview = 'flip' | 'split'

const FIELD_LABELS: { key: keyof BillFields; label: string }[] = [
  { key: 'address', label: 'Public address' },
  { key: 'addressQr', label: 'Address QR' },
  { key: 'mnemonic', label: '25-word seed' },
  { key: 'spendKey', label: 'Spend key' },
  { key: 'spendQr', label: 'Spend QR' },
  { key: 'viewKey', label: 'View key' },
  { key: 'viewQr', label: 'View QR' },
  { key: 'restore', label: 'Restore date' },
  { key: 'foldMarks', label: 'Fold marks' }
]

async function copyText(value: string) {
  try {
    await navigator.clipboard.writeText(value)
    return true
  } catch {
    return false
  }
}

export function PaperWalletStudio() {
  const [online, setOnline] = useState(true)
  const [mode, setMode] = useState<Mode>('generate')
  const [wallet, setWallet] = useState<MoneroWallet | null>(null)
  const [addressOnly, setAddressOnly] = useState<string | null>(null)
  const [masked, setMasked] = useState(true)
  const [design, setDesign] = useState<BillDesign>(defaultDesign)
  const [side, setSide] = useState<BillSide>('front')
  const [preview, setPreview] = useState<Preview>('flip')
  const [flipped, setFlipped] = useState(false)
  const [pool, setPool] = useState<EntropyPool>(emptyEntropyPool)
  const [restoreDate, setRestoreDate] = useState(todayStamp())
  const [restoreHeight, setRestoreHeight] = useState('')
  const [existing, setExisting] = useState('')
  const [inspectOut, setInspectOut] = useState('')
  const [status, setStatus] = useState('Generate a wallet to design a bill.')
  const [images, setImages] = useState<{ logo?: CanvasImageSource | null; cannabis?: CanvasImageSource | null; monero?: CanvasImageSource | null }>({})
  const frontRef = useRef<HTMLCanvasElement>(null)
  const backRef = useRef<HTMLCanvasElement>(null)
  const scribbleRef = useRef<HTMLCanvasElement>(null)

  const address = wallet?.address ?? addressOnly ?? ''
  const serial = design.serial.trim() || (address ? derivedSerial(address, restoreDate) : 'LP-UNISSUED')
  const payload = useMemo(
    () => ({ wallet, address, restoreDate, restoreHeight, masked, serial }),
    [wallet, address, restoreDate, restoreHeight, masked, serial]
  )

  useEffect(() => {
    const sync = () => setOnline(navigator.onLine)
    sync()
    window.addEventListener('online', sync)
    window.addEventListener('offline', sync)
    void loadBillImages().then(setImages)
    return () => {
      window.removeEventListener('online', sync)
      window.removeEventListener('offline', sync)
    }
  }, [])

  useEffect(() => {
    const paint = (canvas: HTMLCanvasElement | null, which: BillSide) => {
      if (!canvas) return
      canvas.width = BILL_WIDTH
      canvas.height = BILL_HEIGHT
      const ctx = canvas.getContext('2d')
      if (!ctx) return
      drawBillSide(ctx, which, design, payload, images)
    }
    paint(frontRef.current, 'front')
    paint(backRef.current, 'back')
  }, [design, payload, images, preview, flipped])

  function mixPointer(event: PointerEvent<HTMLCanvasElement>) {
    const canvas = scribbleRef.current
    if (!canvas) return
    const rect = canvas.getBoundingClientRect()
    const x = event.clientX - rect.left
    const y = event.clientY - rect.top
    const ctx = canvas.getContext('2d')
    if (ctx) {
      ctx.fillStyle = '#d4af37'
      ctx.beginPath()
      ctx.arc(x, y, 2.2, 0, Math.PI * 2)
      ctx.fill()
    }
    setPool(current => ({ ...current, pointer: appendPointer(current.pointer, pointerSample(x, y, Date.now())) }))
  }

  function createWallet() {
    const extra = extraEntropyBytes(pool)
    const next = generateWallet(extra)
    setWallet(next)
    setAddressOnly(null)
    setMasked(true)
    setStatus('Wallet generated in this browser. Nothing was sent or stored.')
  }

  function loadExisting() {
    const result = inspectWallet({
      mnemonic: existing.trim().split(/\s+/).length >= 24 ? existing : undefined,
      spendKey: existing.trim().length === 64 ? existing : undefined,
      address: existing.trim().startsWith('4') ? existing : undefined
    })
    if (result.error) {
      setInspectOut(result.error)
      return
    }
    setWallet(result.wallet)
    setAddressOnly(result.addressOnly)
    setInspectOut(result.wallet ? `Verified ${result.wallet.address}` : `Address only ${result.addressOnly}`)
    setStatus('Loaded locally. Private fields stay on this device.')
  }

  async function downloadOffline() {
    downloadTextFile(buildOfflineHtml(), 'leprechaun-monero-paper-wallet-offline.html', 'text/html')
    setStatus('Offline HTML downloaded. Open it from file:// on an air-gapped computer.')
  }

  const bits = entropyBits(pool)
  const mixHex = mixIndicator(new Uint8Array(32), extraEntropyBytes(pool))

  return (
    <div className="paper-studio space-y-6">
      <div className="print-hide flex flex-wrap items-center gap-3">
        <span className={`rounded-full px-3 py-1 text-xs font-semibold ${online ? 'bg-red-950 text-red-100' : 'bg-emerald-950 text-emerald-100'}`}>
          {online ? 'Online' : 'Offline'}
        </span>
        <p className="text-sm text-[var(--ink-muted)]">
          For a funded cold bill, disconnect from the internet or use the offline HTML download first.
        </p>
      </div>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,22rem)_minmax(0,1fr)]">
        <section className="space-y-4 rounded-3xl border border-[var(--gold-edge)] bg-[color-mix(in_oklab,var(--body)_80%,#000)] p-4">
          <div className="flex flex-wrap gap-2">
            {(['generate', 'existing', 'inspect'] as Mode[]).map(item => (
              <button
                key={item}
                type="button"
                onClick={() => setMode(item)}
                className={`rounded-full px-3 py-1 text-sm ${mode === item ? 'bg-[var(--lp-gold)] text-black' : 'border border-[var(--gold-edge)]'}`}
              >
                {item === 'generate' ? 'Generate' : item === 'existing' ? 'Existing keys' : 'Verify'}
              </button>
            ))}
          </div>

          {mode === 'generate' && (
            <div className="space-y-3">
              <p className="text-sm text-[var(--ink-muted)]">
                System entropy from crypto.getRandomValues is always mixed. Optional pointer, dice, coins, or typed noise is Keccak-mixed on top.
              </p>
              <canvas
                ref={scribbleRef}
                width={320}
                height={120}
                onPointerMove={mixPointer}
                onPointerDown={mixPointer}
                className="h-[120px] w-full cursor-crosshair rounded-2xl border border-dashed border-[var(--gold-edge)] bg-black/40"
              />
              <div className="flex flex-wrap gap-2">
                {[1, 2, 3, 4, 5, 6].map(face => (
                  <button
                    key={face}
                    type="button"
                    className="rounded-lg border border-[var(--gold-edge)] px-2 py-1 text-sm"
                    onClick={() => setPool(current => ({ ...current, dice: [...current.dice, face] }))}
                  >
                    d6 {face}
                  </button>
                ))}
                <button type="button" className="rounded-lg border border-[var(--gold-edge)] px-2 py-1 text-sm" onClick={() => setPool(current => ({ ...current, coins: [...current.coins, 0] }))}>
                  Coin tails
                </button>
                <button type="button" className="rounded-lg border border-[var(--gold-edge)] px-2 py-1 text-sm" onClick={() => setPool(current => ({ ...current, coins: [...current.coins, 1] }))}>
                  Coin heads
                </button>
              </div>
              <textarea
                value={pool.typed}
                onChange={event => setPool(current => ({ ...current, typed: event.target.value }))}
                placeholder="Optional typed randomness"
                className="min-h-16 w-full rounded-xl border border-[var(--gold-edge)] bg-transparent p-2 text-sm"
              />
              <div className="h-2 overflow-hidden rounded-full bg-black/40">
                <div className="h-full bg-[var(--lp-gold)]" style={{ width: `${Math.min(100, (bits / 384) * 100)}%` }} />
              </div>
              <p className="text-xs text-[var(--ink-muted)]">
                Entropy meter {bits} bits · Keccak mix {mixHex} · dice {pool.dice.length} · coins {pool.coins.length}
              </p>
              <button type="button" onClick={createWallet} className="w-full rounded-xl bg-[var(--lp-gold)] px-4 py-2 font-semibold text-black">
                Generate new wallet
              </button>
            </div>
          )}

          {(mode === 'existing' || mode === 'inspect') && (
            <div className="space-y-3">
              <textarea
                value={existing}
                onChange={event => setExisting(event.target.value)}
                placeholder="Paste a 25-word seed, 64-hex spend key, or 4… address"
                className="min-h-28 w-full rounded-xl border border-[var(--gold-edge)] bg-transparent p-2 text-sm"
              />
              <button type="button" onClick={loadExisting} className="w-full rounded-xl bg-[var(--lp-gold)] px-4 py-2 font-semibold text-black">
                {mode === 'inspect' ? 'Verify locally' : 'Design bill from these keys'}
              </button>
              {inspectOut && <p className="break-all text-xs">{inspectOut}</p>}
            </div>
          )}

          <div className="space-y-2">
            <label className="block text-xs uppercase tracking-wide text-[var(--ink-muted)]">Theme</label>
            <div className="grid grid-cols-2 gap-2">
              {BILL_THEMES.map(theme => (
                <button
                  key={theme}
                  type="button"
                  onClick={() => setDesign(current => applyTheme(current, theme))}
                  className={`rounded-xl border px-2 py-2 text-left text-sm ${design.theme === theme ? 'border-[var(--lp-gold)]' : 'border-[var(--gold-edge)]'}`}
                >
                  {THEME_PRESETS[theme].name}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <label className="text-xs">
              Paper
              <input type="color" value={design.primary} onChange={event => setDesign(current => ({ ...current, primary: event.target.value }))} className="mt-1 h-9 w-full" />
            </label>
            <label className="text-xs">
              Accent
              <input type="color" value={design.accent} onChange={event => setDesign(current => ({ ...current, accent: event.target.value }))} className="mt-1 h-9 w-full" />
            </label>
          </div>

          <label className="block text-xs">
            Guilloché
            <select
              value={design.guilloche}
              onChange={event => setDesign(current => ({ ...current, guilloche: event.target.value as BillDesign['guilloche'] }))}
              className="mt-1 w-full rounded-lg border border-[var(--gold-edge)] bg-transparent p-2"
            >
              {GUILLOCHE_STYLES.map(style => (
                <option key={style} value={style}>
                  {style}
                </option>
              ))}
            </select>
          </label>
          <label className="block text-xs">
            Density {design.density}
            <input
              type="range"
              min={3}
              max={12}
              value={design.density}
              onChange={event => setDesign(current => ({ ...current, density: Number(event.target.value) }))}
              className="mt-1 w-full"
            />
          </label>
          <label className="block text-xs">
            Watermark
            <select
              value={design.watermark}
              onChange={event => setDesign(current => ({ ...current, watermark: event.target.value as BillDesign['watermark'] }))}
              className="mt-1 w-full rounded-lg border border-[var(--gold-edge)] bg-transparent p-2"
            >
              {WATERMARKS.map(mark => (
                <option key={mark} value={mark}>
                  {mark}
                </option>
              ))}
            </select>
          </label>
          <label className="block text-xs">
            Denomination
            <select
              value={DENOMINATIONS.includes(design.denomination as (typeof DENOMINATIONS)[number]) ? design.denomination : 'custom'}
              onChange={event => setDesign(current => ({ ...current, denomination: event.target.value === 'custom' ? current.denomination : event.target.value }))}
              className="mt-1 w-full rounded-lg border border-[var(--gold-edge)] bg-transparent p-2"
            >
              {DENOMINATIONS.map(value => (
                <option key={value || 'blank'} value={value}>
                  {value || 'Blank'}
                </option>
              ))}
              <option value="custom">Custom</option>
            </select>
            <input
              value={design.denomination}
              onChange={event => setDesign(current => ({ ...current, denomination: event.target.value }))}
              className="mt-2 w-full rounded-lg border border-[var(--gold-edge)] bg-transparent p-2"
            />
          </label>
          <input value={design.title} onChange={event => setDesign(current => ({ ...current, title: event.target.value }))} className="w-full rounded-lg border border-[var(--gold-edge)] bg-transparent p-2 text-sm" placeholder="Title" />
          <input value={design.motto} onChange={event => setDesign(current => ({ ...current, motto: event.target.value }))} className="w-full rounded-lg border border-[var(--gold-edge)] bg-transparent p-2 text-sm" placeholder="Motto" />
          <input value={design.serial} onChange={event => setDesign(current => ({ ...current, serial: event.target.value }))} className="w-full rounded-lg border border-[var(--gold-edge)] bg-transparent p-2 text-sm" placeholder="Serial, or leave blank to derive one" />
          <input value={restoreDate} onChange={event => setRestoreDate(event.target.value)} className="w-full rounded-lg border border-[var(--gold-edge)] bg-transparent p-2 text-sm" />
          <input value={restoreHeight} onChange={event => setRestoreHeight(event.target.value)} className="w-full rounded-lg border border-[var(--gold-edge)] bg-transparent p-2 text-sm" placeholder="Restore height, optional" />

          <div className="grid grid-cols-2 gap-2 text-xs">
            {FIELD_LABELS.map(field => (
              <label key={field.key} className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={design.fields[field.key]}
                  onChange={event => setDesign(current => ({ ...current, fields: { ...current.fields, [field.key]: event.target.checked } }))}
                />
                {field.label}
              </label>
            ))}
          </div>
        </section>

        <section className="space-y-4">
          <div className="print-hide flex flex-wrap gap-2">
            <button type="button" className="rounded-full border border-[var(--gold-edge)] px-3 py-1 text-sm" onClick={() => setMasked(value => !value)}>
              {masked ? 'Reveal secrets' : 'Mask secrets'}
            </button>
            <button type="button" className="rounded-full border border-[var(--gold-edge)] px-3 py-1 text-sm" onClick={() => setPreview(value => (value === 'flip' ? 'split' : 'flip'))}>
              {preview === 'flip' ? 'Side by side' : 'Flip preview'}
            </button>
            {preview === 'flip' && (
              <button type="button" className="rounded-full border border-[var(--gold-edge)] px-3 py-1 text-sm" onClick={() => setFlipped(value => !value)}>
                Flip bill
              </button>
            )}
            <button
              type="button"
              className="rounded-full border border-[var(--gold-edge)] px-3 py-1 text-sm"
              onClick={() => {
                setSide(value => (value === 'front' ? 'back' : 'front'))
                setFlipped(value => !value)
              }}
            >
              Print side: {side}
            </button>
          </div>

          <div className={`bill-stage ${preview === 'split' ? 'grid gap-4' : ''}`}>
            <canvas
              ref={frontRef}
              className={`bill-canvas w-full rounded-2xl border border-[var(--gold-edge)] shadow-[0_30px_80px_-40px_rgba(212,175,55,0.8)] ${preview === 'flip' && flipped ? 'hidden print:block' : ''}`}
            />
            <canvas
              ref={backRef}
              className={`bill-canvas w-full rounded-2xl border border-[var(--gold-edge)] ${masked ? 'blur-[1.5px] print:blur-none' : ''} ${preview === 'flip' && !flipped ? 'hidden print:block' : ''}`}
            />
          </div>

          {wallet && (
            <div className="space-y-2 rounded-2xl border border-[var(--gold-edge)] p-4 text-sm">
              <p className="break-all font-mono text-xs">Address {wallet.address}</p>
              <p className="break-all font-mono text-xs">Spend {masked ? '••••' : wallet.privateSpendKey}</p>
              <p className="break-all font-mono text-xs">View {masked ? '••••' : wallet.privateViewKey}</p>
              <p className="text-xs">{masked ? 'Seed hidden' : wallet.mnemonic}</p>
              <div className="flex flex-wrap gap-2">
                <button type="button" className="rounded-lg border border-[var(--gold-edge)] px-3 py-1" onClick={() => void copyText(wallet.address)}>
                  Copy address
                </button>
                <button
                  type="button"
                  className="rounded-lg border border-[var(--gold-edge)] px-3 py-1"
                  onClick={() => void copyText(viewOnlyPayload(wallet, restoreDate))}
                >
                  Copy view-only wallet
                </button>
              </div>
            </div>
          )}

          <div className="print-hide flex flex-wrap gap-2">
            <button type="button" className="rounded-xl bg-[var(--lp-gold)] px-4 py-2 font-semibold text-black" onClick={() => window.print()}>
              Print bill
            </button>
            <button type="button" className="rounded-xl border border-[var(--gold-edge)] px-4 py-2" onClick={() => void downloadBillPng('front', design, payload, images)}>
              PNG front
            </button>
            <button type="button" className="rounded-xl border border-[var(--gold-edge)] px-4 py-2" onClick={() => void downloadBillPng('back', design, { ...payload, masked: false }, images)}>
              PNG back
            </button>
            <button type="button" className="rounded-xl border border-[var(--gold-edge)] px-4 py-2" onClick={() => void downloadBillPng('sheet', design, { ...payload, masked: false }, images)}>
              PNG print sheet
            </button>
            <button type="button" className="rounded-xl border border-[var(--gold-edge)] px-4 py-2" onClick={() => void downloadOffline()}>
              Download offline HTML
            </button>
          </div>
          <p className="text-sm text-[var(--ink-muted)]">{status}</p>
        </section>
      </div>
    </div>
  )
}
