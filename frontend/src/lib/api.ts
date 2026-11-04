import type { AuthResponse, PublicPlayer, PublicShotsResponse, PullResponse, PushResult, User } from './types'

export const API_BASE = (import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/$/, '') ?? ''

const TOKEN_KEY = 'bp.token'
const USER_KEY = 'bp.user'

export const session = {
  get token() {
    return localStorage.getItem(TOKEN_KEY)
  },
  get user(): User | null {
    const raw = localStorage.getItem(USER_KEY)
    return raw ? (JSON.parse(raw) as User) : null
  },
  save(auth: AuthResponse) {
    localStorage.setItem(TOKEN_KEY, auth.token)
    localStorage.setItem(USER_KEY, JSON.stringify(auth.user))
  },
  clear() {
    localStorage.removeItem(TOKEN_KEY)
    localStorage.removeItem(USER_KEY)
  },
}

export class ApiError extends Error {
  readonly status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

/** Called when the server rejects our token, so the app can log out. */
let onUnauthorized: (() => void) | undefined
export function setUnauthorizedHandler(fn: () => void) {
  onUnauthorized = fn
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers)
  if (init.body && !headers.has('Content-Type')) headers.set('Content-Type', 'application/json')
  const token = session.token
  if (token) headers.set('Authorization', `Bearer ${token}`)

  const res = await fetch(`${API_BASE}${path}`, { ...init, headers })
  if (res.status === 401 && token) onUnauthorized?.()
  if (!res.ok) {
    let message = res.statusText
    try {
      const body = await res.json()
      message = body.detail ?? body.title ?? message
    } catch {
      /* not JSON */
    }
    throw new ApiError(res.status, message)
  }
  return res.status === 204 ? (undefined as T) : ((await res.json()) as T)
}

const post = <T>(path: string, body: unknown) => request<T>(path, { method: 'POST', body: JSON.stringify(body) })

export const api = {
  login: (email: string, password: string) => post<AuthResponse>('/api/auth/login', { email, password }),
  register: (email: string, password: string, displayName: string) =>
    post<AuthResponse>('/api/auth/register', { email, password, displayName }),
  me: () => request<User>('/api/auth/me'),
  players: () => request<User[]>('/api/players'),
  createPlayer: (email: string, password: string, displayName: string) =>
    post<User>('/api/players', { email, password, displayName }),
  push: (shots: unknown[]) => post<PushResult>('/api/sync/push', { shots }),
  pull: (since: number) => request<PullResponse>(`/api/sync/pull?since=${since}&limit=1000`),
  publicPlayers: () => request<PublicPlayer[]>('/api/public/players'),
  publicShots: (playerId: string) => request<PublicShotsResponse>(`/api/public/players/${playerId}/shots`),
  eventsUrl: () => `${API_BASE}/api/events/stream?access_token=${encodeURIComponent(session.token ?? '')}`,
}
