'use client'

import { useEffect } from 'react'

// An old collection minigame was removed. Drop its saved progress on the next visit
// so the old object does not stay in this browser.
const RETIRED_KEYS = ['leprechaun-clovers']

export function ForgetRetiredStorage() {
  useEffect(() => {
    try {
      for (const key of RETIRED_KEYS) localStorage.removeItem(key)
    } catch {
      // Private mode, or storage disabled. Nothing else to clear.
    }
  }, [])

  return null
}
