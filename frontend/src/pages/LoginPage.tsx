import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../lib/api'
import type { AuthResponse } from '../lib/types'

export function LoginPage({ onSignedIn }: { onSignedIn: (a: AuthResponse) => void }) {
  const [mode, setMode] = useState<'login' | 'register'>('login')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [name, setName] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function submit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    if (!navigator.onLine) {
      setError('Za prvu prijavu je potrebna internet veza.')
      return
    }
    setBusy(true)
    try {
      const auth = mode === 'login' ? await api.login(email, password) : await api.register(email, password, name)
      onSignedIn(auth)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Greška')
    } finally {
      setBusy(false)
    }
  }

  return (
    <main className="login">
      <img src="/icon.svg" alt="" width={72} height={72} />
      <h1>Basket Pong</h1>
      <div className="tabs">
        <button className={mode === 'login' ? 'active' : ''} onClick={() => setMode('login')} type="button">
          Prijava
        </button>
        <button className={mode === 'register' ? 'active' : ''} onClick={() => setMode('register')} type="button">
          Registracija
        </button>
      </div>
      <form onSubmit={submit} className="card form">
        {mode === 'register' && (
          <label>
            Ime
            <input value={name} onChange={(e) => setName(e.target.value)} required maxLength={100} autoComplete="name" />
          </label>
        )}
        <label>
          Email
          <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="email" />
        </label>
        <label>
          Lozinka
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
            minLength={6}
            autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
          />
        </label>
        {error && <p className="error">{error}</p>}
        <button className="primary" disabled={busy}>
          {busy ? '…' : mode === 'login' ? 'Prijavi se' : 'Napravi nalog'}
        </button>
      </form>
      <Link className="back" to="/">← Samo pregled statistike</Link>
    </main>
  )
}
