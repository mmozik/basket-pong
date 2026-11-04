import { useRef, useState } from 'react'
import { PlayerPicker } from '../components/PlayerPicker'
import { EXPORT_FORMATS, exportAndDownload, type ExportFormat } from '../lib/exchange/export'
import { importRows, readRows, type ImportReport } from '../lib/exchange/import'
import { useSession } from '../lib/session'

/** Import / export of shots (CSV, Excel, JSON; PDF export only). Works on the local copy, so it works offline. */
export function DataPage() {
  const { user, isCoach, players, selectedPlayerId, sync } = useSession()
  const fileRef = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [report, setReport] = useState<ImportReport | null>(null)
  const [scope, setScope] = useState<'selected' | 'all'>('selected')

  const allowed = isCoach ? players : [user]
  const selected = allowed.find((p) => p.id === selectedPlayerId)

  async function doExport(format: ExportFormat) {
    setError(null)
    setBusy(true)
    try {
      const who = isCoach && scope === 'all' ? players : selected ? [selected] : []
      if (who.length === 0) throw new Error('Izaberi igrača.')
      await exportAndDownload(format, who)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Izvoz nije uspeo.')
    } finally {
      setBusy(false)
    }
  }

  async function doImport(file: File) {
    setError(null)
    setReport(null)
    setBusy(true)
    try {
      const rows = await readRows(file)
      const result = await importRows(rows, { me: user, players: allowed, defaultPlayerId: selectedPlayerId, isCoach })
      setReport(result)
      if (result.imported > 0) sync.schedule(0)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Uvoz nije uspeo.')
    } finally {
      setBusy(false)
      if (fileRef.current) fileRef.current.value = ''
    }
  }

  return (
    <section className="page">
      <PlayerPicker />

      <h2>Izvoz</h2>
      <div className="card data-card">
        {isCoach && (
          <div className="tabs">
            <button className={scope === 'selected' ? 'active' : ''} onClick={() => setScope('selected')}>
              Izabrani igrač
            </button>
            <button className={scope === 'all' ? 'active' : ''} onClick={() => setScope('all')}>
              Svi igrači
            </button>
          </div>
        )}
        <div className="format-row">
          {EXPORT_FORMATS.map((f) => (
            <button key={f.id} className="primary" disabled={busy} onClick={() => void doExport(f.id)}>
              {f.label}
            </button>
          ))}
        </div>
        <p className="muted">CSV, Excel i JSON sadrže pojedinačne šuteve (mogu se ponovo uvesti); Excel i PDF imaju i statistiku.</p>
      </div>

      <h2>Uvoz</h2>
      <div className="card data-card">
        <input
          ref={fileRef}
          type="file"
          accept=".csv,.xlsx,.json,text/csv,application/json,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
          disabled={busy}
          onChange={(e) => e.target.files?.[0] && void doImport(e.target.files[0])}
        />
        <p className="muted">
          Kolone: <code>playerEmail</code>, <code>takenAt</code> (ISO 8601 ili dd.MM.yyyy HH:mm), <code>result</code>{' '}
          (pogodak/promašaj), opciono <code>id</code>.
          {isCoach
            ? ' Ako red nema igrača, koristi se izabrani igrač.'
            : ' Možeš da uvezeš samo svoje šuteve.'}{' '}
          Ponovni uvoz iste datoteke ne pravi duplikate.
        </p>
        {error && <p className="error">{error}</p>}
        {report && (
          <div role="status">
            <p>
              <strong>{report.imported}</strong> uvezeno, {report.duplicates} već postoji, {report.problems.length}{' '}
              odbijeno (od {report.total}).
            </p>
            {report.problems.length > 0 && (
              <ul className="problems">
                {report.problems.slice(0, 50).map((p, i) => (
                  <li key={i}>
                    Red {p.row}: {p.reason}
                  </li>
                ))}
                {report.problems.length > 50 && <li>…i još {report.problems.length - 50}.</li>}
              </ul>
            )}
          </div>
        )}
      </div>
    </section>
  )
}
