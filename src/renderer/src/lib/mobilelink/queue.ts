import { Directory, Encoding, Filesystem } from '@capacitor/filesystem'
import type { MobileOpKind } from '@shared/types'
import { isAndroid } from '../native'

export interface QueuedOp {
  id: string
  kind: MobileOpKind
  payload: unknown
  createdAt: string
}

interface QueueFile {
  ops: QueuedOp[]
}

const FILE_NAME = 'mobile-link-queue.json'
let cached: QueuedOp[] | null = null
let writeQueue: Promise<unknown> = Promise.resolve()

function uid(): string {
  const bytes = new Uint8Array(6)
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(bytes)
  } else {
    for (let index = 0; index < bytes.length; index += 1) {
      bytes[index] = Math.floor(Math.random() * 256)
    }
  }
  return `${Date.now()}-${Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('')}`
}

async function readQueue(): Promise<QueuedOp[]> {
  if (cached) return cached
  if (!isAndroid()) {
    cached = []
    return cached
  }
  try {
    const { data } = await Filesystem.readFile({ path: FILE_NAME, directory: Directory.Data })
    const text = typeof data === 'string' ? data : await (data as Blob).text()
    const parsed = JSON.parse(text) as Partial<QueueFile>
    cached = Array.isArray(parsed.ops) ? parsed.ops.filter((op) => op?.id && op?.kind) : []
  } catch {
    cached = []
  }
  return cached
}

function persist(ops: QueuedOp[]): Promise<void> {
  cached = ops
  const task = async (): Promise<void> => {
    if (!isAndroid()) return
    try {
      await Filesystem.writeFile({
        path: FILE_NAME,
        data: JSON.stringify({ ops }),
        directory: Directory.Data,
        encoding: Encoding.UTF8
      })
    } catch {
      // 写入失败不阻塞业务，内存队列仍可重试
    }
  }
  const next = writeQueue.then(task, task)
  writeQueue = next.catch(() => undefined)
  return next
}

export async function listOps(): Promise<QueuedOp[]> {
  return (await readQueue()).slice()
}

export async function countOps(): Promise<number> {
  return (await readQueue()).length
}

export async function enqueueOp(kind: MobileOpKind, payload: unknown): Promise<QueuedOp> {
  const ops = (await readQueue()).slice()
  const op: QueuedOp = { id: uid(), kind, payload, createdAt: new Date().toISOString() }
  ops.push(op)
  await persist(ops)
  return op
}

export async function removeOps(ids: string[]): Promise<void> {
  if (ids.length === 0) return
  const drop = new Set(ids)
  const ops = (await readQueue()).filter((op) => !drop.has(op.id))
  await persist(ops)
}

/** 上传照片后把主机文件名写回队列，避免重试时重复上传 */
export async function updatePayloads(payloads: Map<string, unknown>): Promise<void> {
  if (payloads.size === 0) return
  const ops = (await readQueue()).map((op) =>
    payloads.has(op.id) ? { ...op, payload: payloads.get(op.id) } : op
  )
  await persist(ops)
}

export async function clearOps(): Promise<void> {
  await persist([])
}
