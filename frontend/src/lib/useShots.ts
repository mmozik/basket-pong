import Dexie from 'dexie'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from './db'
import type { LocalShot } from './types'

/** Live list of a player's non-deleted shots, optionally from a given ISO instant. */
export function usePlayerShots(playerId: string | null, fromIso?: string): LocalShot[] {
  return useLiveQuery(
    async () => {
      if (!playerId) return []
      return db.shots
        .where('[playerId+takenAt]')
        .between([playerId, fromIso ?? Dexie.minKey], [playerId, Dexie.maxKey])
        .filter((s) => s.isDeleted === 0)
        .toArray()
    },
    [playerId, fromIso],
    [],
  )
}

export function startOfTodayIso(): string {
  const d = new Date()
  d.setHours(0, 0, 0, 0)
  return d.toISOString()
}
