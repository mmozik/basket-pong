import { api } from './api'
import { db, getMeta, metaKeys, setMeta } from './db'
import type { LocalShot, ShotDto } from './types'

export type SyncState = {
  online: boolean
  syncing: boolean
  live: boolean
  lastSyncAt?: string
  lastError?: string
}

const PUSH_BATCH = 500

/**
 * Offline-first sync:
 *  1. push every dirty local shot (idempotent on the server, keyed by client GUID)
 *  2. pull everything with version > cursor (includes changes from other devices)
 * Runs on start, when the browser comes online, after local writes, on SSE notifications,
 * and every minute as a fallback.
 */
export class SyncEngine {
  private state: SyncState = { online: navigator.onLine, syncing: false, live: false }
  private listeners = new Set<(s: SyncState) => void>()
  private running: Promise<void> | null = null
  private again = false
  private timer?: ReturnType<typeof setInterval>
  private debounce?: ReturnType<typeof setTimeout>
  private readonly userId: string

  constructor(userId: string) {
    this.userId = userId
  }

  start() {
    window.addEventListener('online', this.handleOnline)
    window.addEventListener('offline', this.handleOffline)
    this.timer = setInterval(() => void this.sync(), 60_000)
    void this.sync()
  }

  stop() {
    window.removeEventListener('online', this.handleOnline)
    window.removeEventListener('offline', this.handleOffline)
    clearInterval(this.timer)
    clearTimeout(this.debounce)
  }

  subscribe(fn: (s: SyncState) => void): () => void {
    this.listeners.add(fn)
    fn(this.state)
    return () => this.listeners.delete(fn)
  }

  setLive(live: boolean) {
    this.set({ live })
  }

  /** Coalesces bursts of taps into one push. */
  schedule(delayMs = 400) {
    clearTimeout(this.debounce)
    this.debounce = setTimeout(() => void this.sync(), delayMs)
  }

  /** Runs a sync; if one is in progress, runs exactly one more afterwards. */
  sync(): Promise<void> {
    if (this.running) {
      this.again = true
      return this.running
    }
    this.running = (async () => {
      do {
        this.again = false
        await this.runOnce()
      } while (this.again)
    })().finally(() => {
      this.running = null
    })
    return this.running
  }

  private handleOnline = () => {
    this.set({ online: true })
    void this.sync()
  }

  private handleOffline = () => this.set({ online: false, live: false })

  private set(patch: Partial<SyncState>) {
    this.state = { ...this.state, ...patch }
    for (const l of this.listeners) l(this.state)
  }

  private async runOnce() {
    if (!navigator.onLine) return
    this.set({ syncing: true })
    try {
      await this.push()
      await this.pull()
      this.set({ syncing: false, online: true, lastSyncAt: new Date().toISOString(), lastError: undefined })
    } catch (e) {
      this.set({ syncing: false, lastError: e instanceof Error ? e.message : String(e) })
    }
  }

  private async push() {
    for (;;) {
      const dirty = await db.shots.where('dirty').equals(1).limit(PUSH_BATCH).toArray()
      if (dirty.length === 0) return

      const result = await api.push(
        dirty.map((s) => ({
          id: s.id,
          playerId: s.playerId,
          isMade: s.isMade,
          takenAt: s.takenAt,
          deviceId: s.deviceId,
          isDeleted: s.isDeleted === 1,
        })),
      )

      const sent = new Map(dirty.map((s) => [s.id, s]))
      await db.transaction('rw', db.shots, async () => {
        for (const id of result.accepted) {
          const current = await db.shots.get(id)
          // Only clear the flag if nothing changed locally while the request was in flight.
          if (current && current.isDeleted === sent.get(id)?.isDeleted) {
            await db.shots.update(id, { dirty: 0, syncError: undefined })
          }
        }
        for (const r of result.rejected) {
          await db.shots.update(r.id, { dirty: 0, syncError: r.reason })
        }
      })

      if (dirty.length < PUSH_BATCH) return
    }
  }

  private async pull() {
    const key = metaKeys.cursor(this.userId)
    let cursor = (await getMeta<number>(key)) ?? 0
    for (;;) {
      const page = await api.pull(cursor)
      await db.transaction('rw', db.shots, db.meta, async () => {
        for (const s of page.shots) await mergeServerShot(s)
        await setMeta(key, page.cursor)
      })
      cursor = page.cursor
      if (!page.hasMore) return
    }
  }
}

async function mergeServerShot(s: ShotDto) {
  const local = await db.shots.get(s.id)
  const incoming: LocalShot = {
    id: s.id,
    playerId: s.playerId,
    recordedById: s.recordedById,
    isMade: s.isMade,
    takenAt: s.takenAt,
    deviceId: s.deviceId ?? '',
    isDeleted: s.isDeleted ? 1 : 0,
    version: s.version,
    dirty: 0,
  }
  if (local?.dirty === 1) {
    // Pending local change wins for the only mutable field; deletion is one-way.
    incoming.isDeleted = local.isDeleted === 1 || s.isDeleted ? 1 : 0
    incoming.dirty = incoming.isDeleted === 1 && !s.isDeleted ? 1 : 0
  }
  await db.shots.put(incoming)
}
