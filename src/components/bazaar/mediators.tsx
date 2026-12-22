'use client'

import { useEffect, useState } from 'react'
import { bazaarGet } from './api'

export function BazaarMediators() {
  const [mediators, setMediators] = useState<Array<{ id: string; display_name: string; blurb: string; fee_note: string; region: string; languages: string; username: string }>>([])
  const [loaded, setLoaded] = useState(false)
  const [error, setError] = useState('')
  useEffect(() => {
    void bazaarGet<{ mediators: typeof mediators }>('mediators')
      .then(data => {
        setMediators(data.mediators)
        setLoaded(true)
      })
      .catch(err => {
        setError(err instanceof Error ? err.message : 'Could not load mediators')
        setLoaded(true)
      })
  }, [])
  return (
    <div>
      <h2 className="text-xl font-semibold">Mediator directory</h2>
      <p className="text-txt-med-contrast mt-2 text-sm">Independent 2-of-3 escrow mediators. They never receive a seed or spend key.</p>
      {error ? <p className="mt-4 text-sm">{error}</p> : null}
      {loaded && mediators.length === 0 && !error ? (
        <p className="text-txt-med-contrast mt-4 text-sm">No mediators are listed yet. Escrow checkout stays unavailable until a mediator registers.</p>
      ) : null}
      <div className="mt-4 grid gap-3">
        {mediators.map(mediator => (
          <article key={mediator.id} className="rounded-2xl border border-[var(--hairline)] p-4">
            <h3 className="font-semibold">{mediator.display_name}</h3>
            <p className="mt-1 text-sm">{mediator.blurb}</p>
            <p className="text-txt-med-contrast mt-2 text-xs">
              {mediator.fee_note} · {mediator.region} · {mediator.languages} · {mediator.username}
            </p>
          </article>
        ))}
      </div>
    </div>
  )
}
