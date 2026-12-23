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
import { addressProblemMessage, validateRoutedAddresses } from '@/lib/routed-address'
import {
  advanceRoutedSession,
  clearRoutedSession,
  loadRoutedSession,
  saveRoutedSession,
  sessionFromQuote,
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
    decimals: identifier.toUpperCase() === 'MAYA.CACAO' ? 10 : 8,
    identifier,
    ticker: fallbackTicker,
    providers: []
  }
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
  const [intermediate, setIntermediate] = useState('')
  const [destination, setDestination] = useState('')
  const [hop2Amount, setHop2Amount] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<Error | undefined>()
  const [hopQuote, setHopQuote] = useState<HopQuote | undefined>()
  const [sdkRoute, setSdkRoute] = useState<QuoteResponseRoute | undefined>()
  const [qr, setQr] = useState<string | undefined>()

  const hop1Tx = useTransaction(session?.hop1TxUid)
  const hop2Tx = useTransaction(session?.hop2TxUid)

  useEffect(() => {
    if (!isOpen) return
    const stored = resume ? loadRoutedSession() : undefined
    if (stored) {
      setSession(stored)
      setIntermediate(stored.intermediateAddress)
      setDestination(stored.destinationAddress)
      setHop2Amount(stored.hop2Amount)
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
    setHop2Amount(next.hop2Amount)
    const bridgeAccount = accounts.find(account => account.network === (quote.bridgeAsset.split('.')[0] as Chain))
    const destAccount = accounts.find(account => account.network === assetTo.chain)
    if (bridgeAccount) setIntermediate(bridgeAccount.address)
    if (destAccount) setDestination(destAccount.address)
  }, [isOpen, resume, quote, assetFrom, assetTo, accounts])

  useEffect(() => {
    if (!isOpen || !session) return
    if ((session.step === 'hop1' || session.step === 'hop2') && !hopQuote && !busy) {
      void prepareHop(session, session.step === 'hop1' ? 1 : 2)
    }
    // Resume should fetch a fresh hop quote; prepareHop is recreated each render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, session?.step, session?.id])

  useEffect(() => {
    if (!session) return
    if (session.step === 'hop1-tracking' && hop1Tx?.status === 'completed') {
      const received = hop1Tx.amountTo || session.hop1ExpectedOut
      const next = advanceRoutedSession(session, { step: 'hop2', hop2Amount: received, hop1Hash: hop1Tx.hash })
      setSession(next)
      setHop2Amount(received)
      persist(next)
    }
    if (session.step === 'hop2-tracking' && hop2Tx?.status === 'completed') {
      const next = advanceRoutedSession(session, { step: 'done', hop2Hash: hop2Tx.hash })
      setSession(next)
      persist(next)
    }
  }, [session, hop1Tx, hop2Tx])

  const problems = useMemo(() => {
    if (!session) return {}
    return validateRoutedAddresses({
      intermediateAddress: intermediate,
      destinationAddress: destination,
      bridgeAsset: session.bridgeAsset,
      buyAsset: session.buyAsset,
      hop2Protocol: session.hop2Protocol
    })
  }, [session, intermediate, destination])

  const sellAccount = accounts.find(account => account.network === assetFrom?.chain)
  const bridgeAccount = accounts.find(account => session && account.network === (session.bridgeAsset.split('.')[0] as Chain))

  const paintQr = async (text: string) => {
    const { toDataURL } = await import('qrcode')
    setQr(await toDataURL(text, { margin: 1, errorCorrectionLevel: 'M', width: 280 }))
  }

  const startSetup = () => {
    if (!session || problems.intermediate || problems.destination) return
    const next = advanceRoutedSession(session, {
      intermediateAddress: intermediate.trim(),
      destinationAddress: destination.trim(),
      step: 'hop1'
    })
    setSession(next)
    persist(next)
    void prepareHop(next, 1)
  }

  const prepareHop = async (current: RoutedSession, hop: 1 | 2) => {
    setBusy(true)
    setError(undefined)
    setHopQuote(undefined)
    setSdkRoute(undefined)
    setQr(undefined)
    try {
      const sellAsset = hop === 1 ? current.sellAsset : current.bridgeAsset
      const buyAsset = hop === 1 ? current.bridgeAsset : current.buyAsset
      const sellAmount = hop === 1 ? current.sellAmount : hop2SellAmount(hop2Amount, current.hop2Amount)
      const destinationAddress = hop === 1 ? current.intermediateAddress : current.destinationAddress
      const sellChain = sellAsset.split('.')[0]?.toUpperCase()
      const hop2Utxo = hop === 2 && (sellChain === 'BTC' || sellChain === 'LTC' || sellChain === 'BCH' || sellChain === 'DOGE')
      const refundAddress = hop === 1 ? sellAccount?.address : hop2Utxo ? undefined : current.intermediateAddress
      const sourceAddress = hop === 1 ? sellAccount?.address : bridgeAccount?.address
      const providers = providersForHop(hop === 1 ? current.hop1Protocol : current.hop2Protocol)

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
      if (hop === 2) {
        const next = advanceRoutedSession(current, { hop2Amount: sellAmount, expectedBuyAmount: quoted.expectedBuyAmount })
        setSession(next)
        persist(next)
      }
    } catch (err) {
      setError(err instanceof Error ? err : new Error(t('error.quoteFailed')))
    } finally {
      setBusy(false)
    }
  }

  const recordHop = (current: RoutedSession, hop: 1 | 2, hash: string | undefined, quoted: HopQuote) => {
    const uid = generateId()
    const from = asAsset(assets, hop === 1 ? current.sellAsset : current.bridgeAsset, hop === 1 ? current.sellTicker : current.bridgeTicker)
    const to = asAsset(assets, hop === 1 ? current.bridgeAsset : current.buyAsset, hop === 1 ? current.bridgeTicker : current.buyTicker)
    setTransaction({
      uid,
      provider: (quoted.providers[0] || (hop === 1 ? 'THORCHAIN' : 'MAYACHAIN')) as never,
      chainId: getChainConfig(from.chain).chainId,
      hash,
      timestamp: new Date(),
      estimatedTime: quoted.estimatedTime?.total,
      assetFrom: from,
      assetTo: to,
      amountFrom: quoted.sellAmount,
      amountTo: quoted.expectedBuyAmount,
      addressFrom: hop === 1 ? sellAccount?.address : current.intermediateAddress,
      addressTo: hop === 1 ? current.intermediateAddress : current.destinationAddress,
      addressDeposit: quoted.inboundAddress,
      status: hash ? 'pending' : 'not_started',
      qrCodeData: qr,
      depositMemo: quoted.memo,
      expiration: typeof quoted.expiration === 'number' ? quoted.expiration : undefined
    })
    const next = advanceRoutedSession(current, hop === 1 ? { hop1TxUid: uid, hop1Hash: hash, step: 'hop1-tracking' } : { hop2TxUid: uid, hop2Hash: hash, step: 'hop2-tracking' })
    setSession(next)
    persist(next)
  }

  const executeHop = async (hop: 1 | 2) => {
    if (!session || !hopQuote) return
    setBusy(true)
    setError(undefined)
    try {
      const account = hop === 1 ? sellAccount : bridgeAccount
      if (sdkRoute && account) {
        const uSwap = await loadUSwap()
        const hash = await uSwap.swap({ route: sdkRoute as never, feeOptionKey: FeeOption.Fast })
        recordHop(session, hop, hash, hopQuote)
        toast.success(t('toast.transactionSubmitted'))
        return
      }
      if (!hopQuote.inboundAddress && !hopQuote.memo) {
        throw new Error(t('routed.needWallet', { chain: chainLabel((hop === 1 ? assetFrom?.chain : session.bridgeAsset.split('.')[0]) as Chain) }))
      }
      recordHop(session, hop, undefined, hopQuote)
    } catch (err) {
      setError(new Error(readableError(err, t('toast.errorSubmitting'))))
    } finally {
      setBusy(false)
    }
  }

  const continueToHop2 = () => {
    if (!session) return
    const received = hop2SellAmount(hop1Tx?.amountTo, hop2Amount || session.hop1ExpectedOut)
    const next = advanceRoutedSession(session, { step: 'hop2', hop2Amount: received })
    setSession(next)
    setHop2Amount(received)
    persist(next)
    void prepareHop(next, 2)
  }

  const title =
    session?.step === 'done'
      ? t('routed.doneTitle')
      : session?.step === 'hop2' || session?.step === 'hop2-tracking'
        ? t('routed.step2Title')
        : session?.step === 'hop1' || session?.step === 'hop1-tracking'
          ? t('routed.step1Title')
          : t('routed.setupTitle')

  return (
    <Credenza open={isOpen} onOpenChange={onOpenChange}>
      <CredenzaContent className="flex h-auto max-h-5/6 flex-col md:max-w-xl">
        <CredenzaHeader>
          <CredenzaTitle>{title}</CredenzaTitle>
          <CredenzaDescription>{t('routed.nonCustodial', { bridge: session?.bridgeTicker || 'BTC' })}</CredenzaDescription>
        </CredenzaHeader>

        <div className="space-y-3 overflow-y-auto px-4 pb-6 md:px-6">
          {session && (
            <p className="text-txt-high-contrast text-sm font-semibold">
              {session.sellTicker} → {session.bridgeTicker} → {session.buyTicker}
            </p>
          )}

          {(!session || session.step === 'setup') && (
            <div className="space-y-3">
              <label className="block space-y-1">
                <span className="text-txt-label-small text-xs font-semibold">{t('routed.bridgeAddress', { ticker: session?.bridgeTicker || 'BTC' })}</span>
                <Input value={intermediate} onChange={event => setIntermediate(event.target.value)} autoComplete="off" spellCheck={false} />
                {problems.intermediate && intermediate && (
                  <span className="text-lucian text-xs">{addressProblemMessage(problems.intermediate, session?.bridgeTicker || 'BTC')}</span>
                )}
              </label>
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
                disabled={!session || !!problems.intermediate || !!problems.destination || !intermediate.trim() || !destination.trim()}
                onClick={startSetup}
              >
                {t('routed.startStep1')}
              </GenericButton>
            </div>
          )}

          {(session?.step === 'hop1' || session?.step === 'hop2') && (
            <div className="space-y-3">
              {session.step === 'hop2' && (
                <label className="block space-y-1">
                  <span className="text-txt-label-small text-xs font-semibold">{t('routed.hop2Amount', { ticker: session.bridgeTicker })}</span>
                  <Input value={hop2Amount} onChange={event => setHop2Amount(event.target.value)} inputMode="decimal" />
                  <GenericButton colorType="1" size="medium" className="w-full" disabled={busy} onClick={() => session && void prepareHop(session, 2)}>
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
                    {protocolLabel(session.step === 'hop1' ? session.hop1Protocol : session.hop2Protocol)} · {hopQuote.sellAmount} → {hopQuote.expectedBuyAmount}
                  </p>
                  {hopQuote.inboundAddress && (
                    <CopyRow label={t('routed.depositAddress')} value={hopQuote.inboundAddress} />
                  )}
                  {hopQuote.memo && <CopyRow label={t('instant.memoRequired')} value={hopQuote.memo} />}
                  <CopyRow label={t('routed.sendAmount')} value={`${hopQuote.sellAmount} ${session.step === 'hop1' ? session.sellTicker : session.bridgeTicker}`} />
                  {qr && hopQuote.inboundAddress && (
                    <div className="mx-auto size-50 overflow-hidden rounded-4xl bg-white p-3">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={qr} alt={t('instant.qrCodeAlt')} className="h-full w-full" width={200} height={200} />
                    </div>
                  )}
                  {!hopQuote.inboundAddress && hopQuote.memo && (
                    <p className="text-txt-label-small text-xs leading-relaxed">{t('routed.nativeDeposit')}</p>
                  )}
                  {session.step === 'hop1' && !sellAccount && (
                    <GenericButton
                      colorType="1"
                      size="medium"
                      className="w-full"
                      onClick={() => assetFrom && void openConnectDialog(openDialog, assetFrom.chain)}
                    >
                      {t('button.connectWallet', { chain: chainLabel(assetFrom?.chain || Chain.THORChain) })}
                    </GenericButton>
                  )}
                  {session.step === 'hop2' && !bridgeAccount && hopQuote.inboundAddress && (
                    <p className="text-txt-label-small text-xs leading-relaxed">{t('routed.manualHop2', { ticker: session.bridgeTicker })}</p>
                  )}
                  <GenericButton colorType="3" size="large" className="w-full" disabled={busy} onClick={() => void executeHop(session.step === 'hop1' ? 1 : 2)}>
                    {sdkRoute && ((session.step === 'hop1' && sellAccount) || (session.step === 'hop2' && bridgeAccount))
                      ? t('confirm.button')
                      : t('routed.sentDeposit')}
                  </GenericButton>
                </div>
              )}
            </div>
          )}

          {session?.step === 'hop1-tracking' && (
            <div className="space-y-3">
              <p className="text-txt-label-small text-sm leading-relaxed">{t('routed.trackingHop1', { ticker: session.bridgeTicker })}</p>
              {hop1Tx?.hash && <CopyRow label={t('routed.txHash')} value={hop1Tx.hash} />}
              <p className="text-txt-high-contrast text-sm font-semibold">{hop1Tx?.status || 'pending'}</p>
              <GenericButton colorType="3" size="large" className="w-full" onClick={continueToHop2}>
                {t('routed.continueStep2')}
              </GenericButton>
            </div>
          )}

          {session?.step === 'hop2-tracking' && (
            <div className="space-y-3">
              <p className="text-txt-label-small text-sm leading-relaxed">{t('routed.trackingHop2', { ticker: session.buyTicker })}</p>
              {hop2Tx?.hash && <CopyRow label={t('routed.txHash')} value={hop2Tx.hash} />}
              <p className="text-txt-high-contrast text-sm font-semibold">{hop2Tx?.status || 'pending'}</p>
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
