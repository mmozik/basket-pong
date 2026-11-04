import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { db } from '../db'
import type { User } from '../types'
import { parseCsv, toCsv } from './csv'
import { buildReports } from './model'
import { exportCsv, exportJson } from './export'
import { csvRows, importRows, jsonRows, parseResult, parseTakenAt } from './import'

const coach: User = { id: '00000000-0000-4000-8000-000000000001', email: 'c@x.rs', displayName: 'Trener', role: 'Coach' }
const ana: User = { id: '00000000-0000-4000-8000-000000000002', email: 'ana@x.rs', displayName: 'Ana Đurić', role: 'Player' }
const bo: User = { id: '00000000-0000-4000-8000-000000000003', email: 'bo@x.rs', displayName: 'Bo', role: 'Player' }
const coachCtx = { me: coach, players: [ana, bo], defaultPlayerId: ana.id, isCoach: true }

vi.stubGlobal('localStorage', { getItem: () => 'test-device', setItem: () => {} })

beforeEach(async () => {
  await db.shots.clear()
})

describe('csv', () => {
  it('round-trips quotes, commas, newlines', () => {
    const rows = [['a', 'b,c', 'd"e', 'f\ng']]
    expect(parseCsv(toCsv(rows))).toEqual(rows)
  })
  it('handles BOM and semicolon delimiter', () => {
    expect(parseCsv('﻿a;b\r\n1;2\r\n')).toEqual([['a', 'b'], ['1', '2']])
  })
  it('neutralises formula injection', () => {
    expect(toCsv([['=1+1']])).toBe("'=1+1\r\n")
  })
})

describe('parsing', () => {
  it('parses results', () => {
    expect(['pogodak', 'Promašaj', 'MADE', 'miss', '1', 0, true, 'huh'].map(parseResult)).toEqual([true, false, true, false, true, false, true, null])
  })
  it('parses timestamps', () => {
    expect(parseTakenAt('2026-11-04T10:00:00Z')).toBe('2026-11-04T10:00:00.000Z')
    expect(parseTakenAt('04.11.2026 10:30')).toBe(new Date(2026, 10, 4, 10, 30).toISOString())
    expect(parseTakenAt('31.02.2026')).toBeNull()
    expect(parseTakenAt('2026-11-04')).toBeNull()
    expect(parseTakenAt('')).toBeNull()
  })
})

describe('import', () => {
  const csv = 'playerEmail,takenAt,result\nana@x.rs,2026-11-04T10:00:00Z,pogodak\nana@x.rs,2026-11-04T10:00:00Z,pogodak\nzed@x.rs,2026-11-04T10:01:00Z,miss\nbo@x.rs,bad,miss\nbo@x.rs,2026-11-04T10:02:00Z,?\n'

  it('imports valid rows as dirty, reports problems, keeps identical rows distinct', async () => {
    const rep = await importRows(csvRows(csv), coachCtx)
    expect(rep).toMatchObject({ total: 5, imported: 2, duplicates: 0 })
    expect(rep.problems.map((p) => p.row)).toEqual([4, 5, 6])
    const all = await db.shots.toArray()
    expect(all.every((s) => s.dirty === 1 && s.recordedById === coach.id)).toBe(true)
  })

  it('is idempotent on re-import', async () => {
    await importRows(csvRows(csv), coachCtx)
    const again = await importRows(csvRows(csv), coachCtx)
    expect(again.imported).toBe(0)
    expect(again.duplicates).toBe(2)
    expect(await db.shots.count()).toBe(2)
  })

  it('uses the selected player when the row names none', async () => {
    await importRows(csvRows('takenAt,result\n2026-11-04T10:00:00Z,x\n'.replace('x', 'pogodak')), coachCtx)
    expect((await db.shots.toArray())[0].playerId).toBe(ana.id)
  })

  it('players can only import for themselves', async () => {
    const ctx = { me: ana, players: [ana], defaultPlayerId: ana.id, isCoach: false }
    const rep = await importRows(
      csvRows('playerEmail,takenAt,result\nbo@x.rs,2026-11-04T10:00:00Z,pogodak\n,2026-11-04T10:00:00Z,pogodak\n'),
      ctx,
    )
    expect(rep.imported).toBe(1)
    expect(rep.problems).toHaveLength(1)
  })

  it('rejects future shots', async () => {
    const rep = await importRows(csvRows('takenAt,result\n2999-01-01T00:00:00Z,pogodak\n'), coachCtx)
    expect(rep.imported).toBe(0)
  })
})

describe('export → import round trip', () => {
  it('CSV and JSON exports re-import as duplicates (same ids)', async () => {
    await importRows(csvRows('playerEmail,takenAt,result\nana@x.rs,2026-11-04T10:00:00Z,pogodak\nbo@x.rs,2026-11-04T10:01:00Z,promašaj\n'), coachCtx)
    await db.shots.toCollection().modify({ isDeleted: 0 })
    const reports = await buildReports([ana, bo])
    expect(reports.map((r) => r.total.attempts)).toEqual([1, 1])

    const csv = exportCsv(reports)
    expect(csv.startsWith('﻿id,playerEmail')).toBe(true)
    expect((await importRows(csvRows(csv.slice(1)), coachCtx)).duplicates).toBe(2)

    const json = exportJson(reports)
    expect((await importRows(jsonRows(json), coachCtx)).duplicates).toBe(2)
  })

  it('excludes deleted shots', async () => {
    await importRows(csvRows('playerEmail,takenAt,result\nana@x.rs,2026-11-04T10:00:00Z,pogodak\n'), coachCtx)
    await db.shots.toCollection().modify({ isDeleted: 1 })
    expect((await buildReports([ana]))[0].shots).toHaveLength(0)
  })
})

describe('xlsx / pdf', () => {
  it('xlsx export re-imports as duplicates; pdf is a PDF', async () => {
    const { exportPdf, exportXlsx } = await import('./export')
    const { xlsxRows } = await import('./import')
    await importRows(csvRows('playerEmail,takenAt,result\nana@x.rs,2026-11-04T10:00:00Z,pogodak\nana@x.rs,2026-11-04T10:01:00Z,promašaj\n'), coachCtx)
    const reports = await buildReports([ana])
    const x = await exportXlsx(reports)
    const buf = x.buffer.slice(x.byteOffset, x.byteOffset + x.byteLength) as ArrayBuffer
    const rows = await xlsxRows(buf)
    expect(rows).toHaveLength(2)
    expect((await importRows(rows, coachCtx)).duplicates).toBe(2)
    const pdf = new TextDecoder().decode(new Uint8Array(await exportPdf(reports)).slice(0, 5))
    expect(pdf).toBe('%PDF-')
  })
})
