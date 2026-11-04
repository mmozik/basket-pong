import { useLiveQuery } from 'dexie-react-hooks'
import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { api } from '../lib/api'
import { db } from '../lib/db'
import { useSession } from '../lib/session'
import { summarize } from '../lib/stats'

/** Coach only: list players and create new player accounts. */
export function PlayersPage() {
  const { players, refreshPlayers, selectPlayer, syncState } = useSession()
  const navigate = useNavigate()
  const [email, setEmail] = useState('')
  const [name, setName] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const totals = useLiveQuery(async () => {
    const all = await db.shots.filter((s) => s.isDeleted === 0).toArray()
    const map = new Map<string, typeof all>()
    for (const s of all) map.set(s.playerId, [...(map.get(s.playerId) ?? []), s])
    return new Map([...map].map(([k, v]) => [k, summarize(v)]))
  }, [])

  async function create(e: FormEvent) {
    e.preventDefault()
    setError(null)
    setBusy(true)
    try {
      await api.createPlayer(email, password, name)
      setEmail('')
      setName('')
      setPassword('')
      await refreshPlayers()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Greška')
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="page">
      <h2>Igrači</h2>
      <ul className="players">
        {players.map((p) => {
          const t = totals?.get(p.id)
          return (
            <li key={p.id} className="card">
              <button
                className="day-row"
                onClick={() => {
                  selectPlayer(p.id)
                  navigate('/')
                }}
              >
                <span>{p.displayName}</span>
                <span className="muted">
                  {t?.made ?? 0}/{t?.attempts ?? 0}
                </span>
                <strong>{(t?.percentage ?? 0).toFixed(1)}%</strong>
              </button>
            </li>
          )
        })}
      </ul>

      <h2>Novi igrač</h2>
      <form className="card form" onSubmit={create}>
        <label>
          Ime
          <input value={name} onChange={(e) => setName(e.target.value)} required maxLength={100} />
        </label>
        <label>
          Email
          <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
        </label>
        <label>
          Početna lozinka
          <input type="text" value={password} onChange={(e) => setPassword(e.target.value)} required minLength={6} />
        </label>
        {error && <p className="error">{error}</p>}
        <button className="primary" disabled={busy || !syncState.online}>
          {syncState.online ? 'Dodaj igrača' : 'Potrebna je internet veza'}
        </button>
      </form>
    </section>
  )
}
