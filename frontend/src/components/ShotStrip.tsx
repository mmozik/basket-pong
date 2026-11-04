import type { ShotPoint } from '../lib/stats'

/** Sequence of makes/misses as dots, oldest → newest. */
export function ShotStrip({ shots, max = 60 }: { shots: ShotPoint[]; max?: number }) {
  const sorted = [...shots].sort((a, b) => a.takenAt.localeCompare(b.takenAt)).slice(-max)
  if (sorted.length === 0) return null
  return (
    <div className="strip" aria-label="Niz šuteva">
      {sorted.map((s, i) => (
        <span key={i} className={`shot-dot ${s.isMade ? 'made' : 'miss'}`} title={new Date(s.takenAt).toLocaleTimeString()} />
      ))}
    </div>
  )
}
