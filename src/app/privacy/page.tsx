import { AppConfig } from '@/config'

export default function PrivacyPage() {
  return (
    <div className="max-w-2xl mx-auto p-6 prose">
      <h1>Privacy Policy – Leprechaun Swap</h1>
      <p>Last updated: December 2, 2026</p>
      <p>
        Leprechaun Swap is a website for native cross-chain swaps. It does not hold your funds or your private keys, and it does not ask you to create
        an account or complete KYC.
      </p>

      <h2>What this site&apos;s code keeps</h2>
      <p>On this device, and only here:</p>
      <ul>
        <li>
          A language cookie (<code>tc-next-locale</code>) for the language you picked. It lasts a year.
        </li>
        <li>The theme you picked (light, dark, or match the system), in local storage.</li>
        <li>The id of an announcement you closed, so that same notice stays closed.</li>
        <li>
          The asset pair and slippage you last used, so the form can reopen on them. That is the asset identifiers, not your wallet address and not
          the amount.
        </li>
        <li>
          A cookie (<code>tc-wallet-link</code>) naming the wallet app and chains you connected, and the derivation-path index for a hardware wallet,
          so a reload can reconnect. It does not contain the address. It lasts a year. A separate local preference remembers whether you left
          external-wallet (memoless) mode on.
        </li>
        <li>
          An unfinished swap, in this tab&apos;s session storage: the deposit address, amounts, destination, and transaction id, until the swap
          reaches a final status or you close the tab. Finished swaps are not written back. A limit-order change that is waiting on a refund is kept
          the same way, because the page needs the destination to place the replacement.
        </li>
        <li>
          A referral code from a <code>?ref=</code> link, for this tab only. It is sent with quote requests. It is not kept for 30 days, and opening
          the link does not send a separate visit counter.
        </li>
      </ul>
      <p>
        This site does not run a database of swaps, addresses, or accounts. The rate limiter keeps a salted hash of the connection&apos;s IP in memory
        for at most ten minutes, then drops it. The raw address is not stored and not written to a log. The salt exists only in that server process,
        so a restart forgets the hashes. A newsletter retry key, if you send one, is hashed the same way and the JSON result is held in memory for at
        most an hour. The email itself is not kept in that store.
      </p>

      <h2>What is sent when you swap</h2>
      <p>
        A quote or a swap sends the addresses and amounts to this site, which forwards them to the swap aggregator. The forward carries the
        aggregator&apos;s own key and, when you arrived from a referral link, the referral code. It does not copy your IP, your browser, the page you
        were on, or your cookies. Responses from that proxy are marked <code>no-store</code>, so they are not kept in a shared cache. A balance or a
        status lookup also contacts THORChain, Maya Protocol, the aggregator, or the chain&apos;s own network, and those requests include the address
        or transaction id they are about. Some of those calls put the address in the URL, because that is how the wallet toolkit asks.
      </p>
      <p>
        Pages are sent with <code>Referrer-Policy: no-referrer</code>. This site&apos;s code does not load Google Analytics, an X (Twitter) pixel, or a
        session-replay tool. If you connect with WalletConnect, the client library&apos;s telemetry is turned off. The library still keeps its own
        session in the browser so a reload does not ask you to scan a new code, and the connection itself goes through WalletConnect&apos;s relay. If
        you connect a Trezor, the popup is Trezor&apos;s (<code>connect.trezor.io</code>). This code cannot turn off what that popup does.
      </p>
      <p>
        If you subscribe to updates, the email is sent to Brevo (a mailing provider) and is not written to a log or a database of ours. If you open
        support, and live chat is turned on for this deployment, the chat window loads then — not with the page — from Chatwoot. What you type, and
        the email the chat asks for, is sent to that chat service.
      </p>
      <p>The site does not read a seed phrase out of the page. Transactions on the networks you swap through are public.</p>

      <h2>What this code cannot turn off</h2>
      <p>
        The site is hosted on Vercel. Like most hosts, Vercel can keep connection logs: IP address, time, the URL, and the browser. A status link
        contains a transaction id, and a balance request can contain an address, so those logs can include them. How long the logs are kept, and
        whether a copy is sent to another service, is set in the hosting project, not in this repository. We do not add a separate application log of
        wallet addresses, amounts, or seed phrases.
      </p>
      <p>
        The swap aggregator, THORChain, Maya Protocol, Houdini (for a private route), chain networks, Blockchair, WalletConnect, Trezor, Brevo, and
        Chatwoot each keep their own records when a request reaches them. This repository does not operate those services.
      </p>

      <h2>Contact</h2>
      <p>
        Questions about this policy: <a href={`mailto:${AppConfig.supportEmail}`}>{AppConfig.supportEmail}</a>
      </p>
    </div>
  )
}
