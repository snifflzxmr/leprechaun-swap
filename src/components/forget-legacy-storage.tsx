'use client'

import { useEffect } from 'react'
import { deleteCookie } from '@/lib/cookies'
import { migrateLegacyBrowserStorage } from '@/lib/session-storage'

export function ForgetLegacyStorage() {
  useEffect(() => {
    // Pages that never open the swap stores still drop the old disk copies.
    migrateLegacyBrowserStorage()
    deleteCookie('bond-address')
  }, [])

  return null
}
