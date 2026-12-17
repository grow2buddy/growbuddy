/**
 * 离线 TTS 语音包：按需下载、校验、定位。
 *
 * 三条硬规矩：
 * 1. 模型不进安装包 —— 只有用户真的用到 sherpa 时才下载到 userData/models/tts/<id>/，
 *    所以装包体积不变；
 * 2. manifest 必须带 license / source / 每个文件的 sha256 + size，来源不明的包不装；
 * 3. 没下载、下载失败、校验不过，一律抛 SpeechError，让合成链自动回落云端，
 *    绝不拿半个模型去初始化 sherpa。
 */

import { createHash } from 'node:crypto'
import { createReadStream } from 'node:fs'
import { mkdir, open, readFile, rename, rm, stat, writeFile } from 'node:fs/promises'
import { dirname, join, relative, isAbsolute, normalize } from 'node:path'
import {
  SpeechError,
  type TtsModelFile,
  type TtsModelManifest,
  type TtsModelStatus
} from '../../shared/speech/provider'

const MANIFEST_CACHE_MS = 5 * 60_000
const DOWNLOAD_TIMEOUT_MS = 5 * 60_000
const SHA256 = /^[a-f0-9]{64}$/i
const MODEL_ID = /^[a-z0-9][a-z0-9._-]{0,63}$/

export interface TtsModelStoreOptions {
  /** userData/models/tts */
  dir: string
  fetchImpl?: typeof fetch
  log?: (event: string, data?: Record<string, unknown>) => void
  now?: () => number
}

export interface InstalledModel {
  dir: string
  manifest: TtsModelManifest
}

export interface TtsModelStore {
  /** 读盘上的 manifest；没装返回 null */
  installed(modelId: string): Promise<InstalledModel | null>
  /** 确保模型已在盘上且校验通过；需要时下载 */
  ensure(input: { modelId: string; manifestUrl: string }): Promise<InstalledModel>
  status(input: { modelId: string; manifestUrl: string }): Promise<TtsModelStatus | null>
  modelDir(modelId: string): string
}

