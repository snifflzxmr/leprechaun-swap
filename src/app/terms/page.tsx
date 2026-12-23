import { Footer } from '@/components/footer/footer'
import { PlainSiteHeader } from '@/components/plain-site-header'

export default function TermsPage() {
  return (
    <>
      <PlainSiteHeader />
      <div className="max-w-2xl mx-auto px-6 pt-6 pb-28 prose">
        <h1>Terms of Use – Leprechaun Swap</h1>
        <p>By using this site you agree that:</p>
        <ol>
          <li>You are responsible for your own wallet and private keys.</li>
          <li>Swaps on the Swap and Limit tabs are executed by the decentralized THORChain protocol, or by Maya Protocol — we do not control outcomes, fees, or settlement.</li>
          <li>
            An opt-in private swap is not a THORChain or Maya swap. It is sent to a third-party instant exchange chosen through kyc.rip, limited to
            providers kyc.rip rates as no-KYC and no-logs. That exchange holds the coins for the few minutes of the swap. The rating is not a guarantee.
            This site does not custody the coins and does not store the address or the trade id. XMR on that tab is the same kind of route,
            provided by those third-party exchanges via kyc.rip. It is not a THORChain Monero swap. ZANO on that tab is the same kind of route.
            It is not a THORChain swap.
          </li>
          <li>Cryptocurrency transactions are irreversible. Verify all details before confirming.</li>
          <li>This interface is provided “as is” with no warranties.</li>
          <li>You will not use the site for illegal activity.</li>
          <li>We keep no logs of your activity.</li>
        </ol>
        <p>We may update these terms. Continued use means acceptance.</p>
      </div>
      <Footer minimal />
    </>
  )
}
