'use client'

import { useEffect, useState } from 'react'
import { LaunchTracker } from '@/components/monero/launch-tracker'
import type { LaunchReport } from '@/lib/monero-launch'
import { launchIntentUrl, launchShareText, launchShareUrl } from '@/lib/monero-stamp'

const POLL_MS = 60_000

function isReport(data: unknown): data is LaunchReport {
  if (!data || typeof data !== 'object') return false
  const row = data as LaunchReport
  return typeof row.checkedAt === 'string' && typeof row.headline === 'string' && typeof row.stamp === 'string' && Array.isArray(row.stages)
}

export function LaunchLive({
  initial,
  shareOrigin,
  canonicalOrigin,
  trademark
}: {
  initial: LaunchReport
  shareOrigin: string
  canonicalOrigin: string
  trademark: string
}) {
  const [report, setReport] = useState(initial)

  useEffect(() => {
    let active = true
    let inflight = false
    const pull = () => {
      if (document.visibilityState === 'hidden' || inflight) return
      inflight = true
      void fetch('/api/monero')
        .then(res => (res.ok ? res.json() : null))
        .then(data => {
          if (active && isReport(data)) setReport(data)
        })
        .catch(() => undefined)
        .finally(() => {
          inflight = false
        })
    }
    const timer = window.setInterval(pull, POLL_MS)
    document.addEventListener('visibilitychange', pull)
    return () => {
      active = false
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', pull)
    }
  }, [])

  const canonicalShare = launchShareUrl(canonicalOrigin, report.stamp)
  return (
    <LaunchTracker
      report={report}
      shareUrl={launchShareUrl(shareOrigin, report.stamp)}
      intentUrl={launchIntentUrl(launchShareText(report, canonicalShare))}
      trademark={trademark}
    />
  )
}