export function createTtsModelStore(options: TtsModelStoreOptions): TtsModelStore {
  const fetchImpl = options.fetchImpl ?? fetch
  const now = options.now ?? Date.now
  const log = (event: string, data?: Record<string, unknown>) => options.log?.(event, data)
  const manifestCache = new Map<string, { at: number; manifest: TtsModelManifest }>()
  /** 校验通过时记住「文件大小 + mtime」签名：同一份文件不重复算 60MB 的 sha256 */
  const verified = new Map<string, string>()
  const inflight = new Map<string, Promise<InstalledModel>>()

  function modelDir(modelId: string): string {
    if (!MODEL_ID.test(modelId)) throw new SpeechError('NotConfigured', '语音包编号不对', false)
    return join(options.dir, modelId)
  }

  function safeJoin(dir: string, path: string): string {
    const target = normalize(join(dir, path))
    const rel = relative(dir, target)
    if (!rel || rel.startsWith('..') || isAbsolute(rel)) {
      throw new SpeechError('BadAudio', '语音包清单里的路径不合法', false)
    }
    return target
  }

  async function fetchManifest(url: string): Promise<TtsModelManifest> {
    let parsedUrl: URL
    try {
      parsedUrl = new URL(url)
    } catch {
      throw new SpeechError('NotConfigured', '语音包来源地址不对，请检查设置', false)
    }
    if (parsedUrl.protocol !== 'https:' && parsedUrl.protocol !== 'http:') {
      throw new SpeechError('NotConfigured', '语音包来源只支持 http(s)', false)
    }
    const cached = manifestCache.get(url)
    if (cached && now() - cached.at < MANIFEST_CACHE_MS) return cached.manifest
    let response: Response
    try {
      response = await fetchImpl(url, {
        headers: { accept: 'application/json' },
        signal: AbortSignal.timeout(20_000)
      })
    } catch (error) {
      throw new SpeechError(
        'Upstream',
        `读取语音包清单失败：${error instanceof Error ? error.message : String(error)}`
      )
    }
    if (!response.ok) {
      throw new SpeechError('Upstream', `读取语音包清单失败：服务器返回 ${response.status}`)
    }
    let raw: unknown
    try {
      raw = await response.json()
    } catch {
      throw new SpeechError('Upstream', '语音包清单不是有效的 JSON')
    }
    const manifest = normalizeManifest(raw)
    manifestCache.set(url, { at: now(), manifest })
    return manifest
  }

  async function signature(manifest: TtsModelManifest, dir: string): Promise<string> {
    const parts: string[] = []
    for (const file of manifest.files) {
      try {
        const info = await stat(safeJoin(dir, file.path))
        if (!info.isFile() || info.size !== file.size) return ''
        parts.push(`${file.path}:${info.size}:${info.mtimeMs}`)
      } catch {
        return ''
      }
    }
    return parts.join('|')
  }

  async function verify(manifest: TtsModelManifest, dir: string): Promise<boolean> {
    for (const file of manifest.files) {
      const path = safeJoin(dir, file.path)
      let info: Awaited<ReturnType<typeof stat>>
      try {
        info = await stat(path)
      } catch {
        return false
      }
      if (!info.isFile() || info.size !== file.size) return false
      const digest = await sha256OfFile(path)
      if (digest !== file.sha256.toLowerCase()) return false
    }
    return true
  }

  /** 先看签名，签名没变就复用上次的校验结果；变了才重新算 sha256 */
  async function verifyCurrent(manifest: TtsModelManifest, dir: string): Promise<boolean> {
    const current = await signature(manifest, dir)
    if (!current) {
      verified.delete(manifest.id)
      return false
    }
    if (verified.get(manifest.id) === current) return true
    const ok = await verify(manifest, dir)
    if (ok) verified.set(manifest.id, current)
    else verified.delete(manifest.id)
    return ok
  }

  async function readInstalled(modelId: string): Promise<InstalledModel | null> {
    if (!MODEL_ID.test(modelId)) return null
    const dir = join(options.dir, modelId)
    let manifest: TtsModelManifest
    try {
      manifest = normalizeManifest(JSON.parse(await readFile(join(dir, 'manifest.json'), 'utf8')))
    } catch {
      return null
    }
    if (manifest.id !== modelId) return null
    return { dir, manifest }
  }

  async function downloadFile(url: string, target: string, file: TtsModelFile): Promise<void> {
    let response: Response
    try {
      response = await fetchImpl(url, { signal: AbortSignal.timeout(DOWNLOAD_TIMEOUT_MS) })
    } catch (error) {
      throw new SpeechError(
        'Upstream',
        `下载语音包失败：${error instanceof Error ? error.message : String(error)}`
      )
    }
    if (!response.ok || !response.body) {
      throw new SpeechError('Upstream', `下载语音包失败：服务器返回 ${response.status}`)
    }
    await mkdir(dirname(target), { recursive: true })
    const temp = `${target}.part`
    const handle = await open(temp, 'w')
    const hash = createHash('sha256')
    let size = 0
    try {
      const reader = response.body.getReader()
      for (;;) {
        const { done, value } = await reader.read()
        if (done) break
        if (!value) continue
        size += value.byteLength
        if (size > file.size) {
          throw new SpeechError('Upstream', `语音包文件 ${file.path} 比清单里写的更大`)
        }
        hash.update(value)
        await handle.write(value)
      }
    } finally {
      await handle.close()
    }
    const digest = hash.digest('hex')
    if (size !== file.size || digest.toLowerCase() !== file.sha256.toLowerCase()) {
      await rm(temp, { force: true }).catch(() => undefined)
      throw new SpeechError(
        'BadAudio',
        `语音包文件 ${file.path} 校验失败（大小 ${size}/${file.size}，sha256 ${digest.slice(0, 12)}…）`
      )
    }
    await rename(temp, target)
  }

  async function download(manifest: TtsModelManifest): Promise<InstalledModel> {
    const dir = modelDir(manifest.id)
    const staging = `${dir}.downloading`
    await rm(staging, { recursive: true, force: true }).catch(() => undefined)
    await mkdir(staging, { recursive: true })
    try {
      for (const file of manifest.files) {
        await downloadFile(file.url, safeJoin(staging, file.path), file)
      }
      await writeFile(join(staging, 'manifest.json'), JSON.stringify(manifest, null, 2), 'utf8')
      await rm(dir, { recursive: true, force: true }).catch(() => undefined)
      await rename(staging, dir)
      const installedSignature = await signature(manifest, dir)
      if (installedSignature) verified.set(manifest.id, installedSignature)
      log('tts.model.installed', { id: manifest.id, files: manifest.files.length })
      return { dir, manifest }
    } catch (error) {
      await rm(staging, { recursive: true, force: true }).catch(() => undefined)
      throw error instanceof SpeechError
        ? error
        : new SpeechError('Upstream', error instanceof Error ? error.message : '语音包安装失败')
    }
  }

  async function ensure(input: { modelId: string; manifestUrl: string }): Promise<InstalledModel> {
    const current = await readInstalled(input.modelId)
    if (current) {
      if (await verifyCurrent(current.manifest, current.dir)) return current
      log('tts.model.broken', { id: input.modelId })
      // 盘上的包坏了就删掉重下（有来源时）；没来源只能报错回落云端
      await rm(current.dir, { recursive: true, force: true }).catch(() => undefined)
    }
    const url = input.manifestUrl.trim()
    if (!url) {
      throw new SpeechError('NotConfigured', '还没有配置语音包来源，先继续用云端合成')
    }
    const running = inflight.get(input.modelId || url)
    if (running) return running
    const task = (async () => {
      const manifest = await fetchManifest(url)
      if (input.modelId && manifest.id !== input.modelId) {
        throw new SpeechError('NotConfigured', `语音包来源里的编号是 ${manifest.id}，与选择的 ${input.modelId} 不一致`)
      }
      const existing = await readInstalled(manifest.id)
      if (existing && (await verifyCurrent(manifest, existing.dir))) return existing
      return download(manifest)
    })()
    inflight.set(input.modelId || url, task)
    try {
      return await task
    } finally {
      inflight.delete(input.modelId || url)
    }
  }

  async function status(input: { modelId: string; manifestUrl: string }): Promise<TtsModelStatus | null> {
    if (!input.modelId) {
      return {
        id: '',
        name: '未选择语音包',
        installed: false,
        verified: false,
        source: input.manifestUrl || undefined,
        error: '还没有选择离线语音包，合成会按链路回落到云端或系统语音'
      }
    }
    const current = await readInstalled(input.modelId)
    if (!current) {
      return {
        id: input.modelId,
        name: input.modelId,
        installed: false,
        verified: false,
        source: input.manifestUrl || undefined,
        error: input.manifestUrl
          ? '语音包还没下载，第一次用到离线合成时会按需下载'
          : '语音包还没下载，也还没配置来源'
      }
    }
    const ok = await verifyCurrent(current.manifest, current.dir)
    let sizeBytes = 0
    for (const file of current.manifest.files) {
      try {
        sizeBytes += (await stat(safeJoin(current.dir, file.path))).size
      } catch {
        /* verify 已经判过缺失，这里只影响展示 */
      }
    }
    return {
      id: current.manifest.id,
      name: current.manifest.name,
      installed: true,
      verified: ok,
      sizeBytes,
      license: current.manifest.license,
      source: current.manifest.source,
      error: ok ? undefined : '语音包校验没通过，合成会回落到云端；可以重新下载'
    }
  }

  return {
    installed: readInstalled,
    ensure,
    status,
    modelDir
  }
}

