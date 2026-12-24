'use client'

import { useEffect, useMemo, useState } from 'react'
import { useTranslations } from 'next-intl'
import { Chain, FeeOption, getChainConfig } from '@tcswap/core'
import { QuoteResponseRoute } from '@tcswap/helpers/api'
import { LoaderCircle } from 'lucide-react'
import { toast } from 'sonner'
import { Credenza, CredenzaContent, CredenzaDescription, CredenzaHeader, CredenzaTitle } from '@/components/ui/credenza'
import { Input } from '@/components/ui/input'
import { CopyButton } from '@/components/button-copy'
import { GenericButton } from '@/components/generic-button'
import { SwapError } from '@/components/swap/swap-error'
import { chainLabel } from '@/components/connect-wallet/config'
import { openConnectDialog } from '@/components/connect-wallet/open-connect-dialog'
import { useDialog } from '@/components/global-dialog'
import { useAssets } from '@/hooks/use-assets'
import { fetchRoutedHopQuote, useRoutedQuote } from '@/hooks/use-routed-quote'
import { useAssetFrom, useAssetTo } from '@/hooks/use-swap'
import { useAccounts } from '@/hooks/use-wallets'
import { getQuotes } from '@/lib/api'
import { readableError } from '@/lib/errors'
import { loadUSwap } from '@/lib/load-uswap'
import { addressProblemMessage, validateRoutedAddress, validateRoutedAddresses } from '@/lib/routed-address'
import {
  advanceRoutedSession,
  clearRoutedSession,
  currentHopNumber,
  hopBuyAsset,
  hopSellAsset,
  hopStep,
  hopTicker,
  loadRoutedSession,
  saveRoutedSession,
  sessionFromQuote,
  sessionHopCount,
  sessionPathLabel,
  type RoutedSession
} from '@/lib/routed-session'
import { hop2SellAmount, protocolLabel, providersForHop, type HopQuote } from '@/lib/routed-swap'
import { generateId } from '@/lib/utils'
import { useSetTransaction, useTransaction } from '@/store/transaction-store'
import type { Asset } from '@/components/swap/asset'

interface RoutedSwapDialogProps {
  isOpen: boolean
  onOpenChange: (isOpen: boolean) => void
  resume?: boolean
}

function notifySession() {
  window.dispatchEvent(new Event('ls-routed-swap'))
}

function persist(session: RoutedSession) {
  saveRoutedSession(session)
  notifySession()
}

function asAsset(assets: Asset[] | undefined, identifier: string, fallbackTicker: string): Asset {
  const found = assets?.find(asset => asset.identifier.toUpperCase() === identifier.toUpperCase())
  if (found) return found
  const chain = identifier.split('.')[0] as Chain
  return {
    chain,
    chainId: chain,
    decimals: identifier.toUpperCase() === 'MAYA.CACAO' ? 10 : identifier.toUpperCase() === 'ADA.ADA' ? 6 : 8,
    identifier,
    ticker: fallbackTicker,
    providers: []
  }
}

async function createPrivateHopOrder(input: {
  sellAsset: string
  buyAsset: string
  sellAmount: string
  destinationAddress: string
  refundAddress?: string
  engine?: string
  provider?: string
}): Promise<HopQuote> {
  const response = await fetch('/api/private/order', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      ...input,
      idempotencyKey: crypto.randomUUID()
    })
  })
  const data = (await response.json().catch(() => null)) as { routes?: HopQuote[]; error?: string } | null
  const route = data?.routes?.[0]
  if (!response.ok || !route) throw new Error(data?.error || 'The private hop could not be opened.')
  const meta = (route as HopQuote & { meta?: { private?: { engine?: string; provider?: string; tradeId?: string; secret?: string } } }).meta?.private
  return {
    ...route,
    providers: ['KYCRIP'],
    privateHop: {
      provider: meta?.provider || input.provider || 'Private A/A',
      engine: meta?.engine || input.engine || '',
      kyc: 'A',
      logPolicy: 'A',
      floating: true,
      tradeId: meta?.tradeId,
      secret: meta?.secret
    }
  }
}

