// Lets `node --test` resolve the `@/` alias used by the app sources, and the
// extensionless `next/*` subpaths Node's ESM loader does not add `.js` to.
import { existsSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const root = dirname(fileURLToPath(import.meta.url))

export async function resolve(specifier, context, nextResolve) {
  if (specifier.startsWith('@/')) {
    const url = new URL(`../src/${specifier.slice(2)}.ts`, import.meta.url)
    return nextResolve(url.href, context)
  }
  if ((specifier === 'next' || specifier.startsWith('next/')) && !specifier.endsWith('.js')) {
    const candidate = join(root, '../node_modules', `${specifier}.js`)
    if (existsSync(candidate)) return nextResolve(pathToFileURL(candidate).href, context)
  }
  return nextResolve(specifier, context)
}
