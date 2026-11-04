import { NavLink, Navigate, Route, Routes } from 'react-router-dom'
import { SyncBadge } from './components/SyncBadge'
import { SessionProvider, useAuthState, useSession } from './lib/session'
import { DataPage } from './pages/DataPage'
import { LogPage } from './pages/LogPage'
import { LoginPage } from './pages/LoginPage'
import { ViewerPage } from './pages/ViewerPage'
import { PlayersPage } from './pages/PlayersPage'
import { StatsPage } from './pages/StatsPage'

export default function App() {
  const { user, signedIn, signedOut } = useAuthState()
  if (!user) {
    // View mode: without logging in everything is read-only; /login leads to the sign-in form.
    return (
      <Routes>
        <Route path="/login" element={<LoginPage onSignedIn={signedIn} />} />
        <Route path="*" element={<ViewerPage />} />
      </Routes>
    )
  }
  return (
    <SessionProvider key={user.id} user={user} onLogout={signedOut}>
      <Shell />
    </SessionProvider>
  )
}

function Shell() {
  const { user, isCoach, logout } = useSession()
  return (
    <div className="app">
      <header className="topbar">
        <strong className="brand"><img src="/icon.svg" alt="" width={22} height={22} /> Basket Pong</strong>
        <SyncBadge />
        <button className="link" onClick={() => void logout()} title={user.email}>
          Odjava
        </button>
      </header>
      <main>
        <Routes>
          <Route path="/" element={<LogPage />} />
          <Route path="/stats" element={<StatsPage />} />
          <Route path="/data" element={<DataPage />} />
          {isCoach && <Route path="/players" element={<PlayersPage />} />}
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>
      <nav className="tabbar">
        <NavLink to="/" end>
          Beleženje
        </NavLink>
        <NavLink to="/stats">Statistika</NavLink>
        <NavLink to="/data">Uvoz/izvoz</NavLink>
        {isCoach && <NavLink to="/players">Igrači</NavLink>}
      </nav>
    </div>
  )
}
