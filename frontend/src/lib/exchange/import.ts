import { db, deviceId } from '../db'
import type { LocalShot, User } from '../types'
import { parseCsv } from './csv'

export type ImportFormat = 'csv' | 'xlsx' | 'json'

/** One raw row from a file, before validation. Keys are lower-cased header names. */
export type RawRow = Record<string, unknown>

export interface ImportProblem {
  /** 1-based row in the file (header = row 1 for CSV/Excel; array index + 1 for JSON). */
  row: number
  reason: string
}

export interface ImportReport {
  total: number
  imported: number
  duplicates: number
  problems: ImportProblem[]
}

export interface ImportContext {
  me: User
  /** Players the importer may write for: all players for a coach, only themself for a player. */
  players: readonly User[]
  /** Coach's currently selected player; used for rows that name no player. */
  defaultPlayerId: string | null
  isCoach: boolean
}

const MADE = new Set(['pogodak', 'pogodjeno', 'pogođeno', 'made', 'hit', 'make', '1', 'true', 'da', 'x', '+'])
const MISS = new Set(['promasaj', 'promašaj', 'promaseno', 'promašeno', 'miss', 'missed', '0', 'false', 'ne', 'o', '-'])

const ALIASES: Record<string, string> = {
  id: 'id',
  playerid: 'playerId',
  playeremail: 'playerEmail', email: 'playerEmail', igrac: 'playerEmail',
  takenat: 'takenAt', vreme: 'takenAt', datum: 'takenAt', date: 'takenAt', time: 'takenAt', timestamp: 'takenAt',
  result: 'result', rezultat: 'result', ismade: 'result',
}

const canon = (h: string) => ALIASES[h.toLowerCase().replace(/[\s_-]+/g, '').replace(/[ćč]/g, 'c').replace(/š/g, 's')]

function normalizeKeys(row: RawRow): RawRow {
  const out: RawRow = {}
  for (const [k, v] of Object.entries(row)) {
    const key = canon(k)
    if (key && out[key] === undefined) out[key] = v
  }
  return out
}

export function parseResult(v: unknown): boolean | null {
  if (typeof v === 'boolean') return v
  if (typeof v === 'number') return v === 1 ? true : v === 0 ? false : null
  const s = String(v ?? '').trim().toLowerCase()
  if (MADE.has(s)) return true
  if (MISS.has(s)) return false
  return null
}

/** Accepts Date, ISO 8601, `dd.MM.yyyy[ HH:mm[:ss]]` (local time) or `yyyy-MM-dd HH:mm[:ss]` (local time). */
export function parseTakenAt(v: unknown): string | null {
  if (v instanceof Date) return Number.isNaN(v.getTime()) ? null : v.toISOString()
  const s = String(v ?? '').trim()
  if (!s) return null
  const sr = /^(\d{1,2})\.(\d{1,2})\.(\d{4})\.?(?:[ T](\d{1,2}):(\d{2})(?::(\d{2}))?)?$/.exec(s)
  if (sr) {
    const [, d, m, y, hh = '0', mm = '0', ss = '0'] = sr
    return validLocal(+y, +m, +d, +hh, +mm, +ss)
  }
  const local = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})(?::(\d{2}))?$/.exec(s)
  if (local) return validLocal(+local[1], +local[2], +local[3], +local[4], +local[5], +(local[6] ?? 0))
  if (!/^\d{4}-\d{2}-\d{2}T.*(Z|[+-]\d{2}:?\d{2})$/.test(s)) return null // date-only / zone-less is ambiguous
  const t = new Date(s)
  return Number.isNaN(t.getTime()) ? null : t.toISOString()
}

function validLocal(y: number, mo: number, d: number, h: number, mi: number, s: number): string | null {
  const t = new Date(y, mo - 1, d, h, mi, s)
  const ok = t.getFullYear() === y && t.getMonth() === mo - 1 && t.getDate() === d && h < 24 && mi < 60 && s < 60
  return ok ? t.toISOString() : null
}

const GUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** Deterministic GUID so re-importing a file without ids is idempotent too. */
export async function deterministicId(seed: string): Promise<string> {
  const h = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(seed)))
  h[6] = (h[6] & 0x0f) | 0x50
  h[8] = (h[8] & 0x3f) | 0x80
  const x = [...h.slice(0, 16)].map((b) => b.toString(16).padStart(2, '0')).join('')
  return `${x.slice(0, 8)}-${x.slice(8, 12)}-${x.slice(12, 16)}-${x.slice(16, 20)}-${x.slice(20)}`
}

export async function readRows(file: File): Promise<RawRow[]> {
  const ext = file.name.split('.').pop()?.toLowerCase()
  if (ext === 'json') return jsonRows(await file.text())
  if (ext === 'csv' || ext === 'txt') return csvRows(await file.text())
  if (ext === 'xlsx') return xlsxRows(await file.arrayBuffer())
  throw new Error('Nepodržan format. Dozvoljeno: CSV, XLSX, JSON.')
}

