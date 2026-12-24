import { Chain, ChainToChainId, getEIP6963Wallets, getMetaMaskProvider, USwap, WalletOption } from '@tcswap/core'
import { USwapConfig } from '@tcswap/helpers'
import { EVMPlugin } from '@tcswap/plugins/evm'
import { SolanaPlugin } from '@tcswap/plugins/solana'
import { MayachainPlugin, ThorchainPlugin } from '@tcswap/plugins/thorchain'
import { LEDGER_CHAINS, lazyHardwareWallet, TREZOR_CHAINS } from '@/lib/hardware-wallets'
import { lazyNamedWallet } from '@/lib/lazy-wallet'
import {
  BINANCE_CONNECT_CHAINS,
  BRAVE_CHAINS,
  EVM_WALLET_CHAINS,
  EXODUS_CHAINS,
  KEPLR_CHAINS,
  KEYSTORE_CHAINS,
  OKX_CHAINS,
  PHANTOM_CHAINS,
  TRON_CHAINS,
  VULTISIG_CHAINS,
  WALLETCONNECT_CHAINS,
  walletConnectEnabled
} from '@/lib/wallet-chains'

export { walletConnectEnabled }
import { AppConfig } from '@/config'
import { aggregatorBaseUrl, ensureAggregatorClient, memolessBaseUrl } from '@/lib/aggregator'
import { rememberWalletConnectChoice } from '@/lib/walletconnect-choice'
import { onWalletconnectSessionEnded, useWalletStore } from '@/store/wallets-store'
import { BTC_PURPOSE_ADDRESS_TYPE, btcAddressType } from '@/lib/swap-helpers'

const defaultPlugins = {
  ...EVMPlugin,
  ...MayachainPlugin,
  ...ThorchainPlugin,
  ...SolanaPlugin
}

// Each connector imports its package on the first connect. Registering the stub does not.
const defaultWallets = {
  ...lazyNamedWallet('connectBinance', BINANCE_CONNECT_CHAINS, async () => (await import('@tcswap/wallets/binance')).binanceWallet.connectBinance),
  ...lazyNamedWallet('connectBrave', BRAVE_CHAINS, async () => (await import('@tcswap/wallets/brave')).braveWallet.connectBrave),
  ...lazyNamedWallet('connectEVMWallet', EVM_WALLET_CHAINS, async () => (await import('@tcswap/wallets/evm-extensions')).evmWallet.connectEVMWallet),
  ...lazyNamedWallet('connectExodus', EXODUS_CHAINS, async () => (await import('@tcswap/wallets/exodus')).exodusWallet.connectExodus),
  ...lazyNamedWallet('connectKeplr', KEPLR_CHAINS, async () => (await import('@tcswap/wallets/keplr')).keplrWallet.connectKeplr),
  ...lazyNamedWallet('connectKeystore', KEYSTORE_CHAINS, async () => (await import('@tcswap/wallets/keystore')).keystoreWallet.connectKeystore),
  ...lazyHardwareWallet('ledger', LEDGER_CHAINS),
  ...lazyNamedWallet('connectOkx', OKX_CHAINS, async () => (await import('@tcswap/wallets/okx')).okxWallet.connectOkx),
  ...lazyNamedWallet('connectPhantom', PHANTOM_CHAINS, async () => (await import('@tcswap/wallets/phantom')).phantomWallet.connectPhantom),
  ...lazyHardwareWallet('trezor', TREZOR_CHAINS),
  ...lazyNamedWallet('connectTronLink', TRON_CHAINS, async () => (await import('@/lib/tronlink')).tronlinkWallet.connectTronLink),
  ...lazyNamedWallet('connectVultisig', VULTISIG_CHAINS, async () => (await import('@tcswap/wallets/vultisig')).vultisigWallet.connectVultisig),
  ...lazyNamedWallet('connectWalletconnect', WALLETCONNECT_CHAINS, async () => (await loadWalletconnect()).walletconnectWallet.connectWalletconnect)
}

