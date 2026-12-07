'use client'

import { useEffect, useRef, type ReactNode } from 'react'

// The swap page pins the footer to the bottom and reserves space for it.
// The height is measured here so a wrapped commit line does not cover the form.
export function SiteFooter({ minimal, children }: { minimal: boolean; children: ReactNode }) {
  const footerRef = useRef<HTMLElement>(null)
  useEffect(() => {
    if (!minimal) return
    const el = footerRef.current
    if (!el) return
    const apply = () => document.documentElement.style.setProperty('--fixed-footer-h', `${el.offsetHeight}px`)
    apply()
    const observer = new ResizeObserver(apply)
    observer.observe(el)
    return () => {
      observer.disconnect()
      document.documentElement.style.removeProperty('--fixed-footer-h')
    }
  }, [minimal])

  return (
    <footer ref={footerRef} className={minimal ? 'site-footer fixed inset-x-0 bottom-0 mx-auto' : 'site-footer'}>
      {children}
    </footer>
  )
}
