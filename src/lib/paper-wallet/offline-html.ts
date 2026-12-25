import { OFFLINE_RUNTIME_SOURCE } from '@/lib/paper-wallet/offline-runtime-source'

export function buildOfflineHtml(): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8"/>
<meta name="viewport" content="width=device-width, initial-scale=1"/>
<title>Leprechaun Monero Paper Wallet — Offline</title>
<style>
  :root { color-scheme: dark; }
  body { margin: 0; font-family: Georgia, serif; background: #0b100c; color: #f4e6b3; }
  header, main { max-width: 1180px; margin: 0 auto; padding: 20px; }
  h1 { margin: 0 0 8px; }
  .badge { display: inline-block; padding: 4px 10px; border-radius: 999px; font: 600 12px sans-serif; }
  .online { background: #5a1d1d; color: #ffd0d0; }
  .offline { background: #143d28; color: #b8f0cc; }
  .warn { background: #2a2110; border: 1px solid #d4af37; padding: 12px; border-radius: 12px; }
  .row { display: flex; flex-wrap: wrap; gap: 8px; margin: 12px 0; }
  button, select, input, textarea { font: 14px sans-serif; padding: 8px 10px; border-radius: 8px; border: 1px solid #d4af37; background: #0b2418; color: #f4e6b3; }
  canvas { width: 100%; max-width: 1120px; height: auto; background: #efe6c9; border-radius: 12px; box-shadow: 0 30px 70px -40px #000; }
  #entropy { height: 90px; border: 1px dashed #d4af37; border-radius: 12px; display: flex; align-items: center; justify-content: center; }
  code, .mono { font-family: ui-monospace, monospace; word-break: break-all; }
  .bill-wrap { position: relative; max-width: 1120px; }
  .bill-wrap canvas { width: 100%; max-width: 1120px; height: auto; }
  #foil { position: absolute; inset: 0; touch-action: none; cursor: crosshair; background: transparent; box-shadow: none; }
  @media print { header, .controls, .warn, #foil { display: none !important; } canvas { width: 8in; height: 3.4in; box-shadow: none; } }
</style>
</head>
<body>
<header>
  <h1>Leprechaun Monero Paper Wallet</h1>
  <p>Air-gapped mint. Real mainnet keys. Nothing leaves this file.</p>
  <div id="net" class="badge">Checking network…</div>
</header>
<main>
  <p class="warn">Disconnect from the internet before generating a bill you will fund. Anyone who sees the vault side can spend the coins.</p>
  <div class="controls">
    <div class="row">
      <button id="generate">Generate New Note</button>
      <button id="flip">Flip Front / Back</button>
      <span id="foilStatus">Scratch Foil: sealed</span>
      <button id="revealFoil">Reveal All</button>
      <button id="resealFoil">Re-Seal Foil</button>
      <button id="mask">Reveal / mask secrets</button>
      <button id="print">Print 300 DPI</button>
      <button id="png">Download PNG</button>
      <select id="theme">
        <option value="classic">US Mint Classic</option>
        <option value="leprechaun">Leprechaun Reserve</option>
        <option value="obsidian">Monero Obsidian</option>
        <option value="tor">Tor Sovereign</option>
      </select>
      <select id="side">
        <option value="front">Front</option>
        <option value="back">Back</option>
      </select>
      <input id="denom" value="1 XMR" />
      <input id="title" value="UNITED PRIVACY RESERVE NOTE" />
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
    <canvas id="bill" width="2400" height="1020"></canvas>
    <canvas id="foil" width="2400" height="1020"></canvas>
  </div>
</main>
<script>
${OFFLINE_RUNTIME_SOURCE}
</script>
</body>
</html>`
}