function createUSwap(config: Parameters<typeof USwap>[0] = {}) {
  return USwap({
    ...config,
    plugins: defaultPlugins,
    wallets: defaultWallets,
    getActiveWallet: () => useWalletStore.getState().selected?.provider
  })
}

let instance: ReturnType<typeof createUSwap> | undefined = undefined
let apiKeyOverride: string | undefined = undefined

export function setUSwapApiKey(apiKey: string) {
  apiKeyOverride = apiKey
  // Widget embeds pass the embedder's key. The site's own key is attached by
  // the aggregator proxy and is never set here.
  USwapConfig.setApiKey('uSwap', apiKey)
}

// Off for now: the paid Blockchair key ran out of quota, so the UTXO toolbox calls api.blockchair.com
// keyless from the browser (the SDK's default) and the proxy answers 503. To turn it back on, restore
// `blockchairApiUrl` and the placeholder key below and clear `DISABLED` in src/app/api/blockchair.
// The SDK's request client builds a `new URL(...)`, so this has to be absolute.
export function blockchairProxyUrl() {
  const origin = typeof window === 'undefined' ? AppConfig.baseUrl : window.location.origin
  return `${origin}/api/blockchair`
}

// Solana has no free endpoint a browser can use: api.mainnet-beta.solana.com 403s anything sending
// an `Origin` header, and publicnode blocks the token-account call half of a balance needs. So the
// toolbox talks to our own proxy (src/app/api/solana) instead, the same arrangement Blockchair has.
function solanaProxyUrl() {
  const origin = typeof window === 'undefined' ? AppConfig.baseUrl : window.location.origin
  return `${origin}/api/solana`
}

// Trezor Connect requires a manifest (contact email + app URL) before it will open its popup.
const trezorManifest = {
  email: AppConfig.supportEmail,
  appUrl: AppConfig.baseUrl,
  appName: AppConfig.appName
}

export function getUSwap() {
  if (instance) return instance

  ensureAggregatorClient()

  instance = createUSwap({
    config: {
      apiKeys: {
        // Only an embedder's key, already public in their widget snippet.
        // The site key stays on the server.
        ...(apiKeyOverride ? { uSwap: apiKeyOverride } : {}),
        // blockchair: 'sto', // fake key to just avoid logs like: No Blockchair API key found
        walletConnectProjectId: process.env.NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID
      },
      rpcUrls: {
        [Chain.Ethereum]: ['https://ethereum-rpc.publicnode.com', 'https://eth.drpc.org', 'https://rpc.flashbots.net'],
        [Chain.Solana]: [solanaProxyUrl()]
      },
      integrations: {
        trezor: trezorManifest
      },
      envs: {
        apiUrl: aggregatorBaseUrl(),
        // blockchairApiUrl: blockchairProxyUrl(),
        memolessApiUrl: memolessBaseUrl()
      }
    }
  })

  return instance
}

// The hardware connectors are registered through a lazy stub, which the SDK's inferred
// client type does not name. The methods exist once USwap is constructed.
function hardwareClient(uSwap: object) {
  return uSwap as {
    connectLedger: (chains: Chain[], derivationPath?: number[]) => Promise<boolean>
    connectTrezor: (chains: Chain[], derivationPath?: number[]) => Promise<boolean>
  }
}

