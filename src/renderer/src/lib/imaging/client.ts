import type { WorkerRequest, WorkerResponse } from './protocol'

const REQUEST_TIMEOUT = 30_000

interface Pending {
  resolve: (value: unknown) => void
  reject: (error: Error) => void
  timer: ReturnType<typeof setTimeout>
}

let worker: Worker | null = null
let sequence = 0
const pending = new Map<number, Pending>()

function failAll(message: string): void {
  for (const item of pending.values()) {
    clearTimeout(item.timer)
    item.reject(new Error(message))
  }
  pending.clear()
  if (worker) {
    worker.terminate()
    worker = null
  }
}

function ensureWorker(): Worker {
  if (worker) return worker
  const created = new Worker(new URL('./imaging.worker.ts', import.meta.url), {
    type: 'module'
  })
  created.onmessage = (event: MessageEvent<WorkerResponse>) => {
    const response = event.data
    const item = pending.get(response.id)
    if (!item) return
    pending.delete(response.id)
    clearTimeout(item.timer)
    if (response.ok) item.resolve(response.result)
    else item.reject(new Error(response.error))
  }
  created.onerror = (event) => {
    event.preventDefault?.()
    failAll(event.message || '图像处理线程启动失败')
  }
  created.onmessageerror = () => {
    failAll('图像处理线程通信失败')
  }
  worker = created
  return created
}

export function runWorker<T>(
  build: (id: number) => WorkerRequest,
  transfer: Transferable[] = []
): Promise<T> {
  const id = (sequence += 1)
  const instance = ensureWorker()
  const request = build(id)
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      const item = pending.get(id)
      if (item) {
        pending.delete(id)
        clearTimeout(item.timer)
        item.reject(new Error('图像处理超时，请重试'))
      }
      failAll('图像处理超时，请重试')
    }, REQUEST_TIMEOUT)
    pending.set(id, {
      resolve: resolve as (value: unknown) => void,
      reject,
      timer
    })
    try {
      instance.postMessage(request, transfer)
    } catch (error) {
      pending.delete(id)
      clearTimeout(timer)
      reject(error instanceof Error ? error : new Error('图像处理请求发送失败'))
    }
  })
}
