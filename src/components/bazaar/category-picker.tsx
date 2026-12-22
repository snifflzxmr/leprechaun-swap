'use client'

import { useState } from 'react'
import { bazaarPost, type BazaarCategory } from './api'

export function CategoryPicker({
  categories,
  value,
  onChange,
  onCreated
}: {
  categories: BazaarCategory[]
  value: string
  onChange: (slug: string) => void
  onCreated: (category: BazaarCategory) => void
}) {
  const [adding, setAdding] = useState(false)
  const [name, setName] = useState('')
  const [error, setError] = useState('')

  async function addCategory() {
    try {
      const result = await bazaarPost<{ category: BazaarCategory }>('categories', { name })
      onCreated(result.category)
      onChange(result.category.slug)
      setName('')
      setAdding(false)
      setError('')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not add that category')
    }
  }

  return (
    <div className="grid gap-2">
      <select className="rounded-xl border border-[var(--hairline)] bg-transparent px-3 py-2 text-sm" value={value} onChange={event => onChange(event.target.value)}>
        {categories.map(category => (
          <option key={category.slug} value={category.slug}>
            {category.name}
          </option>
        ))}
      </select>
      {adding ? (
        <div className="flex flex-wrap gap-2">
          <input
            className="min-w-0 flex-1 rounded-xl border border-[var(--hairline)] bg-transparent px-3 py-2 text-sm"
            placeholder="New category name"
            value={name}
            maxLength={36}
            onChange={event => setName(event.target.value)}
          />
          <button type="button" className="rounded-xl bg-[var(--lp-emerald)] px-3 py-2 text-sm text-white" onClick={() => void addCategory()}>
            Save category
          </button>
          <button type="button" className="rounded-xl border border-[var(--hairline)] px-3 py-2 text-sm" onClick={() => setAdding(false)}>
            Cancel
          </button>
        </div>
      ) : (
        <button type="button" className="justify-self-start text-sm underline" onClick={() => setAdding(true)}>
          + Add category
        </button>
      )}
      {error ? <p className="text-sm">{error}</p> : null}
    </div>
  )
}