async function pollPrivateHop(order: { tradeId: string; engine: string; secret?: string }): Promise<{ status?: string; depositSeen?: boolean; toAmount?: string }> {
  const response = await fetch('/api/private/status', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ id: order.tradeId, engine: order.engine, secret: order.secret })
  })
  return ((await response.json().catch(() => null)) as { status?: string; depositSeen?: boolean; toAmount?: string }) || {}
}

export const RoutedSwapDialog = ({ isOpen, onOpenChange, resume }: RoutedSwapDialogProps) => {
  const t = useTranslations('swap')
  const assetFrom = useAssetFrom()
  const assetTo = useAssetTo()
  const { quote } = useRoutedQuote()
  const { assets } = useAssets()
  const accounts = useAccounts()
  const { openDialog } = useDialog()
  const setTransaction = useSetTransaction()

  const [session, setSession] = useState<RoutedSession | undefined>()
  const [intermediates, setIntermediates] = useState<string[]>([''])
  const [destination, setDestination] = useState('')
  const [hopAmount, setHopAmount] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<Error | undefined>()
  const [hopQuote, setHopQuote] = useState<HopQuote | undefined>()
  const [sdkRoute, setSdkRoute] = useState<QuoteResponseRoute | undefined>()
  const [qr, setQr] = useState<string | undefined>()

  const hopCount = session ? sessionHopCount(session) : 2
  const hopNumber = session ? currentHopNumber(session.step) : undefined
  const hopTx = useTransaction(session && hopNumber ? session.hopTxUids?.[hopNumber - 1] || (hopNumber === 1 ? session.hop1TxUid : hopNumber === 2 ? session.hop2TxUid : session.hop3TxUid) : undefined)

  useEffect(() => {
    if (!isOpen) return
    const stored = resume ? loadRoutedSession() : undefined
    if (stored) {
      setSession(stored)
      setIntermediates(stored.intermediateAddresses?.length ? stored.intermediateAddresses : [stored.intermediateAddress])
      setDestination(stored.destinationAddress)
      setHopAmount(stored.hop2Amount)
      return
    }
    if (!quote || !assetFrom || !assetTo) return
    const next = sessionFromQuote(quote, {
      id: generateId(),
      sellTicker: assetFrom.ticker,
      buyTicker: assetTo.ticker,
      bridgeTicker: quote.path[1]
    })
    setSession(next)
    setHopAmount(next.hop2Amount)
    const bridges = next.pathAssets?.slice(1, -1) ?? [quote.bridgeAsset]
    setIntermediates(
      bridges.map(asset => accounts.find(account => account.network === (asset.split('.')[0] as Chain))?.address || '')
    )
    const destAccount = accounts.find(account => account.network === assetTo.chain)
    if (destAccount) setDestination(destAccount.address)
  }, [isOpen, resume, quote, assetFrom, assetTo, accounts])

  useEffect(() => {
    if (!isOpen || !session) return
    const hop = currentHopNumber(session.step)
    if (hop && (session.step === 'hop1' || session.step === 'hop2' || session.step === 'hop3') && !hopQuote && !busy) {
      void prepareHop(session, hop)
    }
    // Resume should fetch a fresh hop quote; prepareHop is recreated each render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, session?.step, session?.id])

  useEffect(() => {
    if (!session || !hopNumber) return
    const tracking = session.step === 'hop1-tracking' || session.step === 'hop2-tracking' || session.step === 'hop3-tracking'
    if (!tracking) return
    const protocol = session.hopProtocols?.[hopNumber - 1] || (hopNumber === 1 ? session.hop1Protocol : hopNumber === 2 ? session.hop2Protocol : session.hop3Protocol)
    if (protocol === 'private') {
      const order = session.privateOrders?.find(item => item.hop === hopNumber)
      if (!order) return
      const timer = window.setInterval(() => {
        void pollPrivateHop(order).then(status => {
          if (status.status === 'completed') {
            const received = status.toAmount || session.hopAmounts?.[hopNumber - 1] || session.hop2Amount
            if (hopNumber >= hopCount) {
              const next = advanceRoutedSession(session, { step: 'done' })
              setSession(next)
              persist(next)
            } else {
              const next = advanceRoutedSession(session, { step: hopStep(hopNumber + 1), hop2Amount: received })
              setSession(next)
              setHopAmount(received)
              persist(next)
            }
          }
        })
      }, 4000)
      return () => window.clearInterval(timer)
    }
    if (hopTx?.status === 'completed') {
      const received = hopTx.amountTo || session.hopAmounts?.[hopNumber - 1] || session.hop1ExpectedOut
      if (hopNumber >= hopCount) {
        const next = advanceRoutedSession(session, { step: 'done', hop2Hash: hopTx.hash })
        setSession(next)
        persist(next)
      } else {
        const next = advanceRoutedSession(session, { step: hopStep(hopNumber + 1), hop2Amount: received })
        setSession(next)
        setHopAmount(received)
        persist(next)
      }
    }
  }, [session, hopTx, hopNumber, hopCount])

  const problems = useMemo(() => {
    if (!session) return {}
    const extras = (session.pathAssets?.slice(2, -1) ?? []).map((asset, index) => ({
      address: intermediates[index + 1] || '',
      asset,
      protocol: session.hopProtocols?.[index + 2]
    }))
    return validateRoutedAddresses({
      intermediateAddress: intermediates[0] || '',
      destinationAddress: destination,
      bridgeAsset: session.bridgeAsset,
      buyAsset: session.buyAsset,
      hop2Protocol: session.hop2Protocol,
      extraIntermediates: extras
    })
  }, [session, intermediates, destination])

  const sellAccount = accounts.find(account => account.network === assetFrom?.chain)

  const paintQr = async (text: string) => {
    const { toDataURL } = await import('qrcode')
    setQr(await toDataURL(text, { margin: 1, errorCorrectionLevel: 'M', width: 280 }))
  }

  const startSetup = () => {
    if (!session || problems.intermediate || problems.destination || problems.extras?.some(item => item && item !== 'missing')) return
    if (!intermediates[0]?.trim() || !destination.trim()) return
    if ((session.pathAssets?.length ?? 3) > 3 && intermediates.slice(0, (session.pathAssets?.length ?? 3) - 2).some(value => !value.trim())) return
    const next = advanceRoutedSession(session, {
      intermediateAddress: intermediates[0].trim(),
      intermediateAddresses: intermediates.map(value => value.trim()),
      destinationAddress: destination.trim(),
      step: 'hop1'
    })
    setSession(next)
    persist(next)
    void prepareHop(next, 1)
  }

  const hopDestination = (current: RoutedSession, hop: number) => {
    if (hop >= sessionHopCount(current)) return current.destinationAddress
    return current.intermediateAddresses?.[hop - 1] || current.intermediateAddress
  }

  const prepareHop = async (current: RoutedSession, hop: number) => {
    setBusy(true)
    setError(undefined)
    setHopQuote(undefined)
    setSdkRoute(undefined)
    setQr(undefined)
    try {
      const sellAsset = hopSellAsset(current, hop)
      const buyAsset = hopBuyAsset(current, hop)
      const sellAmount = hop === 1 ? current.sellAmount : hop2SellAmount(hopAmount, current.hopAmounts?.[hop - 2] || current.hop2Amount)
      const destinationAddress = hopDestination(current, hop)
      const protocol = current.hopProtocols?.[hop - 1] || (hop === 1 ? current.hop1Protocol : hop === 2 ? current.hop2Protocol : current.hop3Protocol)
      if (protocol === 'private') {
        const quotedHop = current.hops?.[hop - 1]
        const estimate = await fetch('/api/private/estimate', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ sellAsset, buyAsset, sellAmount })
        })
        const data = (await estimate.json().catch(() => null)) as { routes?: HopQuote[]; error?: string } | null
        const route = data?.routes?.[0]
        if (!estimate.ok || !route) throw new Error(data?.error || 'The private hop could not be quoted.')
        const meta = (route as HopQuote & { meta?: { private?: { provider?: string; engine?: string } } }).meta?.private
        setHopQuote({
          ...route,
          sellAsset,
          buyAsset,
          sellAmount,
          privateHop: {
            provider: meta?.provider || quotedHop?.privateHop?.provider || 'Private A/A',
            engine: meta?.engine || quotedHop?.privateHop?.engine || '',
            kyc: 'A',
            logPolicy: 'A',
            floating: true
          }
        })
        return
      }

      const sellChain = sellAsset.split('.')[0]?.toUpperCase()
      const hopUtxo = sellChain === 'BTC' || sellChain === 'LTC' || sellChain === 'BCH' || sellChain === 'DOGE'
      const refundAddress = hop === 1 ? sellAccount?.address : hopUtxo ? undefined : current.intermediateAddresses?.[hop - 2] || current.intermediateAddress
      const sourceAddress = hop === 1 ? sellAccount?.address : accounts.find(account => account.network === (sellChain as Chain))?.address
      const providers = providersForHop(protocol === 'maya' || protocol === 'thor' ? protocol : 'either')

      try {
        const routes = await getQuotes({
          sellAsset,
          buyAsset,
          sellAmount,
          destinationAddress,
          refundAddress,
          sourceAddress,
          providers,
          slippage: 1,
          dry: !sourceAddress
        })
        if (routes[0]) setSdkRoute(routes[0])
      } catch {
        // Aggregator quotes need the site key. The protocol hop quote still
        // returns the inbound address and memo for a manual deposit.
      }

      const quoted = await fetchRoutedHopQuote({
        sellAsset,
        buyAsset,
        sellAmount,
        destinationAddress,
        refundAddress,
        sourceAddress,
        providers
      })
      setHopQuote(quoted)
      if (quoted.inboundAddress) await paintQr(quoted.inboundAddress)
      const next = advanceRoutedSession(current, { hop2Amount: sellAmount, expectedBuyAmount: quoted.expectedBuyAmount })
      setSession(next)
      persist(next)
    } catch (err) {
      setError(err instanceof Error ? err : new Error(t('error.quoteFailed')))
    } finally {
      setBusy(false)
    }
  }

  const recordHop = (current: RoutedSession, hop: number, hash: string | undefined, quoted: HopQuote) => {
    const uid = generateId()
    const from = asAsset(assets, hopSellAsset(current, hop), hopTicker(current, hop - 1))
    const to = asAsset(assets, hopBuyAsset(current, hop), hopTicker(current, hop))
    setTransaction({
      uid,
      provider: (quoted.providers[0] || 'THORCHAIN') as never,
      chainId: getChainConfig(from.chain).chainId,
      hash,
      timestamp: new Date(),
      estimatedTime: quoted.estimatedTime?.total,
      assetFrom: from,
      assetTo: to,
      amountFrom: quoted.sellAmount,
      amountTo: quoted.expectedBuyAmount,
      addressFrom: hop === 1 ? sellAccount?.address : current.intermediateAddresses?.[hop - 2] || current.intermediateAddress,
      addressTo: hopDestination(current, hop),
      addressDeposit: quoted.inboundAddress,
      status: hash ? 'pending' : 'not_started',
      qrCodeData: qr,
      depositMemo: quoted.memo,
      expiration: typeof quoted.expiration === 'number' ? quoted.expiration : undefined,
      providerSwapId: quoted.privateHop?.tradeId,
      providerEngine: quoted.privateHop?.engine,
      providerSwapSecret: quoted.privateHop?.secret
    })
    const hopTxUids = [...(current.hopTxUids ?? [])]
    hopTxUids[hop - 1] = uid
    const privateOrders = [...(current.privateOrders ?? [])]
    if (quoted.privateHop?.tradeId && quoted.privateHop.engine) {
      privateOrders.push({
        hop,
        tradeId: quoted.privateHop.tradeId,
        secret: quoted.privateHop.secret,
        engine: quoted.privateHop.engine,
        provider: quoted.privateHop.provider
      })
    }
    const next = advanceRoutedSession(current, {
      hopTxUids,
      privateOrders,
      hop1TxUid: hop === 1 ? uid : current.hop1TxUid,
      hop2TxUid: hop === 2 ? uid : current.hop2TxUid,
      hop3TxUid: hop === 3 ? uid : current.hop3TxUid,
      hop1Hash: hop === 1 ? hash : current.hop1Hash,
      hop2Hash: hop === 2 ? hash : current.hop2Hash,
      hop3Hash: hop === 3 ? hash : current.hop3Hash,
      step: hopStep(hop, true)
    })
    setSession(next)
    persist(next)
  }

  const executeHop = async (hop: number) => {
    if (!session || !hopQuote) return
    setBusy(true)
    setError(undefined)
    try {
      const protocol = session.hopProtocols?.[hop - 1]
      if (protocol === 'private') {
        const order = await createPrivateHopOrder({
          sellAsset: hopSellAsset(session, hop),
          buyAsset: hopBuyAsset(session, hop),
          sellAmount: hopQuote.sellAmount,
          destinationAddress: hopDestination(session, hop),
          refundAddress: hop === 1 ? sellAccount?.address : session.intermediateAddresses?.[hop - 2] || session.intermediateAddress,
          engine: hopQuote.privateHop?.engine,
          provider: hopQuote.privateHop?.provider
        })
        setHopQuote(order)
        if (order.inboundAddress) await paintQr(order.inboundAddress)
        recordHop(session, hop, undefined, order)
        return
      }
      const account = hop === 1 ? sellAccount : accounts.find(item => item.network === (hopSellAsset(session, hop).split('.')[0] as Chain))
      if (sdkRoute && account) {
        const uSwap = await loadUSwap()
        const hash = await uSwap.swap({ route: sdkRoute as never, feeOptionKey: FeeOption.Fast })
        recordHop(session, hop, hash, hopQuote)
        toast.success(t('toast.transactionSubmitted'))
        return
      }
      if (!hopQuote.inboundAddress && !hopQuote.memo) {
        throw new Error(t('routed.needWallet', { chain: chainLabel((hopSellAsset(session, hop).split('.')[0] || Chain.THORChain) as Chain) }))
      }
      recordHop(session, hop, undefined, hopQuote)
    } catch (err) {
      setError(new Error(readableError(err, t('toast.errorSubmitting'))))
    } finally {
      setBusy(false)
    }
  }

  const continueHop = () => {
    if (!session || !hopNumber) return
    const received = hop2SellAmount(hopTx?.amountTo, hopAmount || session.hopAmounts?.[hopNumber - 1] || session.hop1ExpectedOut)
    const nextHop = hopNumber + 1
    const next = advanceRoutedSession(session, { step: hopStep(nextHop), hop2Amount: received })
    setSession(next)
    setHopAmount(received)
    persist(next)
    void prepareHop(next, nextHop)
  }

  const title =
    session?.step === 'done'
      ? t('routed.doneTitle')
      : hopNumber
        ? t('routed.stepTitle', { n: hopNumber, total: hopCount })
        : t('routed.setupTitle')

  const extraAssets = session?.pathAssets?.slice(2, -1) ?? []

  return (
    <Credenza open={isOpen} onOpenChange={onOpenChange}>
      <CredenzaContent className="flex h-auto max-h-5/6 flex-col md:max-w-xl">
        <CredenzaHeader>
          <CredenzaTitle>{title}</CredenzaTitle>
          <CredenzaDescription>
            {session?.usesPrivate
              ? t('routed.privateFallback', { provider: session.hops?.find(hop => hop.privateHop)?.privateHop?.provider || t('routed.privateProvider') })
              : t('routed.nonCustodial', { bridge: session?.bridgeTicker || 'BTC' })}
          </CredenzaDescription>
        </CredenzaHeader>

        <div className="space-y-3 overflow-y-auto px-4 pb-6 md:px-6">
          {session && <p className="text-txt-high-contrast text-sm font-semibold">{sessionPathLabel(session)}</p>}

          {(!session || session.step === 'setup') && (
            <div className="space-y-3">
              <label className="block space-y-1">
                <span className="text-txt-label-small text-xs font-semibold">{t('routed.bridgeAddress', { ticker: session?.bridgeTicker || 'BTC' })}</span>
                <Input value={intermediates[0] || ''} onChange={event => setIntermediates(current => [event.target.value, ...current.slice(1)])} autoComplete="off" spellCheck={false} />
                {problems.intermediate && intermediates[0] && (
                  <span className="text-lucian text-xs">{addressProblemMessage(problems.intermediate, session?.bridgeTicker || 'BTC')}</span>
                )}
              </label>
              {extraAssets.map((asset, index) => {
                const problem = validateRoutedAddress(intermediates[index + 1] || '', asset)
                return (
                  <label key={asset} className="block space-y-1">
                    <span className="text-txt-label-small text-xs font-semibold">{t('routed.secondBridgeAddress', { ticker: asset.split('.')[1] || asset })}</span>
                    <Input
                      value={intermediates[index + 1] || ''}
                      onChange={event =>
                        setIntermediates(current => {
                          const next = [...current]
                          next[index + 1] = event.target.value
                          return next
                        })
                      }
                      autoComplete="off"
                      spellCheck={false}
                    />
                    {problem && intermediates[index + 1] && (
                      <span className="text-lucian text-xs">{addressProblemMessage(problem, asset.split('.')[1] || asset)}</span>
                    )}
                  </label>
                )
              })}
              <label className="block space-y-1">
                <span className="text-txt-label-small text-xs font-semibold">{t('routed.destinationAddress', { ticker: session?.buyTicker || assetTo?.ticker || '' })}</span>
                <Input value={destination} onChange={event => setDestination(event.target.value)} autoComplete="off" spellCheck={false} />
                {problems.destination && destination && (
                  <span className="text-lucian text-xs">{addressProblemMessage(problems.destination, session?.buyTicker || '')}</span>
                )}
              </label>
              <GenericButton
                colorType="3"
                size="large"
                className="w-full disabled:opacity-50"
                disabled={!session || !!problems.intermediate || !!problems.destination || !intermediates[0]?.trim() || !destination.trim()}
                onClick={startSetup}
              >
                {t('routed.startStep1')}
              </GenericButton>
            </div>
          )}

          {(session?.step === 'hop1' || session?.step === 'hop2' || session?.step === 'hop3') && hopNumber && (
            <div className="space-y-3">
              {hopNumber > 1 && (
                <label className="block space-y-1">
                  <span className="text-txt-label-small text-xs font-semibold">{t('routed.hop2Amount', { ticker: hopTicker(session, hopNumber - 1) })}</span>
                  <Input value={hopAmount} onChange={event => setHopAmount(event.target.value)} inputMode="decimal" />
                  <GenericButton colorType="1" size="medium" className="w-full" disabled={busy} onClick={() => session && void prepareHop(session, hopNumber)}>
                    {t('routed.refreshHop2')}
                  </GenericButton>
                </label>
              )}
              {busy && (
                <p className="text-txt-label-small flex items-center gap-2 text-sm">
                  <LoaderCircle className="size-4 animate-spin" />
                  {t('button.quoting')}
                </p>
              )}
              {hopQuote && (
                <div className="space-y-3 rounded-xl border p-3">
                  <p className="text-txt-high-contrast text-sm font-semibold">
                    {hopQuote.privateHop ? hopQuote.privateHop.provider : protocolLabel(session.hopProtocols?.[hopNumber - 1] || 'thor')} · {hopQuote.sellAmount} → {hopQuote.expectedBuyAmount}
                  </p>
                  {hopQuote.privateHop && (
                    <p className="text-txt-label-small text-xs leading-relaxed">{t('routed.privateHopNote', { provider: hopQuote.privateHop.provider })}</p>
                  )}
                  {hopQuote.inboundAddress && <CopyRow label={t('routed.depositAddress')} value={hopQuote.inboundAddress} />}
                  {hopQuote.memo && <CopyRow label={t('instant.memoRequired')} value={hopQuote.memo} />}
                  <CopyRow label={t('routed.sendAmount')} value={`${hopQuote.sellAmount} ${hopTicker(session, hopNumber - 1)}`} />
                  {qr && hopQuote.inboundAddress && (
                    <div className="mx-auto size-50 overflow-hidden rounded-4xl bg-white p-3">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={qr} alt={t('instant.qrCodeAlt')} className="h-full w-full" width={200} height={200} />
                    </div>
                  )}
                  {session.step === 'hop1' && !sellAccount && session.hop1Protocol !== 'private' && (
                    <GenericButton colorType="1" size="medium" className="w-full" onClick={() => assetFrom && void openConnectDialog(openDialog, assetFrom.chain)}>
                      {t('button.connectWallet', { chain: chainLabel(assetFrom?.chain || Chain.THORChain) })}
                    </GenericButton>
                  )}
                  <GenericButton colorType="3" size="large" className="w-full" disabled={busy} onClick={() => void executeHop(hopNumber)}>
                    {sdkRoute && hopNumber === 1 && sellAccount ? t('confirm.button') : hopQuote.privateHop && !hopQuote.inboundAddress ? t('routed.showDeposit') : t('routed.sentDeposit')}
                  </GenericButton>
                </div>
              )}
            </div>
          )}

          {(session?.step === 'hop1-tracking' || session?.step === 'hop2-tracking' || session?.step === 'hop3-tracking') && hopNumber && (
            <div className="space-y-3">
              <p className="text-txt-label-small text-sm leading-relaxed">
                {hopNumber >= hopCount ? t('routed.trackingHop2', { ticker: session.buyTicker }) : t('routed.trackingHop1', { ticker: hopTicker(session, hopNumber) })}
              </p>
              {hopTx?.hash && <CopyRow label={t('routed.txHash')} value={hopTx.hash} />}
              {hopQuote?.inboundAddress && session.hopProtocols?.[hopNumber - 1] === 'private' && (
                <CopyRow label={t('routed.depositAddress')} value={hopQuote.inboundAddress} />
              )}
              <p className="text-txt-high-contrast text-sm font-semibold">{hopTx?.status || 'pending'}</p>
              {hopNumber < hopCount && (
                <GenericButton colorType="3" size="large" className="w-full" onClick={continueHop}>
                  {t('routed.continueStep2')}
                </GenericButton>
              )}
            </div>
          )}

          {session?.step === 'done' && (
            <div className="space-y-3">
              <p className="text-txt-label-small text-sm leading-relaxed">{t('routed.doneBody', { ticker: session.buyTicker })}</p>
              <GenericButton
                colorType="3"
                size="large"
                className="w-full"
                onClick={() => {
                  clearRoutedSession()
                  notifySession()
                  onOpenChange(false)
                }}
              >
                {t('routed.doneAction')}
              </GenericButton>
            </div>
          )}

          {error && <SwapError error={error} />}
        </div>
      </CredenzaContent>
    </Credenza>
  )
}

function CopyRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="space-y-1">
      <p className="text-txt-label-small text-xs font-semibold">{label}</p>
      <div className="flex items-start gap-2">
        <p className="text-txt-high-contrast min-w-0 flex-1 text-sm font-semibold break-all">{value}</p>
        <CopyButton text={value} />
      </div>
    </div>
  )
}
