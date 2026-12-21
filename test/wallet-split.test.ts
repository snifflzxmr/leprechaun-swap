import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { Chain, EVMChains, WalletOption } from '@tcswap/core'
import { binanceWallet } from '@tcswap/wallets/binance'
import { braveWallet } from '@tcswap/wallets/brave'
import { evmWallet } from '@tcswap/wallets/evm-extensions'
import { exodusWallet } from '@tcswap/wallets/exodus'
import { keplrWallet } from '@tcswap/wallets/keplr'
import { keystoreWallet } from '@tcswap/wallets/keystore'
import { okxWallet } from '@tcswap/wallets/okx'
import { phantomWallet } from '@tcswap/wallets/phantom'
import { vultisigWallet } from '@tcswap/wallets/vultisig'
import { walletconnectWallet } from '@tcswap/wallets/walletconnect'
import {
  BINANCE_CONNECT_CHAINS,
  BINANCE_PICKER_CHAINS,
  BRAVE_CHAINS,
  EVM_WALLET_CHAINS,
  EXODUS_CHAINS,
  KEPLR_CHAINS,
  KEYSTORE_CHAINS,
  OKX_CHAINS,
  PHANTOM_CHAINS,
  supportedChains,
  VULTISIG_CHAINS,
  WALLETCONNECT_CHAINS
} from '../src/lib/wallet-chains.ts'

const read = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8')

test('picker chain lists match the wallet packages', () => {
  assert.deepEqual(EVM_WALLET_CHAINS, evmWallet.connectEVMWallet.supportedChains)
  assert.deepEqual(BRAVE_CHAINS, braveWallet.connectBrave.supportedChains)
  assert.deepEqual(BINANCE_CONNECT_CHAINS, binanceWallet.connectBinance.supportedChains)
  assert.deepEqual(
    BINANCE_PICKER_CHAINS,
    binanceWallet.connectBinance.supportedChains.filter((chain: Chain) => chain !== Chain.Bitcoin)
  )
  assert.deepEqual(EXODUS_CHAINS, exodusWallet.connectExodus.supportedChains)
  assert.deepEqual(KEPLR_CHAINS, keplrWallet.connectKeplr.supportedChains)
  assert.deepEqual(KEYSTORE_CHAINS, keystoreWallet.connectKeystore.supportedChains)
  assert.deepEqual(OKX_CHAINS, okxWallet.connectOkx.supportedChains)
  assert.deepEqual(PHANTOM_CHAINS, phantomWallet.connectPhantom.supportedChains)
  assert.deepEqual(VULTISIG_CHAINS, vultisigWallet.connectVultisig.supportedChains)
  assert.deepEqual(WALLETCONNECT_CHAINS, walletconnectWallet.connectWalletconnect.supportedChains)
  assert.deepEqual(supportedChains[WalletOption.METAMASK], [...EVMChains])
  assert.equal(supportedChains[WalletOption.BINANCE].includes(Chain.Bitcoin), false)
})

test('the homepage wallet path does not statically import wallet packages', () => {
  const files = [
    'src/lib/wallets.ts',
    'src/lib/wallet-chains.ts',
    'src/store/wallets-store.ts',
    'src/components/connect-wallet/config.tsx',
    'src/components/connect-wallet/catalog.ts',
    'src/components/swap/swap-button.tsx',
    'src/components/wallet-sidebar/wallet-sidebar.tsx',
    'src/hooks/use-balance.ts',
    'src/hooks/use-valid-address.ts',
    'src/hooks/use-address-code.ts',
    'src/hooks/use-foreign-chain.ts'
  ]
  for (const file of files) {
    const text = read(file)
    assert.equal(/from ['"]@tcswap\/wallets/.test(text), false, file)
    assert.equal(/from ['"]ethers['"]/.test(text), false, file)
    assert.equal(/from ['"]@tcswap\/toolboxes/.test(text), false, file)
  }
  const store = read('src/store/wallets-store.ts')
  assert.equal(/from ['"]@\/lib\/wallets['"]/.test(store), false)
  assert.match(store, /import\('@\/lib\/wallets'\)/)
  const balance = read('src/hooks/use-balance.ts')
  assert.equal(/from ['"]@\/lib\/wallets['"]/.test(balance), false)
  const config = read('src/components/connect-wallet/config.tsx')
  assert.equal(config.includes("from '@/components/connect-wallet/catalog'"), false)
  const header = read('src/components/header/header.tsx')
  assert.equal(header.includes("from '@/components/wallet-sidebar/wallet-sidebar'"), false)
  assert.match(header, /import\('@\/components\/wallet-sidebar\/wallet-sidebar'\)/)
  const wallets = read('src/lib/wallets.ts')
  assert.match(wallets, /import\('@tcswap\/wallets\/phantom'\)/)
  assert.match(wallets, /import\('@tcswap\/wallets\/walletconnect'\)/)
  assert.match(wallets, /import\('@\/lib\/tronlink'\)/)
  assert.equal(wallets.includes("from '@tcswap/wallets/ledger'"), false)
  const button = read('src/components/swap/swap-button.tsx')
  assert.match(button, /openConnectDialog/)
  assert.equal(button.includes("from '@/components/connect-wallet/connect-wallet'"), false)
})
