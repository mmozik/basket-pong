import { useSession } from '../lib/session'

/** Coach only: choose whose shots to record / view. */
export function PlayerPicker() {
  const { isCoach, players, selectedPlayerId, selectPlayer } = useSession()
  if (!isCoach) return null
  if (players.length === 0) return <p className="muted">Nema igrača. Dodaj ih na stranici „Igrači“.</p>
  return (
    <label className="picker">
      <span>Igrač</span>
      <select value={selectedPlayerId ?? ''} onChange={(e) => selectPlayer(e.target.value)}>
        <option value="" disabled>
          Izaberi igrača…
        </option>
        {players.map((p) => (
          <option key={p.id} value={p.id}>
            {p.displayName}
          </option>
        ))}
      </select>
    </label>
  )
}
