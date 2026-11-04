import { useState } from 'react'
import { PlayerPicker } from '../components/PlayerPicker'
import { ShotStrip } from '../components/ShotStrip'
import { StatGrid } from '../components/StatGrid'
import { recordShot, undoLastShot } from '../lib/db'
import { useSession } from '../lib/session'
import { summarize } from '../lib/stats'
import { startOfTodayIso, usePlayerShots } from '../lib/useShots'

export function LogPage() {
  const { user, sync, selectedPlayerId, isCoach, players } = useSession()
  const today = usePlayerShots(selectedPlayerId, startOfTodayIso())
  const [flash, setFlash] = useState<'made' | 'miss' | null>(null)
  const summary = summarize(today)
  const playerName = isCoach ? players.find((p) => p.id === selectedPlayerId)?.displayName : user.displayName

  async function shoot(isMade: boolean) {
    if (!selectedPlayerId) return
    navigator.vibrate?.(isMade ? 15 : [10, 40, 10])
    setFlash(isMade ? 'made' : 'miss')
    setTimeout(() => setFlash(null), 180)
    await recordShot(selectedPlayerId, user, isMade)
    sync.schedule()
  }

  async function undo() {
    if (!selectedPlayerId) return
    if (await undoLastShot(selectedPlayerId)) sync.schedule()
  }

  return (
    <section className={`page log ${flash ? `flash-${flash}` : ''}`}>
      <PlayerPicker />
      {selectedPlayerId ? (
        <>
          <h2>
            Danas{playerName ? ` · ${playerName}` : ''}
          </h2>
          <div className="shoot-buttons">
            <button className="shoot made" onClick={() => shoot(true)}>
              POGODAK
            </button>
            <button className="shoot miss" onClick={() => shoot(false)}>
              PROMAŠAJ
            </button>
          </div>
          <button className="ghost" onClick={undo} disabled={today.length === 0}>
            ↶ Poništi poslednji
          </button>
          <ShotStrip shots={today} />
          <StatGrid s={summary} />
        </>
      ) : (
        <p className="muted">Izaberi igrača kome beležiš šuteve.</p>
      )}
    </section>
  )
}
