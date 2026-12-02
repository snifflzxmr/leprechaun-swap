import { Footer } from '@/components/footer/footer'

export default function TermsPage() {
  return (
    <>
      <div className="max-w-2xl mx-auto px-6 pt-6 pb-28 prose">
        <h1>Terms of Use – Leprechaun Swap</h1>
        <p>By using this site you agree that:</p>
        <ol>
          <li>You are responsible for your own wallet and private keys.</li>
          <li>Swaps are executed by the decentralized THORChain protocol — we do not control outcomes, fees, or settlement.</li>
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
