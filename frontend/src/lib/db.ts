import Dexie, { type EntityTable } from 'dexie'
import type { LocalShot, User } from './types'

interface MetaRow {
  key: string
  value: unknown
}

export const db = new Dexie('basket-pong') as Dexie & {
  shots: EntityTable<LocalShot, 'id'>
  meta: EntityTable<MetaRow, 'key'>
}

db.version(1).stores({
  shots: 'id, playerId, [playerId+takenAt], dirty, version',
  meta: 'key',
})

export async function getMeta<T>(key: string): Promise<T | undefined> {
  return (await db.meta.get(key))?.value as T | undefined
}

export async function setMeta(key: string, value: unknown): Promise<void> {
  await db.meta.put({ key, value })
}

export const metaKeys = {
  cursor: (userId: string) => `cursor:${userId}`,
  players: 'players',
}

/** Stable per-install id, sent with each shot so we know which device recorded it. */
export function deviceId(): string {
  const key = 'bp.deviceId'
  let id = localStorage.getItem(key)
  if (!id) {
    id = crypto.randomUUID()
    localStorage.setItem(key, id)
  }
  return id
}

/** Records a shot locally; the sync engine pushes it when online. */
export async function recordShot(playerId: string, recordedBy: User, isMade: boolean): Promise<LocalShot> {
  const shot: LocalShot = {
    id: crypto.randomUUID(),
    playerId,
    recordedById: recordedBy.id,
    isMade,
    takenAt: new Date().toISOString(),
    deviceId: deviceId(),
    isDeleted: 0,
    version: 0,
    dirty: 1,
  }
  await db.shots.add(shot)
  return shot
}

/** Soft-deletes the player's most recent shot ("undo"). */
export async function undoLastShot(playerId: string): Promise<LocalShot | undefined> {
  return db.transaction('rw', db.shots, async () => {
    const last = await db.shots
      .where('[playerId+takenAt]')
      .between([playerId, Dexie.minKey], [playerId, Dexie.maxKey])
      .reverse()
      .filter((s) => s.isDeleted === 0)
      .first()
    if (!last) return undefined
    await db.shots.update(last.id, { isDeleted: 1, dirty: 1 })
    return last
  })
}

export async function clearLocalData(): Promise<void> {
  await db.transaction('rw', db.shots, db.meta, async () => {
    await db.shots.clear()
    await db.meta.clear()
  })
}
