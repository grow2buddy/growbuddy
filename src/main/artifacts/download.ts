import { createHash } from 'node:crypto'
import { once } from 'node:events'
import { createWriteStream } from 'node:fs'
import { mkdir, rename, rm } from 'node:fs/promises'
import { dirname } from 'node:path'
import { finished } from 'node:stream/promises'
import { net } from 'electron'

const DOWNLOAD_TIMEOUT_MS = 5 * 60 * 1000
const PROGRESS_INTERVAL_MS = 150
const BROWSER_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36'

export interface DownloadProgress {
  received: number
  total: number | null
}

export interface DownloadOptions {
  expectedSha256?: string
  expectedSize?: number | null
  userAgent?: string
  onProgress?: (progress: DownloadProgress) => void
}

export interface DownloadResult {
  size: number
  sha256: string
}

async function fetchStream(url: string, userAgent: string): Promise<Response> {
  return net.fetch(url, {
    headers: { 'User-Agent': userAgent, Accept: '*/*' },
    signal: AbortSignal.timeout(DOWNLOAD_TIMEOUT_MS)
  })
}

/** 流式下载到目标文件：先写 .part，校验大小与 sha256 后再原子改名。 */
export async function downloadToFile(
  url: string,
  destPath: string,
  options: DownloadOptions = {}
): Promise<DownloadResult> {
  await mkdir(dirname(destPath), { recursive: true })
  const partPath = `${destPath}.part`
  await rm(partPath, { force: true })

  let response = await fetchStream(url, options.userAgent ?? BROWSER_UA)
  if (response.status === 403) {
    // 部分 Gitee 直链对默认 UA 有防盗链策略，换浏览器 UA 再试一次
    response = await fetchStream(url, BROWSER_UA)
  }
  if (!response.ok || !response.body) {
    throw new Error(`下载失败：HTTP ${response.status}`)
  }

  const totalHeader = Number(response.headers.get('content-length'))
  const total = Number.isFinite(totalHeader) && totalHeader > 0 ? totalHeader : null
  const hash = createHash('sha256')
  const output = createWriteStream(partPath)
  const reader = response.body.getReader()
  let received = 0
  let lastEmit = 0

  try {
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      if (!value || value.byteLength === 0) continue
      hash.update(value)
      received += value.byteLength
      if (!output.write(Buffer.from(value))) await once(output, 'drain')
      const now = Date.now()
      if (now - lastEmit >= PROGRESS_INTERVAL_MS) {
        lastEmit = now
        options.onProgress?.({ received, total })
      }
    }
    output.end()
    await finished(output)
  } catch (error) {
    output.destroy()
    await rm(partPath, { force: true })
    throw error
  }

  const sha256 = hash.digest('hex')
  if (options.expectedSize && received !== options.expectedSize) {
    await rm(partPath, { force: true })
    throw new Error(`下载文件大小不符：期望 ${options.expectedSize}，实际 ${received}`)
  }
  if (options.expectedSha256 && sha256 !== options.expectedSha256.toLowerCase()) {
    await rm(partPath, { force: true })
    throw new Error('下载文件校验失败，请重试')
  }

  await rm(destPath, { force: true })
  await rename(partPath, destPath)
  options.onProgress?.({ received, total: received })
  return { size: received, sha256 }
}
