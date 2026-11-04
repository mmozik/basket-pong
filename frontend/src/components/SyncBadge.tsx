import { useSession } from '../lib/session'

export function SyncBadge() {
  const { syncState, pendingCount } = useSession()
  let label: string
  let tone: string
  if (!syncState.online) {
    label = 'Offline'
    tone = 'off'
  } else if (syncState.syncing) {
    label = 'Sinhronizacija…'
    tone = 'busy'
  } else if (syncState.lastError) {
    label = 'Greška sinhronizacije'
    tone = 'err'
  } else if (syncState.live) {
    label = 'Uživo'
    tone = 'live'
  } else {
    label = 'Online'
    tone = 'on'
  }
  return (
    <span className={`badge badge-${tone}`} title={syncState.lastError}>
      <span className="dot" />
      {label}
      {pendingCount > 0 && <span className="pending">· {pendingCount} čeka</span>}
    </span>
  )
}
