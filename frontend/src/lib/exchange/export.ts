import { toCsv } from './csv'
import { buildReports, resultLabel, type PlayerReport } from './model'
import { localDate } from '../stats'
import type { User } from '../types'

export type ExportFormat = 'csv' | 'xlsx' | 'json' | 'pdf'

export const EXPORT_FORMATS: { id: ExportFormat; label: string }[] = [
  { id: 'csv', label: 'CSV' },
  { id: 'xlsx', label: 'Excel' },
  { id: 'json', label: 'JSON' },
  { id: 'pdf', label: 'PDF' },
]

export const SHOT_HEADER = ['id', 'playerEmail', 'playerName', 'takenAt', 'result'] as const

const MIME: Record<ExportFormat, string> = {
  csv: 'text/csv;charset=utf-8',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  json: 'application/json',
  pdf: 'application/pdf',
}

export const shotRows = (reports: readonly PlayerReport[]) =>
  reports.flatMap((r) => r.shots.map((s) => [s.id, s.playerEmail, s.playerName, s.takenAt, resultLabel(s.isMade)]))

export function exportCsv(reports: readonly PlayerReport[]): string {
  return '﻿' + toCsv([[...SHOT_HEADER], ...shotRows(reports)])
}

export function exportJson(reports: readonly PlayerReport[], now = new Date()): string {
  return JSON.stringify(
    {
      app: 'basket-pong',
      version: 1,
      exportedAt: now.toISOString(),
      shots: reports.flatMap((r) =>
        r.shots.map((s) => ({
          id: s.id,
          playerId: s.playerId,
          playerEmail: s.playerEmail,
          takenAt: s.takenAt,
          isMade: s.isMade,
        })),
      ),
    },
    null,
    2,
  )
}

export async function exportXlsx(reports: readonly PlayerReport[]): Promise<Uint8Array> {
  const { Workbook } = await import('exceljs')
  const wb = new Workbook()

  const summary = wb.addWorksheet('Statistika')
  summary.addRow(['Igrač', 'Datum', 'Šutevi', 'Pogoci', 'Promašaji', '%', 'Najduži niz pogodaka', 'Najduži niz promašaja']).font = {
    bold: true,
  }
  for (const r of reports) {
    const line = (date: string, s: PlayerReport['total']) =>
      summary.addRow([r.player.displayName, date, s.attempts, s.made, s.missed, s.percentage / 100, s.longestMadeStreak, s.longestMissStreak])
    line('Ukupno', r.total)
    for (const d of r.days) line(d.date, d.summary)
  }
  summary.getColumn(6).numFmt = '0.0%'
  summary.columns.forEach((c) => (c.width = 18))

  const sheet = wb.addWorksheet('Šutevi')
  sheet.addRow([...SHOT_HEADER]).font = { bold: true }
  for (const row of shotRows(reports)) sheet.addRow(row)
  sheet.columns.forEach((c, i) => (c.width = i === 0 || i === 3 ? 38 : 22))

  return new Uint8Array(await wb.xlsx.writeBuffer())
}

/** jsPDF's built-in fonts have no č/ć/đ, so text is transliterated rather than rendered with wrong glyphs. */
const ascii = (s: string) =>
  s
    .replaceAll('đ', 'dj').replaceAll('Đ', 'Dj')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')

export async function exportPdf(reports: readonly PlayerReport[], now = new Date()): Promise<ArrayBuffer> {
  const [{ jsPDF }, { default: autoTable }] = await Promise.all([import('jspdf'), import('jspdf-autotable')])
  const doc = new jsPDF()
  doc.setFontSize(16)
  doc.text('Basket Pong - statistika suteva', 14, 16)
  doc.setFontSize(9)
  doc.text(`Izvezeno: ${localDate(now.toISOString())}`, 14, 22)

  let y = 28
  for (const r of reports) {
    if (y > 240) {
      doc.addPage()
      y = 16
    }
    doc.setFontSize(12)
    doc.text(ascii(r.player.displayName), 14, y)
    const t = r.total
    autoTable(doc, {
      startY: y + 3,
      head: [['Datum', 'Sutevi', 'Pogoci', 'Promasaji', '%', 'Max niz pogodaka', 'Max niz promasaja']],
      body: [
        ['Ukupno', t.attempts, t.made, t.missed, t.percentage.toFixed(1), t.longestMadeStreak, t.longestMissStreak],
        ...r.days.map((d) => [d.date, d.summary.attempts, d.summary.made, d.summary.missed, d.summary.percentage.toFixed(1), d.summary.longestMadeStreak, d.summary.longestMissStreak]),
      ],
      styles: { fontSize: 9 },
      didParseCell: (h) => {
        if (h.section === 'body' && h.row.index === 0) h.cell.styles.fontStyle = 'bold'
      },
    })
    y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 12
  }
  return doc.output('arraybuffer')
}

function download(data: BlobPart, filename: string, type: string) {
  const url = URL.createObjectURL(new Blob([data], { type }))
  const a = Object.assign(document.createElement('a'), { href: url, download: filename })
  document.body.append(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}

/** Builds the file for the given players and triggers a browser download. */
export async function exportAndDownload(format: ExportFormat, players: readonly User[]): Promise<void> {
  const reports = await buildReports(players)
  const who = players.length === 1 ? ascii(players[0].displayName).toLowerCase().replace(/[^a-z0-9]+/g, '-') : 'svi-igraci'
  const name = `basket-pong-${who}-${localDate(new Date().toISOString())}.${format}`
  const data =
    format === 'csv' ? exportCsv(reports)
    : format === 'json' ? exportJson(reports)
    : format === 'xlsx' ? await exportXlsx(reports)
    : await exportPdf(reports)
  download(data as BlobPart, name, MIME[format])
}
