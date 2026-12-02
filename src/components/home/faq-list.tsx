import type { FaqEntry } from '@/lib/faq'

export function FaqList({ entries }: { entries: readonly FaqEntry[] }) {
  return (
    <div className="space-y-3">
      {entries.map(entry => (
        <details key={entry.question} className="faq-item">
          <summary>{entry.question}</summary>
          <p>{entry.answer}</p>
        </details>
      ))}
    </div>
  )
}
