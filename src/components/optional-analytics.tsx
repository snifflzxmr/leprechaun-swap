'use client'

import { useEffect } from 'react'
import { AppConfig } from '@/config'

// Third-party tags stay out of the server HTML. After mount they load only
// when the page is not the onion site and not Tor Browser. Nothing here
// records a wallet, a route, or a clover.

export function OptionalAnalytics() {
  useEffect(() => {
    if (document.documentElement.hasAttribute('data-tor')) return

    if (AppConfig.gtag && !document.getElementById('ga-src')) {
      const src = document.createElement('script')
      src.id = 'ga-src'
      src.async = true
      src.src = `https://www.googletagmanager.com/gtag/js?id=${AppConfig.gtag}`
      document.head.appendChild(src)
      const init = document.createElement('script')
      init.id = 'ga-init'
      init.text = `window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}gtag('js',new Date());gtag('config','${AppConfig.gtag}',{anonymize_ip:true,allow_google_signals:false,allow_ad_personalization_signals:false});`
      document.head.appendChild(init)
    }

    if (AppConfig.pixelId && !document.getElementById('tw-pixel')) {
      const pixel = document.createElement('script')
      pixel.id = 'tw-pixel'
      pixel.text = `!function(e,t,n,s,u,a){e.twq||(s=e.twq=function(){s.exe?s.exe.apply(s,arguments):s.queue.push(arguments);},s.version='1.1',s.queue=[],u=t.createElement(n),u.async=!0,u.src='https://static.ads-twitter.com/uwt.js',a=t.getElementsByTagName(n)[0],a.parentNode.insertBefore(u,a))}(window,document,'script');twq('config','${AppConfig.pixelId}')`
      document.head.appendChild(pixel)
    }
  }, [])

  return null
}
