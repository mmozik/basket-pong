import { useState } from 'react'
import { ShotStrip } from './ShotStrip'
import { StatGrid } from './StatGrid'
import { byDay, localDate, summarize, type ShotPoint } from '../lib/stats'

const dateFmt = new Intl.DateTimeFormat('sr-Latn', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })

/** Total + per-day statistics for one player's shots. Presentational: used by the logged-in and the view-mode pages. */
export function StatsView({ shots }: { shots: ShotPoint[] }) {
  const [open, setOpen] = useState<string | null>(null)
  const days = byDay(shots)
  return (
    <>
      <h2>Ukupno</h2>
      <StatGrid s={summarize(shots)} />

      <h2>Po danima</h2>
      {days.length === 0 && <p className="muted">Još nema šuteva.</p>}
      <ul className="days">
        {days.map((d) => (
          <li key={d.date} className="card">
            <button className="day-row" onClick={() => setOpen(open === d.date ? null : d.date)}>
              <span>{dateFmt.format(new Date(`${d.date}T12:00:00`))}</span>
              <span className="muted">
                {d.summary.made}/{d.summary.attempts}
              </span>
              <strong>{d.summary.percentage.toFixed(1)}%</strong>
            </button>
            <div className="bar">
              <span style={{ width: `${d.summary.percentage}%` }} />
            </div>
            {open === d.date && (
              <>
                <ShotStrip shots={shots.filter((s) => localDate(s.takenAt) === d.date)} max={500} />
                <StatGrid s={d.summary} />
              </>
            )}
          </li>
        ))}
      </ul>
    </>
  )
}