/** 严格校验 manifest：缺 sha256 / size / license / source 的一律拒收 */
export function normalizeManifest(input: unknown): TtsModelManifest {
  const source = input && typeof input === 'object' ? (input as Partial<TtsModelManifest>) : {}
  const id = typeof source.id === 'string' ? source.id.trim() : ''
  if (!MODEL_ID.test(id)) throw new SpeechError('BadAudio', '语音包清单里的 id 不合法', false)
  const name = typeof source.name === 'string' && source.name.trim() ? source.name.trim() : id
  const version = typeof source.version === 'string' ? source.version.trim() : ''
  const license = typeof source.license === 'string' ? source.license.trim() : ''
  const origin = typeof source.source === 'string' ? source.source.trim() : ''
  if (!license) throw new SpeechError('BadAudio', `语音包 ${id} 没有写 license，不能安装`, false)
  if (!origin) throw new SpeechError('BadAudio', `语音包 ${id} 没有写 source，不能安装`, false)
  const files: TtsModelFile[] = []
  if (Array.isArray(source.files)) {
    for (const item of source.files) {
      if (!item || typeof item !== 'object') continue
      const file = item as Partial<TtsModelFile>
      const path = typeof file.path === 'string' ? file.path.trim() : ''
      const url = typeof file.url === 'string' ? file.url.trim() : ''
      const sha256 = typeof file.sha256 === 'string' ? file.sha256.trim() : ''
      const size = Number(file.size)
      if (!path || !url || !SHA256.test(sha256) || !Number.isSafeInteger(size) || size <= 0) {
        throw new SpeechError('BadAudio', `语音包 ${id} 的文件清单不完整（需要 path/url/sha256/size）`, false)
      }
      if (!/^https?:\/\//i.test(url)) {
        throw new SpeechError('BadAudio', `语音包 ${id} 的文件地址只支持 http(s)`, false)
      }
      files.push({ path, url, sha256: sha256.toLowerCase(), size })
    }
  }
  const config = (source.config ?? {}) as TtsModelManifest['config']
  if (!files.length || !config.model || !config.tokens) {
    throw new SpeechError('BadAudio', `语音包 ${id} 缺少模型文件或配置`, false)
  }
  return {
    id,
    name,
    version,
    license,
    source: origin,
    homepage: typeof source.homepage === 'string' ? source.homepage.trim() : undefined,
    files,
    config: {
      model: config.model,
      tokens: config.tokens,
      dataDir: config.dataDir,
      dictDir: config.dictDir,
      lexicon: config.lexicon,
      sampleRate: Number.isFinite(Number(config.sampleRate)) ? Number(config.sampleRate) : undefined
    }
  }
}

function sha256OfFile(path: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const hash = createHash('sha256')
    const stream = createReadStream(path)
    stream.on('data', (chunk) => hash.update(chunk))
    stream.on('error', reject)
    stream.on('end', () => resolve(hash.digest('hex')))
  })
}
