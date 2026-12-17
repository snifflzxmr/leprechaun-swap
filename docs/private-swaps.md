# Private swaps (kyc.rip)

The third tab on the same swap card. A private swap is not a THORChain or Maya swap. It is an opt-in route through a third-party instant exchange that [kyc.rip](https://kyc.rip) rates as no-KYC and no-logs. The exchange holds the coins for the few minutes of the swap. The rating is not a guarantee. The provider name is read from the quote. It is not hardcoded.

XMR is on this tab. kyc.rip lists it as ticker `xmr` on network `Mainnet`. It can be the source or the destination, paired with the other private assets. The payout address must be a mainnet standard address (4…), a subaddress (8…), or an integrated address. Selling XMR is not signed in a wallet: the deposit screen shows the exchange address and a `monero:` QR that includes the amount.

Native ZANO is on this tab too. kyc.rip lists it as ticker `zano` on network `Mainnet`. It can be the source or the destination. THORChain does not list ZANO, so it is not on the Swap or Limit tabs. A payout or refund address must be a mainnet standard address (Zx), an integrated address (iZ), or an auxiliary address (aZx or aiZ). Zano uses 12 decimal places. Selling ZANO is not signed in a wallet: the deposit screen shows the exchange address, a `zano:` link in the QR, and any payment id the exchange returns. A pair with no no-KYC, no-log route fails with that message. Pairs are not hidden.

Native TON stays out of this catalogue. kyc.rip lists ticker `ton` and ticker `gram` (native `ton` on `Mainnet`, `gram` on `TON`, and the Ethereum and BSC wrappers). None of those listings has a no-KYC, no-log route, so the catalogue skips every `ton` and `gram` row and the picker has no `TON.TON`. THORChain and Maya have no TON pool, so the Swap and Limit tabs have no TON asset either.

Monero on THORChain, when the server flag allows it, stays a separate native route. The Private tab does not use that pool, and a quote here does not mean the pool is open.

## Where the pieces live

```
PRIVATE tab ──quote──▶ POST /api/private/estimate ──▶ GET https://api.kyc.rip/v2/exchange/estimate?kyc=A&log=A
            ──order──▶ POST /api/private/order    ──▶ POST https://api.kyc.rip/v2/exchange/create
            ──track──▶ POST /api/private/status   ──▶ GET  https://api.kyc.rip/v2/exchange/status/:id
```

The browser never calls kyc.rip. `KYCRIP_API_KEY`, when set, is read only on the server and sent as `X-Api-Key`. When it is unset, the same calls run with no key. Routes whose `kyc` or `log_policy` is not `A` are dropped. Addresses and trade ids are not stored on the server. The tracking secret stays in the browser with the order.

- **This app** — `isPrivateSwap` in `src/store/limit-swap-store.ts`, `AppConfig.privateProvider` (`KYCRIP`), `useModeAssets` in `src/hooks/use-assets.ts` (`PRIVATE_SWAP_CHAINS`), `useQuote` / `getQuotes`, and the private branches of the same recipient, confirm, deposit, and history components the native swap uses.
- **Wallet deposit** — a connected wallet pays the deposit with a normal transfer. There is no separate swap plugin for the private tab.

## The flow

1. **Quote** — `useQuote` asks this site for an estimate. The card shows the amount, the time, the provider name, and the no-KYC / no-logs ratings.
2. **Addresses** — `SwapRecipient` asks for the receiving address. A refund address is asked for when the exchange requires one, and the connected wallet is passed as the refund address when there is one.
3. **Order** — confirming books the trade with the engine and provider from that quote (`X-NKIP01: 1`). The deposit address is shown only after status returns it. The same confirm dialog and deposit screen as a memoless swap are used. A connected wallet signs a transfer to that address, except when the asset sold is XMR or ZANO: nothing on this site signs those. The deposit screen shows the address and a `monero:` or `zano:` QR with the amount. A deposit payment id stays on the screen until the exchange confirms the deposit.
4. **Tracking** — history stores the trade id, engine, and tracking secret on this device and polls `/api/private/status`. `/status` and `/nojs/status` look up a private order id the same way.
