import { Footer } from '@/components/footer/footer'
import { AppConfig } from '@/config'

export default function PrivacyPage() {
  return (
    <>
      <div className="max-w-2xl mx-auto px-6 pt-6 pb-28 prose">
        <h1>Privacy Policy – Leprechaun Swap</h1>
        <p>Last updated: December 2, 2026</p>
        <p>
          Leprechaun Swap is a website for native cross-chain swaps. It does not hold your funds or your private keys, and it does not ask you to create
          an account.
        </p>

        <h2>What loads in your browser</h2>
        <p>The pages load these third-party tools:</p>
        <ul>
          <li>
            <strong>Google Analytics</strong>, measurement ID {AppConfig.gtag}. Google&apos;s tag loads from Google and sends page views and how the site
            is used. The tag is configured with IP anonymization, and without Google signals or ad personalization. This site does not send Google a
            user id, a wallet address, or a transaction id. Google may set its own cookies.
          </li>
          <li>
            <strong>An X (Twitter) pixel</strong>. It loads from X and records that you visited, including a swap-page event with no wallet address and
            no transaction id, so advertising on X can be measured. X may set its own cookies. X&apos;s own servers still see the connection that loads
            the pixel.
          </li>
          <li>
            <strong>Live chat</strong>, if support chat is turned on for this deployment. The chat window is not loaded with the page. It loads only
            after you open support. The chat is provided by Chatwoot. What you type, and the email the chat asks for before a conversation starts, is
            sent to that chat service.
          </li>
        </ul>
        <p>The site does not load a session-replay tool. It does not record your screen, and it does not read a seed phrase out of the page.</p>

        <h2>What stays on your device</h2>
        <p>
          A language cookie (<code>tc-next-locale</code>) remembers the language you picked. The browser also stores, on this device, the wallet you
          connected, recent swaps, the theme (including the plasma palette), whether Stealth is on, a clover collection, a dismissed
          announcement, and a referral code if you opened a referral link. Fortune cards are drawn in the browser from amounts and chain
          names only. That information is not copied into an account database of ours, and it is not sent to the analytics tools above.
          On the onion site, or when the page detects Tor Browser, those analytics tags, live chat, and WalletConnect are not loaded
          unless you explicitly continue.
        </p>
        <p>
          Addresses and amounts you type are sent to the swap services the page uses — THORChain, Maya Protocol, and the quote service behind this
          site — so a quote can be priced and a swap can be built. The request this site forwards does not include your IP address, your browser, the
          page you were on, or your cookies. Reading a balance also contacts the chain&apos;s own network. Transactions on those networks are public.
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