export async function connectWallet(option: WalletOption, chains: Chain[], config?: any): Promise<boolean> {
  const uSwap = getUSwap()
  const connectEach = async (connect: (chain: Chain[]) => Promise<boolean>) => {
    let successCount = 0
    for (const chain of chains) {
      try {
        await connect([chain])
        successCount++
      } catch {
        // One chain failing must not abort the rest. The error can name an address, so it is not logged.
      }
    }

    return successCount > 0
  }

  switch (option) {
    case WalletOption.METAMASK:
      const metamask = getMetaMaskProvider()
      if (!metamask) throw new Error('MetaMask not found. Install or enable the MetaMask extension.')
      return connectEach(c => uSwap.connectEVMWallet(c, WalletOption.METAMASK, metamask))
    case WalletOption.PHANTOM:
      return connectEach(c => uSwap.connectPhantom(c))
    case WalletOption.TRUSTWALLET_WEB:
      const trust = getEIP6963Wallets().providers.find(p => p.info.name === 'Trust Wallet')
      return connectEach(c => uSwap.connectEVMWallet(c, WalletOption.TRUSTWALLET_WEB, trust?.provider))
    case WalletOption.RABBY:
      return connectEach(c => uSwap.connectEVMWallet(c, WalletOption.RABBY))
    case WalletOption.BRAVE:
      await assertBraveAccounts(chains)
      braveConnects++
      try {
        return await connectEach(c => uSwap.connectBrave(c))
      } finally {
        braveConnects--
      }
    case WalletOption.BINANCE:
      return connectEach(c => uSwap.connectBinance(c))
    case WalletOption.KEPLR:
      return connectEach(c => uSwap.connectKeplr(c))
    case WalletOption.OKX:
    case WalletOption.OKX_MOBILE:
      return connectEach(c => uSwap.connectOkx(c))
    case WalletOption.VULTISIG:
      return connectEach(async c => {
        await requestVultisigCosmosAccess(c)
        return uSwap.connectVultisig(c)
      })
    case WalletOption.TRONLINK:
      return connectEach(c => uSwap.connectTronLink(c))
    case WalletOption.EXODUS:
      return uSwap.connectExodus(chains)
    case WalletOption.WALLETCONNECT:
      if (!walletConnectEnabled()) throw new Error('WalletConnect is unavailable.')
      await featureThorWalletInWalletConnect()
      // A reload restores the stored session; keep the picker label the user chose last time.
      if (!config?.restoreOnly) rememberWalletConnectChoice(config?.catalogKey === 'thorwallet' ? 'thorwallet' : 'walletconnect')
      // One session — one QR scan — for every chain; `restoreOnly` reuses a stored one rather than show a QR code.
      return uSwap.connectWalletconnect(chains, { metadata: walletConnectMetadata, restoreOnly: config?.restoreOnly })
    case WalletOption.KEYSTORE:
      return uSwap.connectKeystore(chains, config?.phrase, config?.derivationPath)
    case WalletOption.LEDGER:
      return connectEach(c => hardwareClient(uSwap).connectLedger(c, config?.derivationPath))
    case WalletOption.TREZOR:
      return connectEach(c => hardwareClient(uSwap).connectTrezor(c, config?.derivationPath))
    default: {
      throw new Error(`Unsupported wallet option: ${option}`)
    }
  }
}

// Until @tcswap/wallets ships the fix: its Vultisig connector reads the Cosmos address from `get_accounts`,
// which answers with an empty list while the site has no access, and never asks for it. So ask here first.
async function requestVultisigCosmosAccess(chains: Chain[]) {
  const chain = chains.find(c => c === Chain.Cosmos || c === Chain.Kujira)
  const cosmos = (window as any).vultisig?.cosmos
  if (!chain || !cosmos) return

  await cosmos.request({ method: 'wallet_switch_chain', params: [{ chainId: ChainToChainId[chain] }] })
  const accounts = await cosmos.request({ method: 'get_accounts' })
  if (!Array.isArray(accounts) || accounts.length === 0) await cosmos.request({ method: 'request_accounts' })
}

// The connector's own `transfer` reads the sender the same way and hands the extension that list as
// `from`. This is the request it makes, with the address as a string.
function vultisigCosmosTransfer(chain: Chain, from: string) {
  return async ({ assetValue, recipient, memo }: { assetValue: { getBaseValue: (type: 'number') => number }; recipient: string; memo?: string }) => {
    const cosmos = (window as any).vultisig?.cosmos
    if (!cosmos) throw new Error('Vultisig not found. Install or enable the Vultisig extension.')

    await cosmos.request({ method: 'wallet_switch_chain', params: [{ chainId: ChainToChainId[chain] }] })
    const value = assetValue.getBaseValue('number').toString()
    return cosmos.request({ method: 'send_transaction', params: [{ data: memo || '', from, to: recipient, value }] }) as Promise<string>
  }
}

