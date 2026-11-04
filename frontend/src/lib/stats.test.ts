import { describe, expect, it } from 'vitest'
import { byDay, EMPTY, summarize, type ShotPoint } from './stats'

const t0 = Date.UTC(2026, 10, 4, 10, 0, 0)
const seq = (pattern: string): ShotPoint[] =>
  [...pattern].map((c, i) => ({ takenAt: new Date(t0 + i * 1000).toISOString(), isMade: c === 'x' }))

describe('summarize', () => {
  it('returns zeroes for no shots', () => {
    expect(summarize([])).toEqual(EMPTY)
  })

  it('counts, percentage and streaks (same as backend test)', () => {
    expect(summarize(seq('xxooxxxo'))).toEqual({
      attempts: 8,
      made: 5,
      missed: 3,
      percentage: 62.5,
      currentStreak: -1,
      longestMadeStreak: 3,
      longestMissStreak: 2,
    })
  })

  it('orders by time, not input order', () => {
    expect(summarize(seq('xxo').reverse()).currentStreak).toBe(-1)
  })
})

describe('byDay', () => {
  it('groups by local calendar day in the given time zone', () => {
    const days = byDay(
      [
        { takenAt: '2026-11-03T22:30:00Z', isMade: true }, // 23:30 Belgrade, 3 Nov
        { takenAt: '2026-11-03T23:30:00Z', isMade: false }, // 00:30 Belgrade, 4 Nov
      ],
      'Europe/Belgrade',
    )
    expect(days.map((d) => d.date)).toEqual(['2026-11-04', '2026-11-03'])
    expect(days[0].summary.made).toBe(0)
    expect(days[1].summary.made).toBe(1)
  })
})
