'use client'

import { useEffect, useState } from 'react'
import { useTheme } from 'next-themes'
import { PsilocybinMushroom } from '@/components/psilocybin-mushroom'
import { useIsWidget } from '@/hooks/use-is-widget'

const MUSHROOM_COUNT = 14

export function FallingMushrooms() {
  const { theme } = useTheme()
  const widget = useIsWidget()
  const [reduceMotion, setReduceMotion] = useState(true)
  const [ready, setReady] = useState(false)

  useEffect(() => {
    setReady(true)
    const media = window.matchMedia('(prefers-reduced-motion: reduce)')
    const sync = () => setReduceMotion(media.matches)
    sync()
    media.addEventListener('change', sync)
    return () => media.removeEventListener('change', sync)
  }, [])

  // Stay empty until mount so a saved psilocybin theme cannot hydrate a sky
  // the server never rendered. Falling leaves already wait on reduceMotion.
  if (!ready || widget || theme !== 'psilocybin') return null

  return (
    <>
      <div className="psilocybin-sky" aria-hidden="true">
        <span className="psilocybin-aurora psilocybin-aurora-a" />
        <span className="psilocybin-aurora psilocybin-aurora-b" />
        <span className="psilocybin-aurora psilocybin-aurora-c" />
        <span className="psilocybin-aurora psilocybin-aurora-d" />
        <span className="psilocybin-aurora psilocybin-aurora-e" />
      </div>
      {!reduceMotion && (
        <div className="falling-mushrooms" aria-hidden="true">
          {Array.from({ length: MUSHROOM_COUNT }, (_, index) => (
            <span key={index} className={`falling-mushroom falling-mushroom-${index + 1}`}>
              <PsilocybinMushroom />
            </span>
          ))}
        </div>
      )}
    </>
  )
}
