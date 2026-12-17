import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { GUIDES, guideMarkdown, guidesIndexMarkdown } from '../src/lib/guides.ts'
import { markdownForPage } from '../src/lib/agent/markdown-pages.ts'
import { WARRANT_CANARY_BODY, WARRANT_CANARY_DATE_LABEL } from '../src/lib/warrant-canary.ts'

const read = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8')

test('private guides stay accurate and discoverable', async () => {
  const blob = GUIDES.map(page => `${page.title}\n${page.description}\n${page.notice}\n${page.intro.join('\n')}\n${page.sections.map(section => section.paragraphs.join('\n')).join('\n')}\n${page.faqs.map(faq => faq.answer).join('\n')}`).join('\n')
  assert.match(blob, /kyc\.rip/)
  assert.match(blob, /Private tab/)
  assert.match(blob, /not a THORChain/)
  assert.match(blob, /Native THORChain Monero swaps are not live/)
  assert.match(blob, /no-KYC and no-logs/)
  assert.equal(/ZEC|Zcash|zcash/.test(blob), false)
  assert.equal(blob.toLowerCase().includes('audit'), false)
  assert.equal(/newsletter|type="email"/i.test(blob), false)
  assert.equal(/THORChain Monero swaps are live/.test(blob), false)
  assert.equal(GUIDES.some(page => page.slug === 'btc-xmr'), true)
  assert.equal(GUIDES.some(page => page.slug === 'zano'), true)
  const btc = GUIDES.find(page => page.slug === 'btc-xmr')
  assert.ok(btc?.actions.some(action => action.href === '/sell-BTC-buy-XMR?private=true'))
  assert.ok(btc?.actions.some(action => action.href === '/sell-XMR-buy-BTC?private=true'))
  const zano = GUIDES.find(page => page.slug === 'zano')
  assert.ok(zano?.actions.some(action => action.href === '/sell-BTC-buy-ZANO?private=true'))
  assert.ok(zano?.actions.some(action => action.href === '/sell-ZANO-buy-XMR?private=true'))

  const sitemap = read('src/app/sitemap.ts')
  const footer = read('src/components/footer/footer.tsx')
  assert.match(sitemap, /\/guides/)
  assert.match(sitemap, /guidePath/)
  assert.match(footer, /href: '\/guides'/)
  assert.match(footer, /Powered by/)

  const index = await markdownForPage('/guides')
  assert.match(index ?? '', /not THORChain swaps/)
  const article = guideMarkdown(GUIDES[0])
  assert.match(article, /kyc\.rip/)
  assert.match(guidesIndexMarkdown(), /\/guides\/private-xmr/)
  const twin = await markdownForPage('/guides/private-xmr')
  assert.match(twin ?? '', /Not a THORChain Monero swap|not a THORChain/)
})

test('the warrant canary is dated and does not overclaim', async () => {
  const page = read('src/app/privacy-proof/page.tsx')
  assert.match(page, /WARRANT_CANARY_TITLE/)
  assert.match(page, /dateTime=\{WARRANT_CANARY_DATE\}/)
  const text = WARRANT_CANARY_BODY.join(' ')
  assert.match(text, new RegExp(WARRANT_CANARY_DATE_LABEL))
  assert.match(text, /zero subpoenas/)
  assert.match(text, /zero warrants/)
  assert.match(text, /zero gag orders/)
  assert.match(text, /zero third-party data requests/)
  assert.match(text, /no user accounts/)
  assert.match(text, /no KYC records/)
  assert.equal(text.toLowerCase().includes('audit'), false)
  const md = await markdownForPage('/privacy-proof')
  assert.match(md ?? '', /Warrant canary/)
  assert.match(md ?? '', /December 16, 2026/)
  assert.match(md ?? '', /zero subpoenas/)
})
