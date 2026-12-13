import { formatBlockPace } from '@/lib/block-time'
import type { Diagnosis, RescueView } from '@/lib/rescue/types'

// English reading of a diagnosis. The sentences quote only fields the
// diagnosis carried. A missing timer stays missing.

const NOTICES = [
  'Anyone who asks for your seed phrase or private key is a scammer. This page never asks for either. Do not type them here.',
  'This page only reads the public THORChain record. It does not hold funds, it does not move funds, and it does not charge a fee.'
]

function chainName(chain?: string): string {
  if (!chain) return 'the chain'
  const names: Record<string, string> = {
    BTC: 'Bitcoin',
    ETH: 'Ethereum',
    LTC: 'Litecoin',
    BCH: 'Bitcoin Cash',
    DOGE: 'Dogecoin',
    AVAX: 'Avalanche',
    BSC: 'BNB Chain',
    BASE: 'Base',
    THOR: 'THORChain',
    GAIA: 'Cosmos',
    TRON: 'Tron',
    SOL: 'Solana',
    XRP: 'XRP Ledger',
    DASH: 'Dash',
    ZEC: 'Zcash'
  }
  return names[chain.toUpperCase()] ?? chain
}

function duration(seconds?: number): string | undefined {
  if (!seconds || seconds <= 0) return undefined
  if (seconds < 90) return `${Math.round(seconds)} seconds`
  const minutes = Math.round(seconds / 60)
  if (minutes < 90) return `${minutes} minutes`
  const hours = Math.round(minutes / 60)
  if (hours < 48) return `${hours} hours`
  return `${Math.round(hours / 24)} days`
}

function amount(diagnosis: Diagnosis): string {
  if (diagnosis.amount && diagnosis.ticker) return `${diagnosis.amount} ${diagnosis.ticker}`
  if (diagnosis.amount && diagnosis.asset) return `${diagnosis.amount} ${diagnosis.asset}`
  if (diagnosis.ticker) return diagnosis.ticker
  return 'the deposit'
}

function where(diagnosis: Diagnosis): string {
  return diagnosis.refundAddress || diagnosis.fromAddress || 'the address that sent the deposit'
}

function utxoStep(diagnosis: Diagnosis): string | undefined {
  if (!diagnosis.utxo) return undefined
  const addr = diagnosis.fromAddress ? ` (${diagnosis.fromAddress})` : ''
  return `On ${chainName(diagnosis.chain)}, the refund goes to the address you spent from${addr}. A change output on the sending transaction is a different payment. Look for a new incoming transaction to that spending address.`
}

function exchangeStep(diagnosis: Diagnosis): string | undefined {
  if (diagnosis.sentFromExchange || diagnosis.caseId === 'cex_refund') return undefined
  return 'If you sent this from an exchange, that refund lands on the exchange’s address. Check the exchange box and copy the support message. The exchange is the one that can credit your account.'
}

function pendingRefund(diagnosis: Diagnosis): string | undefined {
  if (!diagnosis.refundPending) return undefined
  return 'The refund is decided in the THORChain record, and the outbound transaction is not published yet. There is no refund hash to open until the network signs it. This page cannot see a signing time for it.'
}

function template(diagnosis: Diagnosis): { subject: string; body: string } {
  const lines = [
    'Please credit a refund that returned to your wallet.',
    '',
    'I sent a deposit from my account. THORChain refunded it to the sending address, which belongs to you.',
    '',
    `Inbound transaction: ${diagnosis.hash ?? '(paste the hash)'}`,
    diagnosis.evidence.find(link => link.label === 'Inbound transaction')?.href
      ? `Inbound explorer: ${diagnosis.evidence.find(link => link.label === 'Inbound transaction')?.href}`
      : '',
    diagnosis.refundHash ? `Refund transaction: ${diagnosis.refundHash}` : 'Refund transaction: not published yet. Please watch the sending address for the incoming transfer.',
    diagnosis.evidence.find(link => link.label === 'Refund transaction')?.href
      ? `Refund explorer: ${diagnosis.evidence.find(link => link.label === 'Refund transaction')?.href}`
      : '',
    `Refunded to: ${where(diagnosis)}`,
    `Amount: ${amount(diagnosis)}`,
    `Chain: ${chainName(diagnosis.chain)}`,
    diagnosis.reason ? `Network reason: ${diagnosis.reason}` : '',
    '',
    'Please credit this refund to my account. I can confirm the withdrawal in my account history. I will not send a seed phrase or a private key.'
  ]
  return { subject: 'Please credit a THORChain refund that returned to your wallet', body: lines.filter(line => line !== '').join('\n') }
}

