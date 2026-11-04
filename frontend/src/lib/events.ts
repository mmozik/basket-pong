import { api } from './api'
import type { SyncEngine } from './sync'

/**
 * Server-Sent Events: the server says "something changed", we pull.
 * EventSource reconnects by itself; on a hard failure (e.g. 401) we back off and retry.
 */
export function connectLiveUpdates(sync: SyncEngine): () => void {
  let es: EventSource | null = null
  let retry: ReturnType<typeof setTimeout> | undefined
  let delay = 2_000
  let closed = false

  const open = () => {
    if (closed || !navigator.onLine) return
    es = new EventSource(api.eventsUrl())

    es.addEventListener('hello', () => {
      delay = 2_000
      sync.setLive(true)
      void sync.sync() // catch up on anything missed while disconnected
    })
    es.addEventListener('shots-changed', () => sync.schedule(100))
    es.onerror = () => {
      sync.setLive(false)
      if (es?.readyState === EventSource.CLOSED) {
        es = null
        retry = setTimeout(open, delay)
        delay = Math.min(delay * 2, 60_000)
      }
    }
  }

  const reopen = () => {
    es?.close()
    clearTimeout(retry)
    delay = 2_000
    open()
  }
  const onOffline = () => {
    es?.close()
    es = null
    sync.setLive(false)
  }

  window.addEventListener('online', reopen)
  window.addEventListener('offline', onOffline)
  open()

  return () => {
    closed = true
    es?.close()
    clearTimeout(retry)
    window.removeEventListener('online', reopen)
    window.removeEventListener('offline', onOffline)
  }
}
