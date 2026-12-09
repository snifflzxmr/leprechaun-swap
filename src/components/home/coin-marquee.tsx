import { marqueeCoins, XMR_SOON_LABEL, XMR_SOON_NOTE, type MarqueeCoin } from '@/lib/coin-marquee'
import { xmrSwapsLive } from '@/lib/xmr-availability'

function CoinItem({ coin }: { coin: MarqueeCoin }) {
  if (coin.soon) {
    return (
      <li className="marquee-coin is-soon">
        {/* Status only. A click does not select XMR or request a quote. */}
        <a className="marquee-coin-body" href="/monero" title={XMR_SOON_NOTE} aria-label={`${XMR_SOON_LABEL}. ${XMR_SOON_NOTE}. Launch status.`}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={coin.src} alt="" width={28} height={28} className="size-7 rounded-full" />
          <span className="marquee-ticker">{coin.ticker}</span>
          <span className="marquee-soon">Soon</span>
        </a>
      </li>
    )
  }

  return (
    <li className="marquee-coin">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={coin.src} alt="" width={28} height={28} className="size-7 rounded-full" />
      <span className="marquee-ticker">{coin.ticker}</span>
    </li>
  )
}

function CoinRow({ coins, hidden }: { coins: MarqueeCoin[]; hidden?: boolean }) {
  return (
    <ul className="marquee-copy flex items-center gap-6 pr-6" aria-hidden={hidden || undefined}>
      {coins.map(coin => (
        <CoinItem key={`${hidden ? 'b' : 'a'}-${coin.ticker}`} coin={coin} />
      ))}
    </ul>
  )
}

/** Presentational strip. `xmrLive` is the swap gate, already resolved by the server. */
export function CoinMarqueeView({ xmrLive }: { xmrLive: boolean }) {
  const coins = marqueeCoins(xmrLive)
  return (
    <div className="marquee py-2">
      <div className="marquee-track items-center">
        <CoinRow coins={coins} />
        <CoinRow coins={coins} hidden />
      </div>
    </div>
  )
}

export async function CoinMarquee() {
  const xmrLive = await xmrSwapsLive().catch(() => false)
  return <CoinMarqueeView xmrLive={xmrLive} />
}