// Brave can hold only one of its two accounts; name the missing one, since `connectEach` swallows the SDK's error.
async function assertBraveAccounts(chains: Chain[]) {
  const { getBraveEVMProvider, getBraveSolanaProvider } = await import('@tcswap/wallets/brave')
  if (chains.includes(Chain.Solana) && !getBraveSolanaProvider()) {
    throw new Error('Brave Wallet has no Solana account available. Create or enable one in Brave Wallet, or deselect Solana.')
  }
  if (chains.some(c => c !== Chain.Solana) && !getBraveEVMProvider()) {
    throw new Error('Brave Wallet has no Ethereum account available. Create or enable one in Brave Wallet, or deselect the EVM chains.')
  }
}

// Brave signs with its current account, not the connected one, so reload on a switch (as TronLink does).
// Watched while a Brave account is connected; events during a connect are the grant itself.
let braveConnects = 0
let braveWatchLoading = false
let unwatchBrave: (() => void) | undefined

export function syncBraveAccountWatch(accounts: { provider: WalletOption }[]) {
  const connected = accounts.some(a => a.provider === WalletOption.BRAVE)

  if (!connected && unwatchBrave) {
    unwatchBrave()
    unwatchBrave = undefined
    return
  }
  if (!connected || unwatchBrave || braveWatchLoading) return
  braveWatchLoading = true
  void import('@tcswap/wallets/brave').then(({ watchBraveAccounts }) => {
    braveWatchLoading = false
    const still = useWalletStore.getState().accounts.some(a => a.provider === WalletOption.BRAVE)
    if (!still || unwatchBrave) return
    unwatchBrave = watchBraveAccounts(onBraveAccountChange)
  })
}

// A switch only matters on a side the user connected; `undefined` comes from Solana, EVM addresses are 0x.
function onBraveAccountChange(address: string | undefined) {
  if (braveConnects > 0) return

  const isSolana = !address?.startsWith('0x')
  const connected = useWalletStore.getState().accounts.filter(a => a.provider === WalletOption.BRAVE && (a.network === Chain.Solana) === isSolana)
  if (connected.length === 0) return

  const known = address !== undefined && connected.some(a => a.address.toLowerCase() === address.toLowerCase())
  if (!known) window.location.reload()
}

export async function getAccounts(
  option: WalletOption,
  chains: Chain[],
  config?: any
): Promise<{ address: string; network: Chain; provider: WalletOption; derivationPath?: number[] }[]> {
  const uSwap = getUSwap()

  const connected = await connectWallet(option, chains, config)
  if (!connected) return []

  return chains
    .map(chain => {
      // Scoped to this provider rather than `getAddress(chain)`, which answers from the chain slot —
      // last connect wins. When one chain of a multi-chain connect fails, that files the wallet
      // already on it under this provider: MetaMask's Ethereum address in an Exodus row, which then
      // reads an empty balance and cannot sign, since every path here resolves the wallet by provider.
      const wallet = uSwap.getWallet(option, chain)
      const raw = wallet?.address
      const address = Array.isArray(raw) ? raw[0] : raw
      if (!address) return null
      // Vultisig's Cosmos address arrives as a one-entry list. Everything else reads the address off the
      // wallet itself (`wallet.getBalance(wallet.address)`), where a list throws, so store the string back.
      if (Array.isArray(raw)) {
        wallet.address = address
        if (option === WalletOption.VULTISIG) (wallet as { transfer?: unknown }).transfer = vultisigCosmosTransfer(chain, address)
      }
      const mismatch = btcPathMismatch(chain, address, config?.derivationPath)
      if (mismatch) {
        uSwap.disconnectChain(chain)
        throw new Error(mismatch)
      }
      return { address, network: chain, provider: option, ...(config?.derivationPath ? { derivationPath: config.derivationPath } : {}) }
    })
    .filter(acc => acc !== null)
}

