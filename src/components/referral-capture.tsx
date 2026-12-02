'use client'

import { useEffect } from 'react'
import { captureReferral } from '@/lib/referral'

// Keeps a `?ref=` code for this tab and takes it off the address bar.
export function ReferralCapture() {
  useEffect(() => {
    captureReferral()
  }, [])

  return null
}
