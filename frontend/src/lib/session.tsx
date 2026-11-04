import { useLiveQuery } from 'dexie-react-hooks'
import { createContext, use, useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { api, session, setUnauthorizedHandler } from './api'
import { clearLocalData, db, getMeta, metaKeys, setMeta } from './db'
import { connectLiveUpdates } from './events'
import { SyncEngine, type SyncState } from './sync'
import type { AuthResponse, User } from './types'

interface SessionValue {
  user: User
  isCoach: boolean
  sync: SyncEngine
  syncState: SyncState
  pendingCount: number
  players: User[]
  refreshPlayers: () => Promise<void>
  /** The player shots are being recorded/viewed for. Always the user themself for a Player. */
  selectedPlayerId: string | null
  selectPlayer: (id: string) => void
  logout: () => Promise<void>
}

const SessionContext = createContext<SessionValue | null>(null)

export function useSession(): SessionValue {
  const ctx = use(SessionContext)
  if (!ctx) throw new Error('useSession outside SessionProvider')
  return ctx
}

const SELECTED_KEY = 'bp.selectedPlayer'

export function SessionProvider({
  user,
  onLogout,
  children,
}: {
  user: User
  onLogout: () => void
  children: ReactNode
}) {
  const isCoach = user.role === 'Coach'
  const sync = useMemo(() => new SyncEngine(user.id), [user.id])
  const [syncState, setSyncState] = useState<SyncState>({ online: navigator.onLine, syncing: false, live: false })
  const [players, setPlayers] = useState<User[]>([])
  const [selected, setSelected] = useState<string | null>(() =>
    isCoach ? localStorage.getItem(SELECTED_KEY) : user.id,
  )
  const pendingCount = useLiveQuery(() => db.shots.where('dirty').equals(1).count(), [], 0)

  useEffect(() => {
    const unsub = sync.subscribe(setSyncState)
    sync.start()
    const disconnect = connectLiveUpdates(sync)
    return () => {
      disconnect()
      sync.stop()
      unsub()
    }
  }, [sync])

  const refreshPlayers = useCallback(async () => {
    if (!isCoach) return
    const cached = await getMeta<User[]>(metaKeys.players)
    if (cached) setPlayers(cached)
    if (!navigator.onLine) return
    try {
      const fresh = await api.players()
      setPlayers(fresh)
      await setMeta(metaKeys.players, fresh)
    } catch {
      /* offline or server down: keep cached list */
    }
  }, [isCoach])

  useEffect(() => {
    void refreshPlayers()
  }, [refreshPlayers])

  const selectPlayer = useCallback((id: string) => {
    localStorage.setItem(SELECTED_KEY, id)
    setSelected(id)
  }, [])

  const logout = useCallback(async () => {
    if (pendingCount > 0) {
      const ok = window.confirm(
        `${pendingCount} šuteva još nije sinhronizovano i biće izgubljeno ako se odjaviš. Nastaviti?`,
      )
      if (!ok) return
    }
    sync.stop()
    await clearLocalData()
    localStorage.removeItem(SELECTED_KEY)
    session.clear()
    onLogout()
  }, [pendingCount, sync, onLogout])

  const value: SessionValue = {
    user,
    isCoach,
    sync,
    syncState,
    pendingCount,
    players,
    refreshPlayers,
    selectedPlayerId: isCoach ? selected : user.id,
    selectPlayer,
    logout,
  }
  return <SessionContext value={value}>{children}</SessionContext>
}

/** Holds the logged-in user (persisted so the app works offline after the first login). */
export function useAuthState() {
  const [user, setUser] = useState<User | null>(() => (session.token ? session.user : null))

  useEffect(() => {
    setUnauthorizedHandler(() => {
      session.clear()
      setUser(null)
    })
  }, [])

  const signedIn = useCallback((auth: AuthResponse) => {
    session.save(auth)
    setUser(auth.user)
  }, [])

  const signedOut = useCallback(() => setUser(null), [])

  return { user, signedIn, signedOut }
}