export function csvRows(text: string): RawRow[] {
  const [header, ...rows] = parseCsv(text)
  if (!header) return []
  return rows.map((r) => Object.fromEntries(header.map((h, i) => [h.trim(), r[i] ?? ''])))
}

export function jsonRows(text: string): RawRow[] {
  let data: unknown
  try {
    data = JSON.parse(text)
  } catch {
    throw new Error('JSON nije ispravan.')
  }
  const list = Array.isArray(data) ? data : (data as { shots?: unknown } | null)?.shots
  if (!Array.isArray(list)) throw new Error('JSON mora biti niz ili objekat sa poljem „shots“.')
  return list.map((x) => (x && typeof x === 'object' ? (x as RawRow) : {}))
}

export async function xlsxRows(buf: ArrayBuffer): Promise<RawRow[]> {
  const { Workbook } = await import('exceljs')
  const wb = new Workbook()
  await wb.xlsx.load(buf)
  // Prefer the sheet our own export writes; otherwise the first one.
  const sheet = wb.getWorksheet('Šutevi') ?? wb.worksheets[0]
  if (!sheet) return []
  const cell = (v: unknown): unknown => {
    if (v && typeof v === 'object' && !(v instanceof Date)) {
      const o = v as { result?: unknown; text?: unknown; richText?: { text: string }[] }
      if ('result' in o) return cell(o.result)
      if (o.richText) return o.richText.map((t) => t.text).join('')
      if ('text' in o) return o.text
    }
    return v
  }
  const rows: RawRow[] = []
  let header: string[] = []
  sheet.eachRow({ includeEmpty: false }, (row, n) => {
    const vals = (row.values as unknown[]).slice(1).map(cell)
    if (n === 1 || header.length === 0) header = vals.map((v) => String(v ?? '').trim())
    else rows.push(Object.fromEntries(header.map((h, i) => [h, vals[i] ?? ''])))
  })
  return rows
}

/** Validates rows and writes new shots locally as dirty; the sync engine uploads them. */
export async function importRows(raw: readonly RawRow[], ctx: ImportContext): Promise<ImportReport> {
  const problems: ImportProblem[] = []
  const byId = new Map(ctx.players.map((p) => [p.id, p]))
  const byEmail = new Map(ctx.players.map((p) => [p.email.toLowerCase(), p]))
  const now = Date.now()
  const device = deviceId()
  const seen = new Map<string, number>() // duplicate-content counter for deterministic ids
  const candidates: LocalShot[] = []

  for (const [i, original] of raw.entries()) {
    const row = i + 2 // header is row 1
    const r = normalizeKeys(original)
    const fail = (reason: string) => problems.push({ row, reason })

    const email = String(r.playerEmail ?? '').trim().toLowerCase()
    const pid = String(r.playerId ?? '').trim()
    let player: User | undefined
    if (pid) player = byId.get(pid)
    else if (email) player = byEmail.get(email)
    else if (!ctx.isCoach) player = ctx.me
    else if (ctx.defaultPlayerId) player = byId.get(ctx.defaultPlayerId)

    if (!player) {
      fail(pid || email ? `Nepoznat igrač „${pid || email}“` : 'Igrač nije naveden i nije izabran.')
      continue
    }
    if (!ctx.isCoach && player.id !== ctx.me.id) {
      fail('Igrač sme da uvozi samo svoje šuteve.')
      continue
    }
    const takenAt = parseTakenAt(r.takenAt)
    if (!takenAt) {
      fail(`Neispravno vreme „${String(r.takenAt ?? '')}“ (očekivano ISO 8601 ili dd.MM.yyyy HH:mm).`)
      continue
    }
    if (Date.parse(takenAt) > now + 86_400_000) {
      fail('Vreme je u budućnosti.')
      continue
    }
    const isMade = parseResult(r.result)
    if (isMade === null) {
      fail(`Neispravan rezultat „${String(r.result ?? '')}“ (pogodak/promašaj).`)
      continue
    }
    let id = String(r.id ?? '').trim()
    if (id && !GUID.test(id)) {
      fail(`Neispravan id „${id}“.`)
      continue
    }
    if (!id) {
      const key = `${player.id}|${takenAt}|${isMade}`
      const n = seen.get(key) ?? 0
      seen.set(key, n + 1)
      id = await deterministicId(`${key}|${n}`)
    }
    candidates.push({
      id: id.toLowerCase(),
      playerId: player.id,
      recordedById: ctx.me.id,
      isMade,
      takenAt,
      deviceId: device,
      isDeleted: 0,
      version: 0,
      dirty: 1,
    })
  }

  // Skip ids that already exist (including soft-deleted ones) and repeats inside the file.
  const existing = new Set(
    (await db.shots.bulkGet(candidates.map((c) => c.id))).filter(Boolean).map((s) => s!.id),
  )
  const fresh = new Map<string, LocalShot>()
  for (const c of candidates) if (!existing.has(c.id) && !fresh.has(c.id)) fresh.set(c.id, c)
  if (fresh.size > 0) await db.shots.bulkAdd([...fresh.values()])

  return {
    total: raw.length,
    imported: fresh.size,
    duplicates: candidates.length - fresh.size,
    problems,
  }
}
