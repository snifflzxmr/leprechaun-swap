import assert from 'node:assert/strict'
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import test from 'node:test'

const root = new URL('..', import.meta.url)

function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name)
    if (statSync(path).isDirectory()) walk(path, out)
    else if (name.endsWith('.tsx')) out.push(path)
  }
  return out
}

test('the menu dialog host is mounted once, in the root layout', () => {
  const layout = readFileSync(new URL('../src/app/layout.tsx', import.meta.url), 'utf8')
  assert.match(layout, /<GlobalDialog \/>/)
  const hosts = walk(new URL('../src', import.meta.url).pathname).filter(path => {
    if (path.endsWith('global-dialog.tsx') || path.endsWith('layout.tsx') && path.includes('/src/app/layout.tsx')) return false
    return readFileSync(path, 'utf8').includes('<GlobalDialog')
  })
  assert.deepEqual(hosts, [])
})

const ROUTES = ['/', '/rescue', '/time-machine', '/signals', '/signals/btc', '/monero', '/node', '/track', '/status', '/verify', '/faq', '/swap', '/leprechaun']

test('the hamburger opens the menu on every header route', { skip: !process.env.MENU_BASE ? 'set MENU_BASE to the running site' : false }, async () => {
  const { chromium } = await import('playwright-core')
  const browser = await chromium.launch({
    executablePath: process.env.CHROME_PATH || '/usr/local/bin/google-chrome',
    args: ['--no-sandbox', '--disable-dev-shm-usage']
  })
  try {
    for (const width of [1280, 390]) {
      const page = await browser.newPage({ viewport: { width, height: 800 } })
      const base = process.env.MENU_BASE!.replace(/\/$/, '')
      for (const route of ROUTES) {
        await page.goto(`${base}${route}`, { waitUntil: 'domcontentloaded', timeout: 30_000 })
        const menu = page.getByRole('button', { name: 'Launch App' })
        await menu.waitFor({ timeout: 20_000 })
        await menu.click()
        const dialog = page.getByRole('dialog')
        await dialog.waitFor({ timeout: 5_000 })
        await dialog.getByRole('link', { name: 'Stuck swap rescue' }).waitFor()
        await dialog.getByRole('link', { name: 'Time machine' }).waitFor()
        await page.keyboard.press('Escape')
        await dialog.waitFor({ state: 'hidden', timeout: 5_000 })
      }
      await page.close()
    }
  } finally {
    await browser.close()
  }
})
