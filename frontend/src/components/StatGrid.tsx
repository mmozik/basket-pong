import { formatStreak, type ShotSummary } from '../lib/stats'

export function StatGrid({ s }: { s: ShotSummary }) {
  return (
    <div className="stat-grid">
      <Stat label="Procenat" value={`${s.percentage.toFixed(1)}%`} big />
      <Stat label="Pokušaji" value={s.attempts} />
      <Stat label="Pogoci" value={s.made} tone="made" />
      <Stat label="Promašaji" value={s.missed} tone="miss" />
      <Stat label="Najduži niz pogodaka" value={s.longestMadeStreak} tone="made" />
      <Stat label="Najduži niz promašaja" value={s.longestMissStreak} tone="miss" />
      <div className="stat wide">
        <span className="stat-label">Trenutno</span>
        <span className={`stat-value ${s.currentStreak > 0 ? 'made' : s.currentStreak < 0 ? 'miss' : ''}`}>
          {formatStreak(s.currentStreak)}
        </span>
      </div>
    </div>
  )
}

function Stat({ label, value, tone, big }: { label: string; value: string | number; tone?: string; big?: boolean }) {
  return (
    <div className={`stat ${big ? 'big' : ''}`}>
      <span className="stat-label">{label}</span>
      <span className={`stat-value ${tone ?? ''}`}>{value}</span>
    </div>
  )
}
