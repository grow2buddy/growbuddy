import type { AppData } from '../../shared/types'
import { createOpsBridge, type OpsBridge } from './ops'
import { createSyncHandlers, type SyncHandlers } from './handlers'

export interface SyncCore {
  handlers: SyncHandlers
  opsBridge: OpsBridge
  dispose: () => void
}

export function createSyncCore(options: {
  getData: () => AppData | null
  sendToRenderer: (channel: string, payload: unknown) => boolean
}): SyncCore {
  const opsBridge = createOpsBridge(options.sendToRenderer)
  const handlers = createSyncHandlers({
    getData: options.getData,
    applyOps: opsBridge.apply
  })
  return {
    handlers,
    opsBridge,
    dispose: () => opsBridge.dispose()
  }
}
