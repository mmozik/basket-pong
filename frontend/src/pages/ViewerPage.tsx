import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { StatsView } from '../components/StatsView'
import { api } from '../lib/api'
import type { PublicPlayer, PublicShotsResponse } from '../lib/types'

const SELECTED_KEY = 'bp.viewerPlayer'
const REFRESH_MS = 30_000

/** Re-runs `load` now, every 30 s while visible, and when the tab becomes visible again. */
function useRefreshing(load: () => Promise<void>) {
  useEffect(() => {
    void load()
    const tick = () => document.visibilityState === 'visible' && void load()
    const timer = setInterval(tick, REFRESH_MS)
    document.addEventListener('visibilitychange', tick)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', tick)
    }
  }, [load])
}

/** View mode: anyone can open the app and see every player's statistics. Nothing here can change data. */
export function ViewerPage() {
  const [players, setPlayers] = useState<PublicPlayer[] | null>(null)
  const [selected, setSelected] = useState<string | null>(() => localStorage.getItem(SELECTED_KEY))
  const [data, setData] = useState<PublicShotsResponse | null>(null)
  const [error, setError] = useState<string | null>(null)

  const loadPlayers = useCallback(async () => {
    try {
      const list = await api.publicPlayers()
      setPlayers(list)
      setError(null)
      setSelected((cur) => (cur && list.some((p) => p.id === cur) ? cur : (list[0]?.id ?? null)))
    } catch {
      setError('Nije moguće učitati podatke. Proveri internet vezu.')
    }
  }, [])
  useRefreshing(loadPlayers)

  const loadShots = useCallback(async () => {
    if (!selected) return
    try {
      setData(await api.publicShots(selected))
    } catch {
      setError('Nije moguće učitati podatke. Proveri internet vezu.')
    }
  }, [selected])
  useRefreshing(loadShots)

  function choose(id: string) {
    localStorage.setItem(SELECTED_KEY, id)
    setSelected(id)
    setData(null)
  }

  return (
    <div className="app">
      <header className="topbar">
        <strong className="brand"><img src="/icon.svg" alt="" width={22} height={22} /> Basket Pong</strong>
        <span className="muted">Pregled</span>
        <Link className="link" to="/login">Prijava</Link>
      </header>
      <main>
        <section className="page">
          {error && <p className="error">{error}</p>}
          {players && players.length === 0 && <p className="muted">Još nema igrača.</p>}
          {players && players.length > 0 && (
            <label className="picker">
              <span>Igrač</span>
              <select value={selected ?? ''} onChange={(e) => choose(e.target.value)}>
                {players.map((p) => (
                  <option key={p.id} value={p.id}>{p.displayName}</option>
                ))}
              </select>
            </label>
          )}
          {data && data.playerId === selected && <StatsView shots={data.shots} />}
        </section>
      </main>
    </div>
  )
}
