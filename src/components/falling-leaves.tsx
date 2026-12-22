'use client'

import { useEffect, useState } from 'react'
import { useTheme } from 'next-themes'
import { CannabisLeaf } from '@/components/cannabis-leaf'
import { useIsWidget } from '@/hooks/use-is-widget'

const LEAF_COUNT = 14

export function FallingLeaves() {
  const { theme } = useTheme()
  const widget = useIsWidget()
  const [reduceMotion, setReduceMotion] = useState(true)

  useEffect(() => {
    const media = window.matchMedia('(prefers-reduced-motion: reduce)')
    const sync = () => setReduceMotion(media.matches)
    sync()
    media.addEventListener('change', sync)
    return () => media.removeEventListener('change', sync)
  }, [])

  if (widget || theme !== 'cannabis' || reduceMotion) return null

  return (
    <div className="falling-leaves" aria-hidden="true">
      {Array.from({ length: LEAF_COUNT }, (_, index) => (
        <span key={index} className={`falling-leaf falling-leaf-${index + 1}`}>
          <CannabisLeaf />
        </span>
      ))}
    </div>
  )
}
