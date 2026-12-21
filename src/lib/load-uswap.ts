// The wallet SDK pulls chain plugins, signing libraries, and RPC clients.
// Keep that graph behind a dynamic import so first paint does not download it.
export function loadUSwap() {
  return import('@/lib/wallets').then(mod => mod.getUSwap())
}
