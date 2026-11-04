/** Mirror of BasketPong.Domain.Stats.ShotStats — keep both in sync. */

export interface ShotPoint {
  takenAt: string
  isMade: boolean
}

export interface ShotSummary {
  attempts: number
  made: number
  missed: number
  percentage: number
  /** >0 consecutive makes, <0 consecutive misses, 0 = no shots */
  currentStreak: number
  longestMadeStreak: number
  longestMissStreak: number
}

export interface DailySummary {
  /** YYYY-MM-DD in the local time zone */
  date: string
  summary: ShotSummary
}

export const EMPTY: ShotSummary = {
  attempts: 0,
  made: 0,
  missed: 0,
  percentage: 0,
  currentStreak: 0,
  longestMadeStreak: 0,
  longestMissStreak: 0,
}

const byTime = (a: ShotPoint, b: ShotPoint) => a.takenAt.localeCompare(b.takenAt)

export function summarize(shots: readonly ShotPoint[]): ShotSummary {
  let made = 0
  let current = 0
  let longestMade = 0
  let longestMiss = 0
  const sorted = [...shots].sort(byTime)

  for (const s of sorted) {
    if (s.isMade) {
      made++
      current = current > 0 ? current + 1 : 1
      longestMade = Math.max(longestMade, current)
    } else {
      current = current < 0 ? current - 1 : -1
      longestMiss = Math.max(longestMiss, -current)
    }
  }

  const attempts = sorted.length
  if (attempts === 0) return EMPTY
  return {
    attempts,
    made,
    missed: attempts - made,
    percentage: Math.round((made * 1000) / attempts) / 10,
    currentStreak: current,
    longestMadeStreak: longestMade,
    longestMissStreak: longestMiss,
  }
}

/** Calendar date of an ISO timestamp in the given IANA zone (default: the device's zone). */
export function localDate(iso: string, timeZone?: string): string {
  // en-CA formats as YYYY-MM-DD
  return new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date(iso))
}

/** Per-day summaries, newest day first. */
export function byDay(shots: readonly ShotPoint[], timeZone?: string): DailySummary[] {
  const groups = new Map<string, ShotPoint[]>()
  for (const s of shots) {
    const d = localDate(s.takenAt, timeZone)
    const list = groups.get(d)
    if (list) list.push(s)
    else groups.set(d, [s])
  }
  return [...groups.entries()]
    .sort(([a], [b]) => b.localeCompare(a))
    .map(([date, list]) => ({ date, summary: summarize(list) }))
}

export function formatStreak(n: number): string {
  if (n === 0) return '–'
  return n > 0 ? `${n} pogodak${n === 1 ? '' : 'a'} zaredom` : `${-n} promašaj${n === -1 ? '' : 'a'} zaredom`
}