function checks(diagnosis: Diagnosis): string[] {
  const items = [
    'Confirm the hash is the inbound transaction, 64 hex characters, from your wallet or the source-chain explorer.',
    diagnosis.currentInbound
      ? `The inbound address THORChain is publishing for ${chainName(diagnosis.chain)} right now is ${diagnosis.currentInbound}.`
      : 'Compare the address you sent to with the inbound address from THORChain’s inbound_addresses. Vault addresses rotate.',
    diagnosis.dust
      ? `The published dust threshold for ${chainName(diagnosis.chain)} is ${diagnosis.dust} ${diagnosis.ticker ?? ''}`.trim() + '.'
      : 'Compare the amount with the chain’s dust threshold. A deposit under that threshold is not observed and is not refunded.',
    diagnosis.outboundFee
      ? `The published outbound fee for ${chainName(diagnosis.chain)} is ${diagnosis.outboundFee} ${diagnosis.ticker ?? ''}`.trim() + '. A native swap smaller than that fee cannot pay for the outbound.'
      : 'A swap that cannot cover the outbound fee is refunded when the network sees it.',
    'A swap memo looks like =:ASSET:YOUR_ADDRESS. An empty memo, or a memo with no destination, is refunded to the sending address when the network can do that.',
    diagnosis.evm
      ? `On ${chainName(diagnosis.chain)}, a token has to be deposited by calling the router${diagnosis.router ? ` (${diagnosis.router})` : ''}. A plain transfer to the vault or the router is not a swap.`
      : 'On Ethereum, BNB Chain, Avalanche, and Base, tokens go through the router contract’s deposit call.',
    'If the deposit came from an exchange, a refund returns to the exchange. Ask the exchange to credit it. Do not pay a stranger who offers to recover it.',
    'If none of these match what you sent, this page cannot tell where the funds are.'
  ]
  return items
}

function tone(caseId: Diagnosis['caseId']): RescueView['tone'] {
  if (caseId === 'complete') return 'ok'
  if (caseId === 'unknown' || caseId === 'refused') return 'unknown'
  if (caseId === 'below_dust' || caseId === 'expired_vault' || caseId === 'unsupported_asset') return 'bad'
  if (
    caseId === 'not_observed' ||
    caseId === 'awaiting_confirmations' ||
    caseId === 'streaming' ||
    caseId === 'in_progress' ||
    caseId === 'outbound_delayed' ||
    caseId === 'outbound_queued'
  )
    return 'wait'
  return 'warn'
}

export function refusedRescueView(): RescueView {
  return {
    caseId: 'refused',
    tone: 'unknown',
    title: 'Do not send a seed phrase or a private key',
    paragraphs: [
      'That input looks like a seed phrase or a private key. It was not looked up, and it was not stored.',
      'This page never wants that secret. A person who asks you for it is a scammer. If you already shared a seed phrase, move the funds to a new wallet you control.'
    ],
    steps: ['Close the field you pasted into.', 'Do not send the same words to a support chat, a form, or a stranger.'],
    checks: [],
    evidence: [],
    notices: NOTICES
  }
}

