import type { ReactNode } from 'react'
import type { Metadata } from 'next'
import { Footer } from '@/components/footer/footer'
import { GlobalDialog } from '@/components/global-dialog'
import { Header } from '@/components/header/header'
import { AppConfig } from '@/config'
import { deploymentBuild, publicSourceRepo } from '@/lib/deployment'
import { buildPageMetadata } from '@/lib/page-metadata'
import { verifySections, type VerifyBlock } from '@/lib/verify-copy'

export const metadata: Metadata = {
  ...buildPageMetadata({
    title: 'Verify this build',
    description: 'How to check that the JavaScript this site serves matches a rebuild of the published commit, and what that check cannot prove.'
  }),
  alternates: { canonical: `${AppConfig.baseUrl}/verify` }
}

function isHttps(url: string): boolean {
  try {
    return new URL(url).protocol === 'https:'
  } catch {
    return false
  }
}

function safeHref(url: string): string | null {
  if (url.startsWith('/') && !url.startsWith('//') && !url.includes('\\')) return url
  let parsed: URL
  try {
    parsed = new URL(url)
  } catch {
    return null
  }
  if (parsed.protocol !== 'https:' || !parsed.hostname) return null
  return url
}

function RichText({ text }: { text: string }) {
  const parts = text.split(/(\[[^\]]+\]\([^)]+\))/g)
  const nodes: ReactNode[] = []
  parts.forEach((part, index) => {
    const match = part.match(/^\[([^\]]+)\]\(([^)]+)\)$/)
    if (!match) {
      if (part) nodes.push(<span key={index}>{part}</span>)
      return
    }
    const href = safeHref(match[2])
    if (!href) {
      nodes.push(<span key={index}>{match[1]}</span>)
      return
    }
    const external = isHttps(href)
    nodes.push(
      <a
        key={index}
        href={href}
        className="text-[var(--eyebrow)] underline underline-offset-2"
        {...(external ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
      >
        {match[1]}
      </a>
    )
  })
  return <>{nodes}</>
}

function BlockView({ block }: { block: VerifyBlock }) {
  if (block.type === 'p') {
    return (
      <p className="mt-3">
        <RichText text={block.text} />
      </p>
    )
  }
  if (block.type === 'pre') {
    return (
      <pre className="mt-4 overflow-x-auto rounded-2xl bg-[var(--inset)] p-4 font-mono text-[11px] leading-relaxed text-[var(--txt-high-contrast)] sm:text-xs">
        {block.text}
      </pre>
    )
  }
  if (block.type === 'facts') {
    return (
      <dl className="mt-4 space-y-3">
        {block.rows.map(row => (
          <div key={row.label}>
            <dt className="text-[var(--eyebrow)] text-[0.7rem] font-semibold tracking-[0.08em] uppercase">{row.label}</dt>
            <dd className="text-txt-high-contrast mt-1 font-mono text-xs break-all">
              {row.href && safeHref(row.href) ? (
                <a
                  href={row.href}
                  className="underline underline-offset-2"
                  {...(isHttps(row.href) ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
                >
                  {row.value}
                </a>
              ) : (
                row.value
              )}
            </dd>
          </div>
        ))}
      </dl>
    )
  }
  const List = block.type === 'ol' ? 'ol' : 'ul'
  return (
    <List className={`mt-3 space-y-2 ps-5 ${block.type === 'ol' ? 'list-decimal' : 'list-disc'}`}>
      {block.items.map(item => (
        <li key={item}>
          <RichText text={item} />
        </li>
      ))}
    </List>
  )
}

export default async function VerifyPage() {
  const build = deploymentBuild()
  const sourceUrl = await publicSourceRepo()
  const sections = verifySections({ commit: build.commit, sourceDate: build.builtAt, sourceUrl })

  return (
    <main lang="en" className="bg-body min-h-screen">
      <Header />
      <article className="proof-sheet mx-auto mt-6 mb-16 w-[min(46rem,calc(100%-1.5rem))] px-5 py-8 sm:px-8 md:mt-10 md:px-10 md:py-12">
        <p className="text-[var(--eyebrow)] text-[0.7rem] font-semibold tracking-[0.14em] uppercase">Build</p>
        <h1 className="text-txt-high-contrast mt-2">Verify this build</h1>
        <p className="mt-4 text-sm leading-relaxed text-[var(--ink-muted)]">
          The footer shows the commit this site was built from and the source date of that commit. This page is what that lets you check, and what it
          does not.
        </p>
        <div className="text-sm leading-relaxed text-[var(--ink-muted)]">
          {sections.map(section => (
            <section key={section.id} id={section.id} className="mt-8">
              <h2 className="text-txt-high-contrast">{section.title}</h2>
              {section.blocks.map((block, index) => (
                <BlockView key={`${section.id}-${index}`} block={block} />
              ))}
            </section>
          ))}
        </div>
      </article>
      <GlobalDialog />
      <Footer />
    </main>
  )
}
