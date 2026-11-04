import { PlayerPicker } from '../components/PlayerPicker'
import { StatsView } from '../components/StatsView'
import { useSession } from '../lib/session'
import { usePlayerShots } from '../lib/useShots'

export function StatsPage() {
  const { selectedPlayerId } = useSession()
  const shots = usePlayerShots(selectedPlayerId)
  return <section className="page">
    <PlayerPicker />
    {selectedPlayerId && <StatsView shots={shots} />}
  </section>
}