export function explainRescue(diagnosis: Diagnosis): RescueView {
  if (diagnosis.caseId === 'refused') return refusedRescueView()
  const name = chainName(diagnosis.chain)
  const outName = chainName(diagnosis.outboundChain ?? diagnosis.chain)
  const wait = duration(diagnosis.etaSeconds)
  const reason = diagnosis.reason ? `THORChain’s reason: ${diagnosis.reason}` : undefined
  const paragraphs: string[] = []
  const steps: string[] = []
  let eta: string | undefined

  switch (diagnosis.caseId) {
    case 'complete':
      paragraphs.push(`This swap finished. ${amount(diagnosis)} was observed, and the outbound transaction is on-chain.`)
      steps.push('Open the outbound transaction and confirm it has the confirmations your wallet needs.')
      steps.push('Nothing on this page moves funds. The outbound is the delivery.')
      break
    case 'not_observed':
      paragraphs.push('THORChain has not observed this hash. The status endpoint answered, and the observation stage has not started.')
      paragraphs.push('A new deposit often shows up after the first confirmation on the source chain. That is a typical wait, not a deadline. This record has no timer, because the network has not seen the transaction.')
      steps.push('If you sent it in the last few minutes, wait for the source chain’s first confirmation, then look the hash up again.')
      steps.push('If it is older than that, use the checks below. An unobserved hash can be a dust amount, a retired vault, a missing memo, or a token that skipped the router.')
      break
    case 'awaiting_confirmations':
      paragraphs.push(`${name} has been observed. THORChain is still counting confirmations.`)
      if (wait) {
        eta = `THORChain reports about ${wait} of confirmations left. The timer follows ${name}, so a slow block makes it longer.`
        steps.push('Wait for that confirmation window. Sending the deposit again creates a second swap.')
      } else {
        steps.push('The confirmation stage is open, and THORChain did not include a remaining-seconds figure. Wait for the source chain, then look the hash up again.')
      }
      break
    case 'below_dust':
      paragraphs.push(
        diagnosis.dust
          ? `${amount(diagnosis)} is below the dust threshold THORChain publishes for ${name} (${diagnosis.dust} ${diagnosis.ticker ?? ''}).`.replace(/\s+\./, '.')
          : `THORChain reports this deposit as dust. ${reason ?? ''}`.trim()
      )
      paragraphs.push('An amount under the dust threshold is not observed. The network does not swap it and does not create a refund transaction. The coins are on the address you sent them to.')
      steps.push('Do not send a second dust amount to the same address.')
      steps.push('This page cannot return them. A later deposit has to clear both the dust threshold and the outbound fee.')
      break
    case 'below_minimum':
      paragraphs.push(
        diagnosis.outboundFee
          ? `${amount(diagnosis)} is under the outbound fee ${name} is charging now (${diagnosis.outboundFee} ${diagnosis.ticker ?? ''}).`.replace(/\s+\./, '.')
          : `The amount cannot cover the outbound fee. ${reason ?? ''}`.trim()
      )
      paragraphs.push('THORChain refunds a swap that cannot pay the outbound, back to the sending address, when it has observed the deposit. The fee still comes out of that refund.')
      steps.push(...[pendingRefund(diagnosis), utxoStep(diagnosis), exchangeStep(diagnosis)].filter((item): item is string => Boolean(item)))
      steps.push('The next amount has to clear the outbound fee as well as the dust threshold. Both numbers move with the chain.')
      break
    case 'memo_missing':
      paragraphs.push('This deposit has no swap memo. A swap memo starts with =: and names the asset you want plus the address that should receive it.')
      paragraphs.push('When THORChain sees a deposit with an empty memo, it refunds to the sending address if it can, minus the network fee. It does not guess a destination.')
      if (reason) paragraphs.push(reason)
      steps.push(...[pendingRefund(diagnosis), utxoStep(diagnosis), exchangeStep(diagnosis)].filter((item): item is string => Boolean(item)))
      steps.push('The next send needs the memo from a fresh quote. A quote’s deposit address and memo expire together.')
      break
    case 'memo_invalid':
      paragraphs.push(
        diagnosis.memo
          ? `The memo “${diagnosis.memo}” is not a complete swap memo. The shape is =:ASSET:DESTINATION, with an optional minimum after the destination.`
          : 'The memo on this deposit is not a usable swap memo.'
      )
      if (reason) paragraphs.push(reason)
      paragraphs.push('THORChain refunds an invalid memo to the sending address when it can. The destination inside a broken memo is not used.')
      steps.push(...[pendingRefund(diagnosis), utxoStep(diagnosis), exchangeStep(diagnosis)].filter((item): item is string => Boolean(item)))
      break
    case 'price_limit_refund':
      paragraphs.push('The memo set a minimum output, the LIM number. The swap would have paid less than that minimum, so THORChain refunded it.')
      if (reason) paragraphs.push(reason)
      paragraphs.push(`The refund goes to ${where(diagnosis)}, the address that sent the deposit. It does not go to the destination in the memo.`)
      steps.push(...[pendingRefund(diagnosis), utxoStep(diagnosis), exchangeStep(diagnosis)].filter((item): item is string => Boolean(item)))
      steps.push('A higher LIM is a stricter minimum. Leaving it off, or using 0, accepts the quote the network can fill.')
      break
    case 'refunded':
      paragraphs.push(`THORChain refunded this swap to ${where(diagnosis)}.`)
      if (reason) paragraphs.push(reason)
      paragraphs.push('The refund returns to the address that created the inbound transaction.')
      steps.push(...[pendingRefund(diagnosis), utxoStep(diagnosis), exchangeStep(diagnosis)].filter((item): item is string => Boolean(item)))
      steps.push(diagnosis.refundHash ? 'Open the refund transaction below and confirm it on the source chain.' : 'Look the hash up again after the outbound is signed. The refund hash appears then.')
      break
    case 'chain_halted':
      paragraphs.push(`Trading on ${name} is paused. THORChain has not published a time when it resumes.`)
      paragraphs.push('A deposit the network has already observed usually waits, and is swapped or refunded after trading resumes. This page cannot move it or skip the halt.')
      steps.push('Wait. Sending a second deposit while the chain is paused stacks another swap behind the same halt.')
      steps.push('The network panel on /status shows which chains are paused. Come back to this hash after that chain is trading again.')
      break
    case 'signing_paused':
      paragraphs.push(`Outbound signing is paused on ${outName}. The outbound cannot be signed until signing resumes. THORChain has not published that time.`)
      if (diagnosis.blocksSinceScheduled && diagnosis.blocksSinceScheduled > 0) {
        paragraphs.push(
          `This outbound was scheduled ${diagnosis.blocksSinceScheduled} blocks ago and is still unsigned. That is how long it has already waited. It is not a forecast of how long is left.`
        )
      }
      if (diagnosis.refundPending || diagnosis.reason) {
        paragraphs.push(`A refund is in the record${diagnosis.reason ? ` (${diagnosis.reason})` : ''}, and it is waiting on the same signing pause.`)
      }
      steps.push('Wait for signing to resume. There is no action on your side that signs the outbound.')
      steps.push(...[utxoStep(diagnosis), exchangeStep(diagnosis)].filter((item): item is string => Boolean(item)))
      break
    case 'outbound_queued':
      paragraphs.push(`The swap has an outbound on ${outName} that is not signed yet.`)
      if (typeof diagnosis.queueDepth === 'number') {
        paragraphs.push(`THORChain’s outbound queue has ${diagnosis.queueDepth} item${diagnosis.queueDepth === 1 ? '' : 's'}. The network does not publish a per-transaction clock for that queue, so this page will not invent a completion time.`)
      } else {
        paragraphs.push('THORChain does not publish a per-transaction clock for the outbound queue. This page will not invent one.')
      }
      if (diagnosis.scheduledHeight) paragraphs.push(`The record schedules it at THORChain block ${diagnosis.scheduledHeight}.`)
      steps.push('Wait for the outbound transaction. A second deposit does not speed this one up.')
      steps.push('Look the same hash up again. When the outbound is signed, its hash shows up here.')
      break
    case 'outbound_delayed':
      paragraphs.push('THORChain holds large outbounds for a delay before it signs them. This outbound is inside that delay.')
      if (wait) eta = `THORChain reports about ${wait} left on the delay. When the delay reaches zero, the outbound still has to be signed and sent.`
      else paragraphs.push('The delay stage is open, and the record did not include a remaining time.')
      steps.push('Wait out the delay. It is a network control, not a stuck transaction you can cancel from here.')
      break
    case 'streaming': {
      const count = diagnosis.streamingCount ?? 0
      const quantity = diagnosis.streamingQuantity ?? 0
      const interval = diagnosis.streamingInterval ?? 0
      paragraphs.push(`This is a streaming swap. ${count} of ${quantity} sub-swaps have run.`)
      if (interval >= 1 && wait) {
        eta = `The remaining ${quantity - count} sub-swaps are spaced ${interval} block${interval === 1 ? '' : 's'} apart. At about ${formatBlockPace(diagnosis.blockTimeMs)} a block, that is about ${wait} if each one lands on time. THORChain does not promise that schedule.`
      } else if (interval === 0) {
        paragraphs.push('The stream interval in the record is 0, so this page will not turn it into a clock.')
      }
      const failed = diagnosis.failedSwapReasons?.filter(Boolean) ?? []
      if (failed.length) paragraphs.push(`A sub-swap failed along the way: ${failed[0]}. One failed sub-swap does not end the stream. The stream finishes when the quantity is done, or when the network refunds what is left.`)
      steps.push('Leave the stream running. A second deposit is a separate swap.')
      steps.push('If the whole stream later refunds, the refund goes to the sending address. Look this hash up again to see that.')
      break
    }
    case 'expired_vault':
      paragraphs.push(`The address ${diagnosis.destination ?? 'you sent to'} is on an inactive THORChain vault. Inactive vaults are no longer watched, so a deposit sent there after retirement is not picked up as a swap.`)
      if (diagnosis.currentInbound) paragraphs.push(`The inbound address published for ${name} right now is ${diagnosis.currentInbound}.`)
      paragraphs.push('This page cannot pull coins off a retired vault. Node operators are not obliged to sweep one, and this site cannot ask them to.')
      steps.push('Do not send another payment to that address.')
      steps.push('If an exchange sent it, ask the exchange, using the hash and the address. If you sent it from your own wallet, the coins are at that vault address.')
      break
    case 'cex_refund':
      paragraphs.push(`You sent this from an exchange. The refund goes to ${where(diagnosis)}, which is the exchange’s sending address, not a wallet you control.`)
      if (reason) paragraphs.push(reason)
      paragraphs.push('The exchange has to credit your account. This page cannot credit it, and nobody else can do it for a fee.')
      steps.push(...[pendingRefund(diagnosis), utxoStep(diagnosis)].filter((item): item is string => Boolean(item)))
      steps.push('Copy the message below into the exchange’s support form. Send the hashes and the refund address. Do not send a seed phrase or a private key, and do not pay someone who says they can recover the coins.')
      break
    case 'router_edge':
      if (diagnosis.routerProblem === 'reverted') {
        paragraphs.push(`You marked this ${name} transaction as failed or reverted. A reverted router deposit does not move the tokens: they stay in the sending wallet.`)
        paragraphs.push('Confirm that status on the source-chain explorer. A failed transaction has no THORChain swap to finish.')
        steps.push('Open the hash on the explorer and read the status. Failed or reverted means the tokens did not leave.')
        steps.push('If you still want the swap, take a new quote. The old deposit address and the old expiry should not be reused.')
      } else if (diagnosis.routerProblem === 'plain_to_router') {
        paragraphs.push(`That address is the ${name} router${diagnosis.router ? ` (${diagnosis.router})` : ''}. A plain transfer to the router does not call deposit(), so THORChain does not see a swap.`)
        paragraphs.push('If the explorer shows the transaction failed, the tokens are still in the sending wallet. If a plain transfer succeeded, the tokens are on the router. This page cannot send them back.')
        steps.push('Check the explorer status before you send anything else.')
        steps.push('A token swap on this chain has to be the router’s deposit call, with the current vault and a fresh memo.')
      } else if (diagnosis.routerProblem === 'old_router') {
        paragraphs.push(`That router is not the router ${name} is publishing now${diagnosis.router ? ` (${diagnosis.router})` : ''}. A deposit aimed at an old router can miss the current vault.`)
        paragraphs.push('If the transaction reverted, the tokens are still in the sending wallet. If it succeeded, this page cannot move them.')
        steps.push('Read the explorer status for the hash.')
        steps.push('Use the router from a fresh quote for the next attempt.')
      } else {
        paragraphs.push(`On ${name}, a token has to be deposited through the router contract. A transfer straight to the vault address${diagnosis.currentInbound ? ` (${diagnosis.currentInbound})` : ''} is not a swap.`)
        if (diagnosis.router) paragraphs.push(`The router published for this chain is ${diagnosis.router}.`)
        paragraphs.push('If the tokens already moved in a plain transfer, this page cannot return them. If the transaction reverted, they are still in the sending wallet.')
        steps.push('Open the explorer transaction and see whether it was a deposit() call, a plain transfer, or a revert.')
        steps.push('Do not repeat a plain transfer. A wallet’s swap flow calls the router for you.')
      }
      if (reason && diagnosis.routerProblem !== 'reverted') paragraphs.push(reason)
      break
    case 'unsupported_asset':
      paragraphs.push(reason ?? `${diagnosis.asset ?? 'That asset'} is not an available THORChain pool.`)
      paragraphs.push('An asset with no available pool is not swapped. When the network observes it, the refund goes to the sending address. When it does not observe it, there is no refund transaction.')
      steps.push(...[pendingRefund(diagnosis), utxoStep(diagnosis), exchangeStep(diagnosis)].filter((item): item is string => Boolean(item)))
      steps.push('Check the asset against the pool list before sending again. A staged or paused pool is not an available swap.')
      break
    case 'in_progress':
      paragraphs.push('THORChain has the deposit. The record does not show a refund, a finished outbound, a halt, or one of the other stalls this page knows how to name.')
      paragraphs.push('There is no extra timer in the record beyond the stages the tracker draws.')
      steps.push('Open the live tracker for this hash and leave it. The stages move from observation to the outbound.')
      steps.push('Come back here if it later shows a refund, a pause, or an outbound that does not arrive.')
      break
    case 'unknown':
      if (diagnosis.sourcesDown) {
        paragraphs.push('THORChain or Midgard did not answer. This is not a reading of the swap, and it is not a claim that the funds are stuck.')
        steps.push('Try the same hash again in a moment.')
      } else {
        paragraphs.push('The public record is not enough to say what happened.')
        paragraphs.push('What follows is a list of things to check. It is not a diagnosis.')
      }
      steps.push('Use the checks below. If your case is not on that list, this page cannot tell you where the funds are.')
      break
    default:
      paragraphs.push('The public record is not enough to say what happened.')
      break
  }

  const showTemplate = diagnosis.caseId === 'cex_refund' || (diagnosis.sentFromExchange && (diagnosis.refundPending || diagnosis.refundHash || diagnosis.caseId === 'refunded'))
  return {
    caseId: diagnosis.caseId,
    tone: tone(diagnosis.caseId),
    title: titleFor(diagnosis.caseId),
    paragraphs,
    eta,
    steps,
    checks: diagnosis.caseId === 'unknown' || diagnosis.caseId === 'not_observed' ? checks(diagnosis) : [],
    evidence: diagnosis.evidence,
    template: showTemplate ? template(diagnosis) : undefined,
    notices: NOTICES
  }
}

function titleFor(caseId: Diagnosis['caseId']): string {
  const titles: Record<Diagnosis['caseId'], string> = {
    complete: 'This swap finished',
    not_observed: 'Not observed yet',
    awaiting_confirmations: 'Waiting for confirmations',
    below_dust: 'Below the dust threshold',
    below_minimum: 'Below the outbound fee',
    memo_missing: 'No swap memo',
    memo_invalid: 'Memo cannot be used',
    price_limit_refund: 'Price limit refund',
    refunded: 'Refunded to the sender',
    chain_halted: 'Chain trading is paused',
    signing_paused: 'Outbound signing is paused',
    outbound_queued: 'Outbound is queued',
    outbound_delayed: 'Outbound delay is running',
    streaming: 'Streaming swap still running',
    expired_vault: 'Retired vault address',
    cex_refund: 'Refund went to the exchange',
    router_edge: 'Router deposit needs a look',
    unsupported_asset: 'Asset is not an available pool',
    in_progress: 'Swap still in progress',
    unknown: 'Cannot tell from this record',
    refused: 'Do not send a seed phrase or a private key'
  }
  return titles[caseId]
}
