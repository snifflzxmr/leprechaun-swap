'use client'

import { useEffect, useMemo, useRef, useState, type PointerEvent } from 'react'
import { generateWallet, inspectWallet, viewOnlyPayload, type MoneroWallet } from '@/lib/paper-wallet/crypto'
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
import { BILL_HEIGHT, BILL_WIDTH, drawBillSide, loadBillImages, type BillImages, type BillSide } from '@/lib/paper-wallet/bill-draw'
import { foilPoint, foilScratchedRatio, foilStatusLabel, paintScratchFoil, scratchFoilStroke } from '@/lib/paper-wallet/scratch-foil'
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
type Tab = 'mint' | 'customize' | 'keys' | 'verify'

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
  const [tab, setTab] = useState<Tab>('mint')
  const [wallet, setWallet] = useState<MoneroWallet | null>(null)
  const [addressOnly, setAddressOnly] = useState<string | null>(null)
  const [masked, setMasked] = useState(true)
  const [design, setDesign] = useState<BillDesign>(defaultDesign)
  const [flipped, setFlipped] = useState(false)
  const [pool, setPool] = useState<EntropyPool>(emptyEntropyPool)
  const [restoreDate, setRestoreDate] = useState(todayStamp())
  const [restoreHeight, setRestoreHeight] = useState('')
  const [existing, setExisting] = useState('')
  const [inspectOut, setInspectOut] = useState('')
  const [status, setStatus] = useState('Mint a wallet to engrave a bill.')
  const [images, setImages] = useState<BillImages>({})
  const [foilRatio, setFoilRatio] = useState(0)
  const [foilEpoch, setFoilEpoch] = useState(0)
  const frontRef = useRef<HTMLCanvasElement>(null)
  const backRef = useRef<HTMLCanvasElement>(null)
  const foilRef = useRef<HTMLCanvasElement>(null)
  const foilScratching = useRef(false)
  const foilLast = useRef<{ x: number; y: number } | null>(null)
  const scribbleRef = useRef<HTMLCanvasElement>(null)

  const address = wallet?.address ?? addressOnly ?? ''
  const serial = design.serial.trim() || (address ? derivedSerial(address, restoreDate) : 'XM UNISSUED A')
  const payload = useMemo(
    () => ({ wallet, address, restoreDate, restoreHeight, masked, serial }),
    [wallet, address, restoreDate, restoreHeight, masked, serial]
  )
  const vaultPayload = useMemo(() => ({ ...payload, masked: false }), [payload])
  const exportPayload = vaultPayload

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
      drawBillSide(ctx, which, design, which === 'back' ? vaultPayload : payload, images)
    }
    paint(frontRef.current, 'front')
    paint(backRef.current, 'back')
  }, [design, payload, vaultPayload, images, flipped])

  useEffect(() => {
    const foil = foilRef.current
    if (!foil) return
    paintScratchFoil(foil)
    setFoilRatio(0)
  }, [foilEpoch, wallet])

  function mixPointer(event: PointerEvent<HTMLCanvasElement>) {
    const canvas = scribbleRef.current
    if (!canvas) return
    const rect = canvas.getBoundingClientRect()
    const x = event.clientX - rect.left
    const y = event.clientY - rect.top
    const ctx = canvas.getContext('2d')
    if (ctx) {
      ctx.fillStyle = '#1f4d32'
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
    setFlipped(false)
    setFoilEpoch(value => value + 1)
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
    setFoilEpoch(value => value + 1)
    setInspectOut(result.wallet ? `Verified ${result.wallet.address}` : `Address only ${result.addressOnly}`)
    setStatus('Loaded locally. Private fields stay on this device.')
  }

  function resealFoil() {
    setFoilEpoch(value => value + 1)
  }

  function revealFoil() {
    const foil = foilRef.current
    if (!foil) return
    foil.getContext('2d')?.clearRect(0, 0, foil.width, foil.height)
    setFoilRatio(1)
  }

  function scratchAt(event: PointerEvent<HTMLCanvasElement>) {
    const foil = foilRef.current
    if (!foil || !foilScratching.current) return
    const point = foilPoint(foil, event.clientX, event.clientY)
    scratchFoilStroke(foil, foilLast.current, point)
    foilLast.current = point
    setFoilRatio(foilScratchedRatio(foil))
  }

  function printBill() {
    window.print()
  }

  async function downloadOffline() {
    downloadTextFile(buildOfflineHtml(), 'leprechaun-monero-paper-wallet-offline.html', 'text/html')
    setStatus('Offline HTML downloaded. Open it from file:// on an air-gapped computer.')
  }

  const bits = entropyBits(pool)
  const mixHex = mixIndicator(new Uint8Array(32), extraEntropyBytes(pool))

  return (
    <div className="paper-studio space-y-8">
      <div className="print-hide flex flex-wrap items-center gap-3">
        <span className={`rounded-full px-3 py-1 text-xs font-semibold ${online ? 'bg-red-950 text-red-100' : 'bg-emerald-950 text-emerald-100'}`}>
          {online ? 'Online' : 'Offline'}
        </span>
        <p className="text-sm text-[var(--ink-muted)]">For a funded cold bill, disconnect from the internet or use the offline HTML download first.</p>
      </div>

      <section className="bill-hero rounded-[2rem] border border-[var(--gold-edge)] bg-[radial-gradient(circle_at_top,rgba(243,234,210,0.12),transparent_42%),linear-gradient(180deg,#10160f,#070b08)] px-4 py-8 sm:px-8">
        <div className={`bill-flip mx-auto max-w-6xl ${flipped ? 'is-flipped' : ''}`}>
          <div className="bill-flip-inner">
            <canvas ref={frontRef} className="bill-canvas bill-face bill-front w-full" />
            <div className="bill-face bill-back">
              <canvas ref={backRef} className="bill-canvas h-full w-full" />
              <canvas
                ref={foilRef}
                className={`scratch-foil absolute inset-0 h-full w-full ${flipped ? '' : 'pointer-events-none'}`}
                style={{ touchAction: 'none' }}
                onPointerDown={event => {
                  if (!flipped) return
                  event.currentTarget.setPointerCapture(event.pointerId)
                  foilScratching.current = true
                  foilLast.current = null
                  scratchAt(event)
                }}
                onPointerMove={scratchAt}
                onPointerUp={() => {
                  foilScratching.current = false
                  foilLast.current = null
                }}
                onPointerCancel={() => {
                  foilScratching.current = false
                  foilLast.current = null
                }}
              />
            </div>
          </div>
        </div>

        <div className="print-hide mt-6 flex flex-wrap justify-center gap-2">
          {BILL_THEMES.map(theme => (
            <button
              key={theme}
              type="button"
              onClick={() => setDesign(current => applyTheme(current, theme))}
              className={`rounded-full px-4 py-2 text-sm ${design.theme === theme ? 'bg-[var(--lp-gold)] font-semibold text-black' : 'border border-[var(--gold-edge)] text-[var(--ink-muted)]'}`}
            >
              {THEME_PRESETS[theme].name}
            </button>
          ))}
        </div>

        <div className="print-hide mt-5 flex flex-wrap justify-center gap-2">
          <button type="button" onClick={createWallet} className="rounded-xl bg-[var(--lp-gold)] px-4 py-2 font-semibold text-black">
            Generate New Note
          </button>
          <button type="button" className="rounded-xl border border-[var(--gold-edge)] px-4 py-2" onClick={() => setFlipped(value => !value)}>
            Flip Front / Back
          </button>
          <span className="rounded-full border border-[var(--gold-edge)] px-3 py-2 text-sm">{foilStatusLabel(foilRatio)}</span>
          <button type="button" className="rounded-xl border border-[var(--gold-edge)] px-4 py-2" onClick={revealFoil}>
            Reveal All
          </button>
          <button type="button" className="rounded-xl border border-[var(--gold-edge)] px-4 py-2" onClick={resealFoil}>
            Re-Seal Foil
          </button>
          <button type="button" className="rounded-xl border border-[var(--gold-edge)] px-4 py-2" onClick={printBill}>
            Print 300 DPI
          </button>
          <button type="button" className="rounded-xl border border-[var(--gold-edge)] px-4 py-2" onClick={() => void downloadBillPng(flipped ? 'back' : 'front', design, exportPayload, images)}>
            Download PNG
          </button>
          <button type="button" className="rounded-xl border border-[var(--gold-edge)] px-4 py-2" onClick={() => void downloadOffline()}>
            Download Offline HTML
          </button>
          <button type="button" className="rounded-xl border border-[var(--gold-edge)] px-4 py-2" onClick={() => setMasked(value => !value)}>
            {masked ? 'Reveal secrets' : 'Mask secrets'}
          </button>
        </div>
        <p className="print-hide mt-4 text-center text-sm text-[var(--ink-muted)]">{status}</p>
      </section>

      <section className="print-hide rounded-[1.75rem] border border-[var(--gold-edge)] bg-[color-mix(in_oklab,var(--body)_80%,#000)] p-4 sm:p-6">
        <div className="flex flex-wrap gap-2">
          {(
            [
              ['mint', 'Mint & Entropy'],
              ['customize', 'Customize Note'],
              ['keys', 'Keys & Export'],
              ['verify', 'Verify Note']
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => {
                setTab(id)
                if (id === 'verify') setMode('inspect')
                if (id === 'mint') setMode('generate')
              }}
              className={`rounded-full px-4 py-2 text-sm ${tab === id ? 'bg-[var(--lp-gold)] font-semibold text-black' : 'border border-[var(--gold-edge)]'}`}
            >
              {label}
            </button>
          ))}
        </div>

        {tab === 'mint' && (
          <div className="mt-5 grid gap-5 lg:grid-cols-2">
            <div className="space-y-3">
              <div className="flex flex-wrap gap-2">
                {(['generate', 'existing'] as Mode[]).map(item => (
                  <button
                    key={item}
                    type="button"
                    onClick={() => setMode(item)}
                    className={`rounded-full px-3 py-1 text-sm ${mode === item ? 'bg-[var(--lp-gold)] text-black' : 'border border-[var(--gold-edge)]'}`}
                  >
                    {item === 'generate' ? 'Generate' : 'Existing keys'}
                  </button>
                ))}
              </div>
              {mode === 'generate' ? (
                <>
                  <p className="text-sm text-[var(--ink-muted)]">
                    System entropy from crypto.getRandomValues is always mixed. Optional pointer, dice, coins, or typed noise is Keccak-mixed on top.
                  </p>
                  <canvas
                    ref={scribbleRef}
                    width={640}
                    height={140}
                    onPointerMove={mixPointer}
                    onPointerDown={mixPointer}
                    className="h-[140px] w-full cursor-crosshair rounded-2xl border border-dashed border-[var(--gold-edge)] bg-black/40"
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
                </>
              ) : (
                <>
                  <textarea
                    value={existing}
                    onChange={event => setExisting(event.target.value)}
                    placeholder="Paste a 25-word seed, 64-hex spend key, or 4… address"
                    className="min-h-28 w-full rounded-xl border border-[var(--gold-edge)] bg-transparent p-2 text-sm"
                  />
                  <button type="button" onClick={loadExisting} className="w-full rounded-xl bg-[var(--lp-gold)] px-4 py-2 font-semibold text-black">
                    Design bill from these keys
                  </button>
                  {inspectOut && <p className="break-all text-xs">{inspectOut}</p>}
                </>
              )}
            </div>
            <div className="space-y-3 text-sm text-[var(--ink-muted)]">
              <p>The front is the public deposit side. The back holds the 25-word seed and private keys. Anyone who sees the vault side can spend the coins.</p>
              <p>US Mint Classic is the default Treasury treatment: cotton-ivory rag paper, forest-black intaglio, emerald seals, and official Monero and Tor marks.</p>
            </div>
          </div>
        )}

        {tab === 'customize' && (
          <div className="mt-5 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            <label className="text-xs">
              Paper
              <input type="color" value={design.primary} onChange={event => setDesign(current => ({ ...current, primary: event.target.value }))} className="mt-1 h-9 w-full" />
            </label>
            <label className="text-xs">
              Accent
              <input type="color" value={design.accent} onChange={event => setDesign(current => ({ ...current, accent: event.target.value }))} className="mt-1 h-9 w-full" />
            </label>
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
            <label className="block text-xs">
              Title
              <input value={design.title} onChange={event => setDesign(current => ({ ...current, title: event.target.value }))} className="mt-1 w-full rounded-lg border border-[var(--gold-edge)] bg-transparent p-2 text-sm" placeholder="Title" />
            </label>
            <label className="block text-xs">
              Motto
              <input value={design.motto} onChange={event => setDesign(current => ({ ...current, motto: event.target.value }))} className="mt-1 w-full rounded-lg border border-[var(--gold-edge)] bg-transparent p-2 text-sm" placeholder="Motto" />
            </label>
            <label className="block text-xs">
              Serial
              <input value={design.serial} onChange={event => setDesign(current => ({ ...current, serial: event.target.value }))} className="mt-1 w-full rounded-lg border border-[var(--gold-edge)] bg-transparent p-2 text-sm" placeholder="Serial, or leave blank to derive one" />
            </label>
            <label className="block text-xs">
              Restore date
              <input value={restoreDate} onChange={event => setRestoreDate(event.target.value)} className="mt-1 w-full rounded-lg border border-[var(--gold-edge)] bg-transparent p-2 text-sm" />
            </label>
            <label className="block text-xs">
              Restore height
              <input value={restoreHeight} onChange={event => setRestoreHeight(event.target.value)} className="mt-1 w-full rounded-lg border border-[var(--gold-edge)] bg-transparent p-2 text-sm" placeholder="Restore height, optional" />
            </label>
            <div className="grid grid-cols-2 gap-2 text-xs md:col-span-2 xl:col-span-3">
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
          </div>
        )}

        {tab === 'keys' && (
          <div className="mt-5 space-y-4">
            {wallet ? (
              <div className="space-y-2 rounded-2xl border border-[var(--gold-edge)] p-4 text-sm">
                <p className="break-all font-mono text-xs">Address {wallet.address}</p>
                <p className="break-all font-mono text-xs">Spend {masked ? '••••' : wallet.privateSpendKey}</p>
                <p className="break-all font-mono text-xs">View {masked ? '••••' : wallet.privateViewKey}</p>
                <p className="text-xs">{masked ? 'Seed hidden' : wallet.mnemonic}</p>
                <div className="flex flex-wrap gap-2">
                  <button type="button" className="rounded-lg border border-[var(--gold-edge)] px-3 py-1" onClick={() => void copyText(wallet.address)}>
                    Copy address
                  </button>
                  <button type="button" className="rounded-lg border border-[var(--gold-edge)] px-3 py-1" onClick={() => void copyText(viewOnlyPayload(wallet, restoreDate))}>
                    Copy view-only wallet
                  </button>
                  <button type="button" className="rounded-lg border border-[var(--gold-edge)] px-3 py-1" onClick={() => void downloadBillPng('front', design, exportPayload, images)}>
                    PNG front
                  </button>
                  <button type="button" className="rounded-lg border border-[var(--gold-edge)] px-3 py-1" onClick={() => void downloadBillPng('back', design, exportPayload, images)}>
                    PNG back
                  </button>
                  <button type="button" className="rounded-lg border border-[var(--gold-edge)] px-3 py-1" onClick={() => void downloadBillPng('sheet', design, exportPayload, images)}>
                    PNG print sheet
                  </button>
                </div>
              </div>
            ) : (
              <p className="text-sm text-[var(--ink-muted)]">Generate or load a wallet to export keys and print sheets.</p>
            )}
          </div>
        )}

        {tab === 'verify' && (
          <div className="mt-5 max-w-2xl space-y-3">
            <textarea
              value={existing}
              onChange={event => setExisting(event.target.value)}
              placeholder="Paste a 25-word seed, 64-hex spend key, or 4… address"
              className="min-h-28 w-full rounded-xl border border-[var(--gold-edge)] bg-transparent p-2 text-sm"
            />
            <button type="button" onClick={loadExisting} className="rounded-xl bg-[var(--lp-gold)] px-4 py-2 font-semibold text-black">
              Verify locally
            </button>
            {inspectOut && <p className="break-all text-xs">{inspectOut}</p>}
          </div>
        )}
      </section>
    </div>
  )
}
