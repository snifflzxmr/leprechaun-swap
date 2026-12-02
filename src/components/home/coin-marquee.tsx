const coins: readonly { file: string; ticker: string }[] = [
  { file: 'btc', ticker: 'BTC' },
  { file: 'eth', ticker: 'ETH' },
  { file: 'sol', ticker: 'SOL' },
  { file: 'ltc', ticker: 'LTC' },
  { file: 'doge', ticker: 'DOGE' },
  { file: 'bch', ticker: 'BCH' },
  { file: 'xrp', ticker: 'XRP' },
  { file: 'avax', ticker: 'AVAX' },
  { file: 'ada', ticker: 'ADA' },
  { file: 'gaia', ticker: 'ATOM' },
  { file: 'tron', ticker: 'TRX' },
  { file: 'near', ticker: 'NEAR' },
  { file: 'op', ticker: 'OP' },
  { file: 'arb', ticker: 'ARB' },
  { file: 'dash', ticker: 'DASH' },
  { file: 'zec', ticker: 'ZEC' }
]

function CoinRow({ hidden }: { hidden?: boolean }) {
  return (
    <ul className="marquee-copy flex items-center gap-6 pr-6" aria-hidden={hidden || undefined}>
      {coins.map(coin => (
        <li key={`${hidden ? 'b' : 'a'}-${coin.ticker}`} className="flex items-center gap-2">
          <img src={`/networks/${coin.file}.svg`} alt="" width={28} height={28} className="size-7 rounded-full" />
          <span className="text-sm font-semibold tracking-wide text-[var(--txt-high-contrast)]">{coin.ticker}</span>
        </li>
      ))}
    </ul>
  )
}

export function CoinMarquee() {
  return (
    <div className="marquee py-2" aria-hidden="true">
      <div className="marquee-track items-center">
        <CoinRow />
        <CoinRow hidden />
      </div>
    </div>
  )
}
