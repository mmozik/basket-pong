import { db } from '../db'
import { byDay, summarize, type DailySummary, type ShotSummary } from '../stats'
import type { User } from '../types'

export const RESULT_MADE = 'pogodak'
export const RESULT_MISS = 'promašaj'

export interface ExportShot {
  id: string
  playerId: string
  playerEmail: string
  playerName: string
  /** ISO 8601 UTC */
  takenAt: string
  isMade: boolean
}

export interface PlayerReport {
  player: User
  shots: ExportShot[]
  total: ShotSummary
  days: DailySummary[]
}

/** Collects the non-deleted local shots of the given players, oldest first, with per-player statistics. */
export async function buildReports(players: readonly User[]): Promise<PlayerReport[]> {
  const reports: PlayerReport[] = []
  for (const player of players) {
    const rows = await db.shots
      .where('[playerId+takenAt]')
      .between([player.id, ''], [player.id, '￿'])
      .filter((s) => s.isDeleted === 0)
      .toArray()
    const shots: ExportShot[] = rows.map((s) => ({
      id: s.id,
      playerId: player.id,
      playerEmail: player.email,
      playerName: player.displayName,
      takenAt: s.takenAt,
      isMade: s.isMade,
    }))
    reports.push({ player, shots, total: summarize(shots), days: byDay(shots).reverse() })
  }
  return reports
}

export const resultLabel = (made: boolean) => (made ? RESULT_MADE : RESULT_MISS)
