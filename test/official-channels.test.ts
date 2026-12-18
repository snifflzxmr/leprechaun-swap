import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import { AppConfig, officialChannels } from '../src/config.ts'
import { contactMarkdown } from '../src/lib/agent/trust-pages.ts'

const TELEGRAM = 'https://t.me/leprechaunswap'
const X = 'https://x.com/LeprechaunSwap'

function read(path: string): string {
  return readFileSync(new URL(path, import.meta.url), 'utf8')
}

function assertBlankAnchor(source: string, hrefExpr: string, label: string) {
  const tags = source.match(/<a\b[^>]*>/g) ?? []
  const tag = tags.find(entry => entry.includes(hrefExpr))
  assert.ok(tag, `${label} should link ${hrefExpr}`)
  assert.match(tag, /rel="noopener noreferrer"/, `${label} should set rel="noopener noreferrer"`)
  assert.match(tag, /target="_blank"/, `${label} should open in a new tab`)
}

test('the official telegram channel is the configured profile', () => {
  assert.equal(AppConfig.telegramLink, TELEGRAM)
  assert.equal(AppConfig.xUrl, X)
  assert.deepEqual(
    officialChannels.map(channel => channel.href),
    [X, TELEGRAM]
  )
  assert.equal(officialChannels.find(channel => channel.href === TELEGRAM)?.label, 'Telegram')
})

test('telegram sits beside X in the footer, menu, structured data, and channel pages', () => {
  const footer = read('../src/components/footer/footer.tsx')
  assert.match(footer, /Powered by THORChain/)
  assert.match(footer, /officialChannels\.map/)
  assert.match(footer, /TelegramSupportButton/)
  assertBlankAnchor(footer, 'channel.href', 'footer')

  const support = read('../src/components/telegram-support-button.tsx')
  assertBlankAnchor(support, 'AppConfig.telegramLink', 'support button')
  assert.match(support, /aria-label=\{t\('telegramSupport'\)\}/)
  assert.match(support, /name="telegram"/)
  assert.equal(support.includes('<script'), false)
  assert.equal(support.includes('cdn'), false)
  assert.equal(/https?:\/\//.test(support), false, 'the support button should not load a remote icon or script')

  const menu = read('../src/components/global-menu/global-menu.tsx')
  assert.match(menu, /AppConfig\.telegramLink/)
  assert.match(menu, /TelegramSupportButton/)
  assert.match(menu, /target="_blank"/)
  assert.match(menu, /rel="noopener noreferrer"/)
  const icons = read('../src/components/icons.tsx')
  const telegramPath = icons.match(/const TelegramIcon[\s\S]*?d="([^"]+)"/)
  assert.ok(telegramPath, 'the site telegram icon should have a path')
  assert.ok(telegramPath[1].length > 40, 'the site telegram glyph should be the paper plane')

  const layout = read('../src/app/layout.tsx')
  assert.match(layout, /TelegramSupportDock/)
  const sameAs = [...layout.matchAll(/sameAs:\s*officialChannels\.map\(channel => channel\.href\)/g)]
  assert.equal(sameAs.length, 2, 'Organization and WebApplication should both publish sameAs')

  const header = read('../src/components/header/header.tsx')
  assert.match(header, /TelegramSupportButton/)
  assert.match(header, /support-header/)
  const swap = read('../src/app/components/swap-page.tsx')
  assert.match(swap, /support-inline/)
  assert.match(swap, /tone="inline"/)

  const messages = read('../src/i18n/messages/en.json')
  assert.match(messages, /"support": "Support"/)
  assert.match(messages, /"telegramSupport": "Telegram Support"/)

  const css = read('../src/app/globals.css')
  assert.match(css, /\.support-btn:focus-visible/)
  assert.match(css, /\.support-btn:hover/)
  assert.match(css, /\.support-dock/)

  assertBlankAnchor(read('../src/app/leprechaun/page.tsx'), 'AppConfig.telegramLink', 'leprechaun page')
  assertBlankAnchor(read('../src/app/contact/page.tsx'), 'channel.href', 'contact page')

  assert.match(contactMarkdown, /https:\/\/t\.me\/leprechaunswap/)
  assert.match(contactMarkdown, /https:\/\/x\.com\/LeprechaunSwap/)

  for (const file of ['../src/lib/agent/discovery.ts']) {
    const source = read(file)
    assert.match(source, /AppConfig\.telegramLink/, `${file} should publish the telegram channel`)
    assert.match(source, /AppConfig\.xUrl/, `${file} should keep the X account`)
  }
})

test('linking telegram does not change the security headers', () => {
  const headers = read('../src/lib/security-headers.ts')
  assert.equal(headers.includes('t.me'), false)
  assert.equal(headers.includes('telegram'), false)
})
