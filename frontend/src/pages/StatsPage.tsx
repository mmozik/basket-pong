import { useState } from 'react'
import { PlayerPicker } from '../components/PlayerPicker'
import { ShotStrip } from '../components/ShotStrip'
import { StatGrid } from '../components/StatGrid'
import { useSession } from '../lib/session'
import { byDay, localDate, summarize } from '../lib/stats'
import { usePlayerShots } from '../lib/useShots'

const dateFmt = new Intl.DateTimeFormat('sr-Latn', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })

export function StatsPage() {
  const { selectedPlayerId } = useSession()
  const shots = usePlayerShots(selectedPlayerId)
  const [open, setOpen] = useState<string | null>(null)
  const days = byDay(shots)

  return (
    <section className="page">
      <PlayerPicker />
      {selectedPlayerId && (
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
      )}
    </section>
  )
}