// A device asked for a BIP-86 path has to answer with a Taproot (bc1p…) address. Ledger
// firmware that predates Taproot instead derives a Native SegWit address from the Taproot
// key: a valid-looking bc1q… address holding none of the user's coins. Fail loudly rather
// than connect an account whose balance will always read zero.
function btcPathMismatch(chain: Chain, address: string, derivationPath?: number[]): string | null {
  if (chain !== Chain.Bitcoin || !derivationPath) return null

  const expected = BTC_PURPOSE_ADDRESS_TYPE[derivationPath[0]]
  const actual = btcAddressType(address)

  if (!expected || !actual || expected === actual) return null

  return (
    `Your wallet returned a ${BTC_ADDRESS_TYPE_LABEL[actual]} address for the ${BTC_ADDRESS_TYPE_LABEL[expected]} derivation path. ` +
    `Update your device's Bitcoin app to the latest version, or connect using ${BTC_ADDRESS_TYPE_LABEL[actual]} instead.`
  )
}

// What the wallet shows on its approval screen; the SDK's default names TCSwap and fills in the page's origin as `url`.
const walletConnectMetadata = {
  name: AppConfig.appName,
  description: AppConfig.description,
  icons: [`${AppConfig.baseUrl}/apple-touch-icon.png`]
}

let walletconnectModule: Promise<typeof import('@tcswap/wallets/walletconnect')> | undefined

// One import of the WalletConnect package, and one disconnect listener. The homepage does not load it.
function loadWalletconnect() {
  walletconnectModule ??= import('@tcswap/wallets/walletconnect').then(mod => {
    if (typeof window !== 'undefined') mod.onWalletconnectDisconnect(chains => onWalletconnectSessionEnded(chains))
    return mod
  })
  return walletconnectModule
}

// Starts loading WalletConnect and its relay connection while the user picks a wallet, so its window
// opens as soon as they press connect and the QR code follows quickly.
export function preloadWalletConnect() {
  if (!walletConnectEnabled()) return
  getUSwap()
  // Featured-wallet config has to land before the SDK builds the modal, which keeps the first options it sees.
  void featureThorWalletInWalletConnect().then(() =>
    loadWalletconnect().then(mod => mod.preloadWalletconnect({ metadata: walletConnectMetadata }))
  )
}

// WalletGuide listing for THORWallet. The QR modal reads this before it fetches the explorer list.
const THORWALLET_WC_ID = '19fcea5bdddbf5abbb9ecdcb53acf6fb17da23ab0984ee1dbe487688d8d4ffe7'

// Common WalletConnect recommendations, with THORWallet first so a THORChain swap can pick it without searching.
const FEATURED_WALLETCONNECT_IDS = [
  THORWALLET_WC_ID,
  'c57ca95b47569778a828d19178114f4db188b89b763c899ba0be274e97267d96', // MetaMask
  '4622a2b2d6af1c9844944291e5e7351a6aa24cd7b23099efac1b2fd875da31a0', // Trust Wallet
  '1ae92b26df02f0abca6304df07debccd18262fdf5fe82daa81593582dac9a369' // Rainbow
]

async function featureThorWalletInWalletConnect() {
  if (typeof window === 'undefined') return

  try {
    const { ConfigCtrl } = await import('@walletconnect/modal-core')
    const icon = `${window.location.origin}/wallets/thorwallet.svg`
    const projectId = process.env.NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID || ConfigCtrl.state.projectId
    ConfigCtrl.setConfig({
      projectId,
      explorerRecommendedWalletIds: FEATURED_WALLETCONNECT_IDS,
      walletImages: {
        [THORWALLET_WC_ID]: icon
      }
    })
  } catch {
    // The QR code still pairs if the modal config cannot be updated.
  }
}

const BTC_ADDRESS_TYPE_LABEL = {
  taproot: 'Taproot',
  nativeSegwit: 'Native SegWit',
  nestedSegwit: 'Nested SegWit',
  legacy: 'Legacy'
} as const

export { supportedChains } from '@/lib/wallet-chains'
