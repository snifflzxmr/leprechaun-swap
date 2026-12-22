// Lets `node --test` resolve the `@/` alias used by the app sources, and the
// extensionless `next/*` subpaths Node's ESM loader does not add `.js` to.
// TSX is transpiled here so card-handler tests can render through next/og.
import { existsSync, readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const root = dirname(fileURLToPath(import.meta.url))
const require = createRequire(import.meta.url)
const ts = require('typescript')

export async function resolve(specifier, context, nextResolve) {
  if (specifier.startsWith('@/')) {
    const base = specifier.slice(2)
    for (const ext of ['.ts', '.tsx']) {
      const url = new URL(`../src/${base}${ext}`, import.meta.url)
      if (existsSync(fileURLToPath(url))) return nextResolve(url.href, context)
    }
    const url = new URL(`../src/${base}.ts`, import.meta.url)
    return nextResolve(url.href, context)
  }
  if ((specifier.startsWith('./') || specifier.startsWith('../')) && !specifier.match(/\.[cm]?[jt]sx?$/)) {
    const parent = context.parentURL ? fileURLToPath(context.parentURL) : ''
    if (parent) {
      for (const ext of ['.ts', '.tsx']) {
        const candidate = join(dirname(parent), `${specifier}${ext}`)
        if (existsSync(candidate)) return nextResolve(pathToFileURL(candidate).href, context)
      }
    }
  }
  if ((specifier === 'next' || specifier.startsWith('next/')) && !specifier.endsWith('.js')) {
    const candidate = join(root, '../node_modules', `${specifier}.js`)
    if (existsSync(candidate)) return nextResolve(pathToFileURL(candidate).href, context)
  }
  return nextResolve(specifier, context)
}

export async function load(url, context, nextLoad) {
  if (url.startsWith('file:') && url.endsWith('.tsx')) {
    const filename = fileURLToPath(url)
    const source = readFileSync(filename, 'utf8')
    const { outputText } = ts.transpileModule(source, {
      compilerOptions: {
        module: ts.ModuleKind.ESNext,
        jsx: ts.JsxEmit.ReactJSX,
        target: ts.ScriptTarget.ES2022,
        esModuleInterop: true
      },
      fileName: filename
    })
    return { format: 'module', source: outputText, shortCircuit: true }
  }
  return nextLoad(url, context)
}
