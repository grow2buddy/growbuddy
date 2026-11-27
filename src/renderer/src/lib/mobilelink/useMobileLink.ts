import { useCallback, useEffect, useState } from 'react'
import type { DiscoveredHost } from './discovery'
import {
  cleanSyncedPhotos,
  getMobileSyncState,
  getSyncedPhotoStats,
  pairDevice,
  scan,
  subscribeMobileSync,
  syncNow,
  unpairDevice,
  updateAutoCleanPhotos,
  updateAutoSync,
  type MobileSyncState
} from './sync'

export interface MobileLinkController extends MobileSyncState {
  stats: { count: number; bytes: number }
  scan: () => Promise<DiscoveredHost[]>
  pair: (input: { host: string; port: number; code: string }) => Promise<{
    ok: boolean
    error?: string
  }>
  sync: () => Promise<void>
  unlink: () => Promise<void>
  setAutoSync: (value: boolean) => Promise<void>
  setAutoCleanPhotos: (value: boolean) => Promise<void>
  cleanPhotos: () => Promise<{ count: number; bytes: number }>
  refreshStats: () => Promise<void>
}

export function formatBytes(bytes: number): string {
  if (bytes <= 0) return '0 MB'
  const mb = bytes / (1024 * 1024)
  if (mb >= 1) return `${mb.toFixed(1)} MB`
  return `${Math.max(1, Math.round(bytes / 1024))} KB`
}

export function useMobileLink(): MobileLinkController {
  const [state, setState] = useState<MobileSyncState>(getMobileSyncState())
  const [stats, setStats] = useState({ count: 0, bytes: 0 })

  useEffect(() => subscribeMobileSync(() => setState(getMobileSyncState())), [])

  const refreshStats = useCallback(async () => {
    const next = await getSyncedPhotoStats()
    setStats(next)
  }, [])

  return {
    ...state,
    stats,
    scan: async () => scan(),
    pair: async (input) => {
      const result = await pairDevice(input)
      await refreshStats()
      return result
    },
    sync: async () => {
      await syncNow()
      await refreshStats()
    },
    unlink: async () => {
      await unpairDevice()
      setStats({ count: 0, bytes: 0 })
    },
    setAutoSync: async (value) => {
      await updateAutoSync(value)
    },
    setAutoCleanPhotos: async (value) => {
      await updateAutoCleanPhotos(value)
    },
    cleanPhotos: async () => {
      const result = await cleanSyncedPhotos()
      await refreshStats()
      return result
    },
    refreshStats
  }
}
