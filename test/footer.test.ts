import assert from 'node:assert/strict'
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import test from 'node:test'

const ROOT = new URL('..', import.meta.url)

function read(path: string): string {
  return readFileSync(new URL(path, ROOT), 'utf8')
}

function walk(dir: string, files: string[] = []): string[] {
  for (const entry of readdirSync(dir)) {
    const path = join(dir, entry)
    if (statSync(path).isDirectory()) walk(path, files)
    else if (path.endsWith('.tsx') || path.endsWith('.ts')) files.push(path)
  }
  return files
}

test('regular pages share the full site footer', () => {
  const footer = read('src/components/footer/footer.tsx')
  assert.match(footer, /Powered by THORChain/)
  assert.match(footer, /TelegramSupportButton/)
  assert.match(footer, /footer-brand/)
  assert.equal(footer.includes('minimal'), false)

  const appFiles = walk(new URL('src/app', ROOT).pathname)
  const componentFiles = walk(new URL('src/components', ROOT).pathname)
  const sources = [...appFiles, ...componentFiles].map(path => ({ path, source: readFileSync(path, 'utf8') }))

  const footerUsers = sources.filter(file => file.source.includes("from '@/components/footer/footer'"))
  assert.ok(footerUsers.length > 0)
  for (const file of footerUsers) {
    assert.equal(file.source.includes('<Footer minimal'), false, `${file.path} still uses the compact footer`)
    assert.match(file.source, /<Footer\s*\/>/, `${file.path} should render the shared Footer`)
  }

  const bazaar = read('src/app/bazaar/layout.tsx')
  assert.match(bazaar, /<Footer \/>/)

  const widget = read('src/app/widget/page.tsx')
  assert.equal(widget.includes('Footer'), false)
  assert.equal(read('src/app/widget/widget.tsx').includes('Footer'), false)
})

test('the support dock does not shove footer copy to the right', () => {
  const css = read('src/app/globals.css')
  assert.equal(css.includes('html[data-support-dock] .support-clear'), false)
  assert.match(css, /html\[data-support-dock\] \.site-footer/)
})
