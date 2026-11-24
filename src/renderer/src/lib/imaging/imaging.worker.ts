/// <reference lib="webworker" />
/// <reference types="vite/client" />
import { loadOpenCv } from './cv'
import { analyzeFrame, cropDocument, cropFace, dHash, enhanceImage } from './ops'
import type { WorkerRequest, WorkerResponse, WorkerResult } from './protocol'

const scope = self as unknown as DedicatedWorkerGlobalScope

async function handle(request: WorkerRequest): Promise<unknown> {
  const cv = await loadOpenCv()
  switch (request.kind) {
    case 'crop':
      return cropDocument(cv, request.image)
    case 'enhance':
      return enhanceImage(cv, request.image, request.mode)
    case 'analyze':
      return analyzeFrame(cv, request.image)
    case 'hash':
      return dHash(cv, request.image)
    case 'portrait':
      return cropFace(cv, request.image)
    default:
      throw new Error('未知的图像处理请求')
  }
}

scope.onmessage = (event: MessageEvent<WorkerRequest>) => {
  const request = event.data
  void handle(request)
    .then((result) => {
      const response: WorkerResponse = {
        id: request.id,
        ok: true,
        result: result as WorkerResult
      }
      const transfer: Transferable[] = []
      if (result instanceof ImageData) transfer.push(result.data.buffer)
      scope.postMessage(response, transfer)
    })
    .catch((error) => {
      const response: WorkerResponse = {
        id: request.id,
        ok: false,
        error: error instanceof Error ? error.message : '图像处理失败'
      }
      scope.postMessage(response)
    })
}
