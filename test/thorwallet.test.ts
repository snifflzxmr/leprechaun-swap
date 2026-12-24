import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { Chain } from '@tcswap/core'
import { THORWALLET_CHAINS, WALLETCONNECT_CHAINS } from '../src/lib/wallet-chains.ts'

const read = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8')

test('THORWallet is a WalletConnect picker entry with a local icon', () => {
  const catalog = read('src/components/connect-wallet/catalog.ts')
  assert.match(catalog, /key: 'thorwallet'/)
  assert.match(catalog, /label: 'THORWallet'/)
  assert.match(catalog, /link: 'https:\/\/www.thorwallet.org'/)
  assert.match(catalog, /supportedChains: THORWALLET_CHAINS/)

  const icon = read('public/wallets/thorwallet.svg')
  assert.match(icon, /<svg[\s\S]*width="32"[\s\S]*height="32"/)
  const remoteUrls = [...icon.matchAll(/https?:\/\/[^"'\\\s>]+/g)].map(match => match[0])
  for (const value of remoteUrls) {
    assert.equal(new URL(value).hostname, 'www.w3.org', value)
  }
})

test('THORWallet WalletConnect chains stay inside the connector list and exclude Zcash', () => {
  assert.ok(THORWALLET_CHAINS.length > 0)
  for (const chain of THORWALLET_CHAINS) {
    assert.equal(WALLETCONNECT_CHAINS.includes(chain), true, chain)
  }
  assert.equal(THORWALLET_CHAINS.includes(Chain.THORChain), true)
  assert.equal(THORWALLET_CHAINS.includes(Chain.Maya), true)
  assert.equal(THORWALLET_CHAINS.includes(Chain.Ethereum), true)
  assert.equal(THORWALLET_CHAINS.includes(Chain.Bitcoin), false)
  assert.equal(THORWALLET_CHAINS.includes(Chain.Litecoin), false)
  assert.equal(THORWALLET_CHAINS.includes(Chain.Zcash), false)
  assert.equal(WALLETCONNECT_CHAINS.includes(Chain.Zcash), false)
})

test('WalletConnect features THORWallet by its WalletGuide id', () => {
  const wallets = read('src/lib/wallets.ts')
  assert.match(wallets, /19fcea5bdddbf5abbb9ecdcb53acf6fb17da23ab0984ee1dbe487688d8d4ffe7/)
  assert.match(wallets, /explorerRecommendedWalletIds/)
  assert.match(wallets, /\/wallets\/thorwallet\.svg/)
  assert.match(wallets, /import\('@walletconnect\/modal-core'\)/)
})
