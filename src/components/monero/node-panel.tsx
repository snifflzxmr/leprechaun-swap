import Image from 'next/image'
import { CopyText } from '@/components/monero/copy-text'
import { moneroNodeLogo } from '@/lib/monero-node-logo'
import {
  MONERO_FAIL_HOME,
  MONERO_NODE_LOGO_ALT,
  MONERO_NODE_NAME,
  MONERO_NODE_RPC_PORT,
  formatCheckedAt,
  formatNodeHeight,
  moneroNodeCli,
  moneroNodeRpcAddress,
  moneroNodeStatusUrl,
  type MoneroNodeStatus
} from '@/lib/monero-node'

export function NodePanel({ status, trademark }: { status: MoneroNodeStatus | null; trademark: string }) {
  const rpc = moneroNodeRpcAddress()
  const cli = moneroNodeCli()
  const statusUrl = moneroNodeStatusUrl()
  const logo = moneroNodeLogo()

  return (
    <article className="xmr-panel">
      <div className="flex items-center gap-4">
        {logo ? (
          <span className="node-mark">
            <picture>
              <source srcSet={logo.webp} type="image/webp" />
              <img src={logo.png} alt={MONERO_NODE_LOGO_ALT} width={512} height={512} />
            </picture>
          </span>
        ) : (
          <Image src="/monero-symbol.png" alt="" width={48} height={48} className="h-12 w-12 shrink-0" />
        )}
        <div className="min-w-0">
          <p className="xmr-kicker">Full node · Tor</p>
          <h1 className="text-txt-high-contrast mt-2 text-2xl font-medium tracking-tight min-[24rem]:text-3xl sm:text-4xl">{MONERO_NODE_NAME}</h1>
        </div>
      </div>
      <p className="mt-3 text-sm leading-relaxed text-[var(--ink-muted)] sm:text-base">
        A full, unpruned Monero node, published as a Tor onion service. Leprechaun Swap does not swap Monero on this node.
      </p>

      <div className="mt-5 rounded-2xl border border-[var(--hairline)] bg-[color-mix(in_oklab,var(--inset)_70%,transparent)] p-3 sm:p-4">
        <p className="text-xs font-semibold tracking-[0.14em] text-[var(--eyebrow)] uppercase">
          Restricted RPC · port {MONERO_NODE_RPC_PORT}
        </p>
        <div className="mt-2 flex flex-col gap-2 sm:flex-row sm:items-center">
          <p className="min-w-0 flex-1 font-mono text-sm leading-relaxed break-all text-[var(--txt-high-contrast)]">{rpc}</p>
          <CopyText text={rpc} label="Copy" />
        </div>
      </div>

      {status ? (
        <dl className="xmr-facts mt-5" role="status">
          <div>
            <dt>Status</dt>
            <dd>{status.online ? 'Online' : 'Offline'}</dd>
          </div>
          <div>
            <dt>Height</dt>
            <dd>{formatNodeHeight(status.height)}</dd>
          </div>
          <div>
            <dt>Last checked</dt>
            <dd>
              {status.checkedAt ? <time dateTime={status.checkedAt}>{formatCheckedAt(status.checkedAt)}</time> : formatCheckedAt(null)}
            </dd>
          </div>
        </dl>
      ) : (
        <p className="mt-5 text-sm leading-relaxed text-[var(--ink-muted)]" role="status">
          Status unavailable. The node&apos;s own status page, linked below, shows whether it is up.
        </p>
      )}
      <p className="mt-2 text-xs leading-relaxed text-[var(--ink-muted)]">
        This reading comes from the public monero.fail list when the node is on it. It is checked on the server about every five minutes.
      </p>

      <section className="mt-8">
        <h2 className="text-txt-high-contrast text-lg font-medium">Connect</h2>
        <div className="mt-3 space-y-4 text-sm leading-relaxed text-[var(--ink-muted)]">
          <div>
            <h3 className="text-txt-high-contrast font-semibold">Monero GUI</h3>
            <p className="mt-1">
              Open Settings, then Node, then Remote node. Use this address and port {MONERO_NODE_RPC_PORT}, and a SOCKS5 proxy at
              127.0.0.1:9050. Tor Browser uses 127.0.0.1:9150.
            </p>
          </div>
          <div>
            <h3 className="text-txt-high-contrast font-semibold">Monero CLI</h3>
            <pre className="mt-2 overflow-x-auto rounded-2xl border border-[var(--hairline)] bg-[var(--inset)] p-3 font-mono text-xs leading-relaxed break-all whitespace-pre-wrap text-[var(--txt-high-contrast)]">
              <code>{cli}</code>
            </pre>
            <div className="mt-2 sm:max-w-40">
              <CopyText text={cli} label="Copy command" />
            </div>
          </div>
          <div>
            <h3 className="text-txt-high-contrast font-semibold">Feather Wallet</h3>
            <p className="mt-1">
              Feather Wallet can use this remote node. Point it at this address and port, and use its Tor connection or a SOCKS5 proxy at
              127.0.0.1:9050.
            </p>
          </div>
        </div>
      </section>

      <p className="mt-6 text-sm leading-relaxed text-[var(--ink-muted)]">
        This is restricted RPC. A remote node cannot spend your funds. Running your own node is best.
      </p>

      <p className="xmr-links">
        <a href={statusUrl} rel="noopener noreferrer">
          Node status page
        </a>
        <span aria-hidden="true"> · </span>
        <a href={MONERO_FAIL_HOME} target="_blank" rel="noopener noreferrer">
          monero.fail
        </a>
        <span aria-hidden="true"> · </span>
        <a href="/monero">Monero launch tracker</a>
        <span aria-hidden="true"> · </span>
        <a href="/nojs/node">No-JavaScript version</a>
        <span aria-hidden="true"> · </span>
        <a href="/node.md">Markdown</a>
      </p>
      <p className="mt-3 text-sm leading-relaxed text-[var(--ink-muted)]">
        Native THORChain Monero swaps are not live. The launch tracker only reports the public steps toward them. XMR is available on the{' '}
        <a href="/sell-XMR-buy-BTC?private=true">Private tab</a>, through exchanges kyc.rip rates no-KYC and no-logs. That is not a THORChain swap.
        A normal browser cannot open the onion status page; use Tor Browser.
      </p>
      <p className="xmr-trademark">{trademark}</p>
    </article>
  )
}
