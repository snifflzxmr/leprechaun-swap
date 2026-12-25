#!/usr/bin/env node
import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const assetDir = join(root, 'public/paper-wallet')

function dataUrl(file, mime) {
  return `data:${mime};base64,${readFileSync(join(assetDir, file)).toString('base64')}`
}

const plates = {
  'classic-front': dataUrl('us-mint-classic-front.webp', 'image/webp'),
  'classic-back': dataUrl('us-mint-classic-back.webp', 'image/webp'),
  'leprechaun-front': dataUrl('leprechaun-reserve-front.webp', 'image/webp'),
  'leprechaun-back': dataUrl('leprechaun-reserve-back.webp', 'image/webp'),
  'obsidian-front': dataUrl('monero-obsidian-front.webp', 'image/webp'),
  'obsidian-back': dataUrl('monero-obsidian-back.webp', 'image/webp'),
  'tor-front': dataUrl('tor-sovereign-front.webp', 'image/webp'),
  'tor-back': dataUrl('tor-sovereign-back.webp', 'image/webp')
}

const fonts = {
  cinzel800: dataUrl('fonts/Cinzel-ExtraBold.woff2', 'font/woff2'),
  cinzel700: dataUrl('fonts/Cinzel-Bold.woff2', 'font/woff2'),
  playfair800: dataUrl('fonts/PlayfairDisplay-ExtraBold.woff2', 'font/woff2'),
  baskerville700: dataUrl('fonts/LibreBaskerville-Bold.woff2', 'font/woff2'),
  pinyon: dataUrl('fonts/PinyonScript-Regular.woff2', 'font/woff2'),
  courierBold: dataUrl('fonts/CourierPrime-Bold.woff2', 'font/woff2')
}

const assets = {
  plates,
  mascot: dataUrl('leprechaun-swap.png', 'image/png'),
  monero: dataUrl('monero-official.png', 'image/png'),
  tor: dataUrl('tor-official.png', 'image/png'),
  cannabis: dataUrl('cannabis-7blade.png', 'image/png'),
  fonts
}

const runtime = readFileSync(join(root, 'src/lib/paper-wallet/offline-runtime-source.ts'), 'utf8')
  .replace(/^[\s\S]*?export const OFFLINE_RUNTIME_SOURCE = /, '')
  .replace(/;\s*$/, '')
const runtimeSource = JSON.parse(runtime)

const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8"/>
<meta name="viewport" content="width=device-width, initial-scale=1"/>
<title>Leprechaun Monero Paper Wallet — Offline</title>
<style>
  :root { color-scheme: dark; }
  body { margin: 0; font-family: Georgia, serif; background: #06140e; color: #f4e6b3; }
  header, main { max-width: 1100px; margin: 0 auto; padding: 20px; }
  h1 { margin: 0 0 8px; }
  .badge { display: inline-block; padding: 4px 10px; border-radius: 999px; font: 600 12px sans-serif; }
  .online { background: #5a1d1d; color: #ffd0d0; }
  .offline { background: #143d28; color: #b8f0cc; }
  .warn { background: #2a2110; border: 1px solid #d4af37; padding: 12px; border-radius: 12px; }
  .row { display: flex; flex-wrap: wrap; gap: 8px; margin: 12px 0; }
  button, select, input, textarea { font: 14px sans-serif; padding: 8px 10px; border-radius: 8px; border: 1px solid #d4af37; background: #0b2418; color: #f4e6b3; }
  canvas { width: 100%; max-width: 1050px; height: auto; background: #000; border-radius: 12px; }
  .bill-wrap { position: relative; max-width: 1050px; }
  .bill-wrap canvas { width: 100%; max-width: 1050px; height: auto; background: #000; border-radius: 12px; }
  #foil { position: absolute; inset: 0; touch-action: none; cursor: crosshair; background: transparent; }
  #entropy { height: 90px; border: 1px dashed #d4af37; border-radius: 12px; display: flex; align-items: center; justify-content: center; }
  code, .mono { font-family: ui-monospace, monospace; word-break: break-all; }
  @media print { header, .controls, .warn, #foil { display: none !important; } canvas { width: 100%; } }
</style>
</head>
<body>
<header>
  <h1>Leprechaun Monero Paper Wallet</h1>
  <p>Air-gapped studio. Real mainnet keys. Nothing leaves this file.</p>
  <div id="net" class="badge">Checking network…</div>
</header>
<main>
  <p class="warn">Disconnect from the internet before generating a bill you will fund. Anyone who sees the vault side can spend the coins.</p>
  <div class="controls">
    <div class="row">
      <button id="generate">Generate new wallet</button>
      <button id="mask">Reveal / mask secrets</button>
      <button id="print">Print bill</button>
      <button id="png">Download PNG</button>
      <span id="foilStatus">Scratch Foil: sealed</span>
      <button id="revealFoil">Reveal All</button>
      <button id="resealFoil">Re-Seal Foil</button>
      <select id="theme">
        <option value="leprechaun">Leprechaun Reserve</option>
        <option value="obsidian">Monero Obsidian</option>
        <option value="tor">Tor Sovereign</option>
        <option value="classic">US Mint Classic</option>
      </select>
      <select id="side">
        <option value="front">Front</option>
        <option value="back">Back</option>
      </select>
      <select id="denomPreset">
        <option value="0.1">0.1</option>
        <option value="1" selected>1</option>
        <option value="5">5</option>
        <option value="10">10</option>
        <option value="25">25</option>
        <option value="50">50</option>
        <option value="100">100</option>
        <option value="500">500</option>
        <option value="1000">1000</option>
        <option value="∞">∞</option>
        <option value="custom">Custom</option>
      </select>
      <input id="denom" value="1" />
      <input id="restore" placeholder="Restore height" />
    </div>
    <div id="entropy">Move the pointer here to mix extra entropy</div>
    <p id="meter">System CSPRNG is always used.</p>
    <p>Inspect a seed or spend key: <input id="inspectIn" size="60"/> <button id="inspect">Verify</button></p>
    <p id="inspectOut" class="mono"></p>
    <p>Address: <span id="address" class="mono"></span></p>
    <p>Spend: <span id="spend" class="mono"></span></p>
    <p>View: <span id="view" class="mono"></span></p>
    <p>Seed: <span id="seed" class="mono"></span></p>
  </div>
  <div class="bill-wrap">
    <canvas id="bill" width="2100" height="894"></canvas>
    <canvas id="foil" width="2100" height="894"></canvas>
  </div>
</main>
<script>
window.PAPER_WALLET_ASSETS = ${JSON.stringify(assets).replace(/</g, '\\u003c')};
${runtimeSource}
</script>
<script>
(function () {
  var preset = document.getElementById('denomPreset');
  var denom = document.getElementById('denom');
  if (!preset || !denom) return;
  preset.onchange = function () {
    if (preset.value !== 'custom') denom.value = preset.value;
    denom.dispatchEvent(new Event('input'));
  };
})();
</script>
</body>
</html>
`

writeFileSync(join(assetDir, 'offline.html'), html)
console.log('wrote public/paper-wallet/offline.html', html.length)
