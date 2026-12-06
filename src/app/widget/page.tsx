import type { Metadata } from 'next'
import { NonceScript } from '@/components/nonce-script'
import { Widget } from './widget'
import { parseWidgetTheme, widgetThemeScript } from './theme'

export const metadata: Metadata = {
  title: 'Swap Widget | Leprechaun Swap',
  robots: { index: false }
}

interface WidgetPageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}

export default async function WidgetPage({ searchParams }: WidgetPageProps) {
  const params = await searchParams
  // Older widget.js copies put the embedder key in the query string. The current
  // loader sends it with postMessage instead. Keep reading the query so a cached
  // loader still works; new embeds should not put the key here.
  const apiKey = typeof params.apiKey === 'string' ? params.apiKey : undefined
  const theme = parseWidgetTheme(params.theme)

  return (
    <>
      {theme && <NonceScript html={widgetThemeScript(theme)} />}
      <Widget apiKey={apiKey} theme={theme} />
    </>
  )
}
