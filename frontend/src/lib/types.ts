export type Role = 'Player' | 'Coach'

export interface User {
  id: string
  email: string
  displayName: string
  role: Role
}

export interface AuthResponse {
  token: string
  expiresAt: string
  user: User
}

/** Shot as stored locally in IndexedDB. */
export interface LocalShot {
  id: string
  playerId: string
  recordedById: string
  isMade: boolean
  /** ISO 8601 UTC */
  takenAt: string
  deviceId: string
  /** 0/1 so it can be indexed by IndexedDB. */
  isDeleted: 0 | 1
  /** Server version; 0 until the server has accepted it. */
  version: number
  /** 1 = local change not yet pushed. */
  dirty: 0 | 1
  syncError?: string
}

export interface ShotDto {
  id: string
  playerId: string
  recordedById: string
  isMade: boolean
  takenAt: string
  deviceId: string | null
  isDeleted: boolean
  version: number
}

export interface PullResponse {
  shots: ShotDto[]
  cursor: number
  hasMore: boolean
}

export interface PushResult {
  accepted: string[]
  rejected: { id: string; reason: string }[]
}

/** View mode (no login): what the server exposes publicly. */
export interface PublicPlayer {
  id: string
  displayName: string
}

export interface PublicShotsResponse {
  playerId: string
  shots: { takenAt: string; isMade: boolean }[]
}
