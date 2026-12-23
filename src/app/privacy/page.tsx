import { Footer } from '@/components/footer/footer'
import { PlainSiteHeader } from '@/components/plain-site-header'
import { ScanGrades } from '@/components/footer/scan-grades'
import { AppConfig } from '@/config'
import { SECURITY_SCANS } from '@/lib/security-scans'

export default function PrivacyPage() {
  return (
    <>
      <PlainSiteHeader />
      <div className="max-w-2xl mx-auto px-6 pt-6 pb-28 prose">
        <h1>Privacy Policy – Leprechaun Swap</h1>
        <p>Last updated: December 16, 2026</p>
        <p>
          Leprechaun Swap is a website for native cross-chain swaps. It does not hold your funds or your private keys, and it does not ask you to create
          an account.
        </p>

        <h2>What loads in your browser</h2>
        <p>The pages do not load an analytics tag or an advertising pixel. Page views are not sent to a measurement service.</p>
        <ul>
          <li>
            <strong>Live chat</strong>, if support chat is turned on for this deployment. The chat window is not loaded with the page. It loads only
            after you open support. The chat is provided by Chatwoot. What you type, and the email the chat asks for before a conversation starts, is
            sent to that chat service.
          </li>
          <li>
            <strong>No mailing list.</strong> This site does not ask for an email address and does not send one to a mail provider.
          </li>
        </ul>
        <p>The site does not load a session-replay tool. It does not record your screen, and it does not read a seed phrase out of the page.</p>

        <h2>What stays on your device</h2>
        <p>
          A language cookie (<code>tc-next-locale</code>) remembers the language you picked. The browser also stores, on this device, the wallet you
          connected, recent swaps, the theme (including the plasma palette), whether Stealth is on, a dismissed
          announcement, and a referral code if you opened a referral link. Fortune cards are drawn in the browser from amounts and chain
          names only. That information is not copied into an account database of ours.
          On the onion site, or when the page detects Tor Browser, live chat and WalletConnect are not loaded
          unless you explicitly continue.
        </p>
        <p>
          Addresses and amounts you type are sent to the swap services the page uses — THORChain, Maya Protocol, and the quote service behind this
          site — so a quote can be priced and a swap can be built. The request this site forwards does not include your IP address, your browser, the
          page you were on, or your cookies. Reading a balance also contacts the chain&apos;s own network. Transactions on those networks are public.
        </p>
        <p>
          If you choose a private swap, the amount, the asset pair, and the receiving address are sent from this site&apos;s server to kyc.rip
          (api.kyc.rip) so it can price a route and open an order with a third-party instant exchange. The request is limited to providers kyc.rip
          rates as no-KYC and no-logs. That rating is not a guarantee. The exchange holds the coins for the few minutes of the swap. This site does
          not write the address, the trade id, or the tracking secret to a log or a database. The secret stays in your browser so the status page can
          ask about that order. kyc.rip and the exchange that fills the order see the order while it is open. XMR on the Private tab uses
          that same route. It is provided by those third-party exchanges. It is not a THORChain Monero swap, and it does not mean an XMR pool is open.
          ZANO on the Private tab uses that same route. It is not a THORChain swap. The{' '}
          <a href="/guides/kyc-rip-ratings">A/A rating guide</a> and the <a href="/guides">other private-swap guides</a> describe that route. Native
          THORChain Monero swaps are not live.
        </p>

        <h2>Connection logs</h2>
        <p>
          This site&apos;s own code does not write your IP address, browser, or wallet address to a log or a database. A rate limit keeps a salted hash
          of the IP in memory for at most ten minutes, then drops it. The raw address is not stored.
        </p>
        <p>
          The site is hosted on Vercel. Like most hosts, Vercel can keep ordinary connection logs for the request: IP address, time, the URL, and the
          browser. Those logs are for operating the site, and how long they are kept is set in the hosting project, not in this code. We do not add a
          separate log of wallet addresses or seed phrases.
        </p>

        <h2>Public scans</h2>
        <p>
          Independent scanners publish a grade for this site&apos;s response headers and for its TLS configuration. The Security Headers and SSL
          Labs figures were read in {SECURITY_SCANS.checked}. Mozilla Observatory is a security headers scan. Its grade is read on this server from
          Mozilla&apos;s public API and kept for about a day. Your browser does not contact Mozilla. When that read fails, the badge says view scan
          and does not keep a letter. Each link opens that scanner&apos;s live result.
        </p>
        <div className="not-prose">
          <ScanGrades caption={false} />
        </div>

        <h2>Contact</h2>
        <p>
          Questions about this policy:{' '}
          <a href={`mailto:${AppConfig.supportEmail}`}>{AppConfig.supportEmail}</a>
        </p>
      </div>
      <Footer minimal />
    </>
  )
}
