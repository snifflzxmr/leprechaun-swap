export const WIDGET_MESSAGE_SOURCE = 'thorchain-widget'

export type WidgetTheme = 'light' | 'dark' | 'system'

export const parseWidgetTheme = (value: string | string[] | undefined): WidgetTheme | undefined =>
  value === 'light' || value === 'dark' || value === 'system' ? value : undefined

// Runs after next-themes' own inline script and before the first paint. The site no longer
// has a light theme, so an embed always paints the forest theme.
export const widgetThemeScript = (theme: WidgetTheme) => `(function(t){try{
var e=document.documentElement
e.classList.remove('light','dark','plasma','tor','monero','cannabis','psilocybin')
e.classList.add('dark')
e.style.colorScheme='dark'
localStorage.setItem('theme','dark')
}catch(e){}})(${JSON.stringify(theme)})`
