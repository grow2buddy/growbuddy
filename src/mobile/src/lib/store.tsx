import { useSyncExternalStore } from 'react'
import { syncEngine, type MobileState } from './sync'

export { syncEngine }
export type { MobileState }

export function useMobileStore(): MobileState {
  return useSyncExternalStore(
    syncEngine.subscribe,
    syncEngine.getSnapshot,
    syncEngine.getSnapshot
  )
}
