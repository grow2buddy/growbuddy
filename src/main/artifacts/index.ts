import { app, BrowserWindow, ipcMain, protocol, shell } from 'electron'
import { execFile } from 'node:child_process'
import { createHash } from 'node:crypto'
import { createReadStream, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { copyFile, chmod, mkdir, mkdtemp, readFile, rm, stat } from 'node:fs/promises'
import { extname } from 'node:path'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { promisify } from 'node:util'
import type {
  ArtifactEnsureResult,
  ArtifactProgress,
  ArtifactStatus
} from '../../shared/types'
import type { ArtifactFileMeta } from './manifest'
import log from '../logger'
import { invalidateAdbPathCache, resolveAdbPath } from '../tvsetup/adb'
import { downloadToFile } from './download'
import {
  getLatestRelease,
  getResourceRelease,
  RELEASES_PAGE,
  type LatestRelease,
  type ReleaseAsset
} from './gitee'
import { pickAsset } from './manifest'

const APK_ASSET = 'GrowBuddyMobile.apk'
const PETS_ASSET = 'pets-models.zip'
/** 诗词素材按年级拆包，避免单个附件超过 Gitee 100MB 上限 */
const POETRY_ASSETS: ReadonlyArray<{ key: string; file: string }> = [
  { key: 'a', file: 'poetry-a.zip' },
  { key: 'b', file: 'poetry-b.zip' },
  { key: 'c', file: 'poetry-c.zip' },
  { key: 'd', file: 'poetry-d.zip' },
  { key: 'e', file: 'poetry-e.zip' },
  { key: 'f', file: 'poetry-f.zip' }
]

/**
 * 发行版附件统一按 `名称-平台-架构` 命名（Windows 额外带 .exe）。
 * 同一份发行版里可同时放 Windows 与 macOS 的二进制，客户端按当前平台取用。
 */
function platformTag(): string {
  const arch = process.arch === 'arm64' ? 'arm64' : 'x64'
  if (process.platform === 'win32') return `win-${arch}`
  if (process.platform === 'darwin') return `darwin-${arch}`
  return `linux-${arch}`
}

function binarySuffix(): string {
  return process.platform === 'win32' ? '.exe' : ''
}

function adbAssetName(): string {
  return `adb-${platformTag()}.zip`
}

function go2rtcAssetName(): string {
  return `go2rtc-${platformTag()}${binarySuffix()}`
}

function ffmpegAssetName(): string {
  return `ffmpeg-${platformTag()}${binarySuffix()}`
}

/** artifacts.json 里的条目只在文件名与当前平台产物一致时才用于校验，避免拿别的平台的哈希去校验 */
function matchingMeta(
  meta: ArtifactFileMeta | undefined,
  file: string
): ArtifactFileMeta | undefined {
  return meta && meta.file === file ? meta : undefined
}

/**
 * 公共资源（adb / go2rtc / ffmpeg / 模型 / 诗词）先在最新版本版附件里找，
 * 找不到再兜底到固定代际号的公共资源发行版；两处都没有时返回 null。
 */
async function resolveCommonAsset(
  release: LatestRelease,
  name: string
): Promise<ReleaseAsset | null> {
  const direct = pickAsset(release.assets, name)
  if (direct) return direct
  const resource = await getResourceRelease()
  return resource ? pickAsset(resource.assets, name) : null
}

const GOOGLE_PLATFORM_TOOLS: Partial<Record<NodeJS.Platform, string>> = {
  win32: 'https://dl.google.com/android/repository/platform-tools-latest-windows.zip',
  darwin: 'https://dl.google.com/android/repository/platform-tools-latest-darwin.zip',
  linux: 'https://dl.google.com/android/repository/platform-tools-latest-linux.zip'
}

const execFileAsync = promisify(execFile)

type ProgressFn = (progress: ArtifactProgress) => void

interface LocalMeta {
  versionName?: string
  versionCode?: number
  sha256?: string
  tag?: string
  downloadedAt?: string
}

function adbBinaryName(): string {
  return process.platform === 'win32' ? 'adb.exe' : 'adb'
}

function adbExtraFiles(): string[] {
  return process.platform === 'win32' ? ['AdbWinApi.dll', 'AdbWinUsbApi.dll'] : []
}

function artifactsRoot(): string {
  return join(app.getPath('userData'), 'artifacts')
}

function adbDir(): string {
  return join(artifactsRoot(), 'adb')
}

function mobileDir(): string {
  return join(artifactsRoot(), 'mobile')
}

function mobileApkPath(): string {
  return join(mobileDir(), APK_ASSET)
}

function go2rtcDir(): string {
  return join(artifactsRoot(), 'go2rtc')
}

function go2rtcBinaryPath(): string {
  return join(go2rtcDir(), process.platform === 'win32' ? 'go2rtc.exe' : 'go2rtc')
}

function petsDir(): string {
  return join(artifactsRoot(), 'pets')
}

function petsReady(): boolean {
  return existsSync(join(petsDir(), 'pets', 'cat', 'animal-cat.glb'))
}

function poetryDir(): string {
  return join(artifactsRoot(), 'poetry')
}

/** 第三方主题缓存目录（预留：后续用户下载的主题包放这里，优先于内置主题）。 */
function themesCacheDir(): string {
  return join(artifactsRoot(), 'themes')
}

/**
 * 内置主题资源根目录。
 * 协议相对路径自带 `themes/` 前缀（如 themes/block-world/cover.webp），因此这里必须指向
 * themes 的上一级：打包态为 resourcesPath（extraResources 解包出 resources/themes/...），
 * 开发态为 public 根（public/themes/...）。旧实现把目录再拼一层 themes，会导致双层目录 404。
 */
function bundledThemesDir(): string {
  if (app.isPackaged) return process.resourcesPath
  const candidates = [
    join(app.getAppPath(), 'src', 'renderer', 'public'),
    join(__dirname, '..', '..', 'src', 'renderer', 'public'),
    join(process.cwd(), 'src', 'renderer', 'public')
  ]
  return candidates.find((dir) => existsSync(dir)) ?? candidates[0]
}

/** 各分片各自就绪标记；下载过的分片写入分片标记，避免重复下载。 */
function poetryMarkPath(key: string): string {
  return join(poetryDir(), `.${key}.done`)
}

function poetryPieceReady(key: string): boolean {
  return existsSync(poetryMarkPath(key))
}

function markPoetryPiece(key: string): void {
  try {
    mkdirSync(poetryDir(), { recursive: true })
    writeFileSync(poetryMarkPath(key), new Date().toISOString(), 'utf8')
  } catch (error) {
    log.warn('写入诗词分片标记失败', error)
  }
}

/** 开发态或已解压内容存在即视为可用；分片下载由 ensurePoetry 逐个补齐。 */
function poetryReady(): boolean {
  const root = poetryDir()
  return (
    existsSync(join(root, 'scenes')) &&
    existsSync(join(root, 'icons')) &&
    existsSync(join(root, 'audio')) &&
    existsSync(join(root, 'audio-lines'))
  )
}

function ffmpegDir(): string {
  return join(artifactsRoot(), 'ffmpeg')
}

function ffmpegCachePath(): string {
  return join(ffmpegDir(), process.platform === 'win32' ? 'ffmpeg.exe' : 'ffmpeg')
}

function bundledFfmpegPath(): string | null {
  const base = app.isPackaged ? process.resourcesPath : join(app.getAppPath(), 'resources')
  const candidate = join(base, 'ffmpeg', process.platform === 'win32' ? 'ffmpeg.exe' : 'ffmpeg')
  return existsSync(candidate) ? candidate : null
}

/** 本地可用的 ffmpeg：优先用户缓存，其次开发态/旧安装包内置目录。 */
export function localFfmpegPath(): string | null {
  const cached = ffmpegCachePath()
  return existsSync(cached) ? cached : bundledFfmpegPath()
}

function emitProgress(progress: ArtifactProgress): void {
  for (const win of BrowserWindow.getAllWindows()) {
    if (!win.isDestroyed()) win.webContents.send('artifacts:progress', progress)
  }
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

/** 非 Windows 平台下载到的二进制需要补上可执行位，否则 spawn 会报 EACCES */
async function ensureExecutable(file: string): Promise<void> {
  if (process.platform === 'win32') return
  try {
    await chmod(file, 0o755)
  } catch (error) {
    log.warn('设置可执行权限失败', file, error)
  }
}

function readMeta(dir: string): LocalMeta | null {
  try {
    const raw = JSON.parse(readFileSync(join(dir, 'meta.json'), 'utf8')) as LocalMeta
    return typeof raw === 'object' && raw ? raw : null
  } catch {
    return null
  }
}

function writeMeta(dir: string, meta: LocalMeta): void {
  try {
    mkdirSync(dir, { recursive: true })
    writeFileSync(join(dir, 'meta.json'), JSON.stringify(meta, null, 2), 'utf8')
  } catch (error) {
    log.warn('写入附加资源元数据失败', error)
  }
}

async function sha256File(file: string): Promise<string> {
  const hash = createHash('sha256')
  const stream = createReadStream(file)
  for await (const chunk of stream) hash.update(chunk as Buffer)
  return hash.digest('hex')
}

async function fileMatches(file: string, meta: { size: number; sha256: string }): Promise<boolean> {
  try {
    const info = await stat(file)
    if (info.size !== meta.size) return false
    return (await sha256File(file)) === meta.sha256.toLowerCase()
  } catch {
    return false
  }
}

function findFile(dir: string, name: string): string | null {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name)
    if (entry.isDirectory()) {
      const found = findFile(full, name)
      if (found) return found
    } else if (entry.name.toLowerCase() === name.toLowerCase()) {
      return full
    }
  }
  return null
}

/** 解压 zip（Windows 自带 tar 支持 zip），把 adb 三件套复制到缓存目录。 */
async function extractAdbZip(zipPath: string, targetDir: string): Promise<void> {
  const work = await mkdtemp(join(tmpdir(), 'growbuddy-adb-'))
  try {
    await execFileAsync('tar', ['-xf', zipPath, '-C', work], {
      timeout: 120_000,
      windowsHide: true
    })
    const binary = findFile(work, adbBinaryName())
    if (!binary) throw new Error('压缩包里没有找到 adb')
    await mkdir(targetDir, { recursive: true })
    const target = join(targetDir, adbBinaryName())
    await copyFile(binary, target)
    await ensureExecutable(target)
    for (const lib of adbExtraFiles()) {
      const found = findFile(work, lib)
      if (found) await copyFile(found, join(targetDir, lib))
    }
  } finally {
    await rm(work, { recursive: true, force: true })
  }
}

function report(
  emit: ProgressFn,
  onProgress: ProgressFn | undefined,
  progress: ArtifactProgress
): void {
  emitProgress(progress)
  onProgress?.(progress)
}

async function extractZipTo(zipPath: string, targetDir: string): Promise<void> {
  await mkdir(targetDir, { recursive: true })
  await execFileAsync('tar', ['-xf', zipPath, '-C', targetDir], {
    timeout: 120_000,
    windowsHide: true
  })
}

function bundledGo2rtcPath(): string | null {
  const base = app.isPackaged ? process.resourcesPath : join(app.getAppPath(), 'resources')
  const candidate = join(base, 'go2rtc', process.platform === 'win32' ? 'go2rtc.exe' : 'go2rtc')
  return existsSync(candidate) ? candidate : null
}

/** 开发态 public 资源根目录：兼容 app.getAppPath() 为项目根或 out/main 的两种情形。 */
function devPublicSubDir(sub: 'pets' | 'poetry'): string {
  const candidates = [
    join(app.getAppPath(), 'src', 'renderer', 'public', sub),
    join(__dirname, '..', '..', 'src', 'renderer', 'public', sub),
    join(process.cwd(), 'src', 'renderer', 'public', sub)
  ]
  return candidates.find((dir) => existsSync(dir)) ?? candidates[0]
}

function devPublicPetsDir(): string {
  return devPublicSubDir('pets')
}

function devPetsReady(): boolean {
  return existsSync(join(devPublicPetsDir(), 'pets', 'cat', 'animal-cat.glb'))
}

function devPublicPoetryDir(): string {
  return devPublicSubDir('poetry')
}

function devPoetryReady(): boolean {
  const root = devPublicPoetryDir()
  return (
    existsSync(join(root, 'scenes')) &&
    existsSync(join(root, 'icons')) &&
    existsSync(join(root, 'audio')) &&
    existsSync(join(root, 'audio-lines'))
  )
}

let adbTask: Promise<ArtifactEnsureResult> | null = null
let mobileTask: Promise<ArtifactEnsureResult> | null = null
let go2rtcTask: Promise<ArtifactEnsureResult> | null = null
let petsTask: Promise<ArtifactEnsureResult> | null = null
let poetryTask: Promise<ArtifactEnsureResult> | null = null
let ffmpegTask: Promise<ArtifactEnsureResult> | null = null

async function runEnsureAdb(onProgress?: ProgressFn): Promise<ArtifactEnsureResult> {
  const existing = resolveAdbPath()
  if (existing) {
    return {
      ok: true,
      path: existing,
      source: existing.startsWith(adbDir()) ? 'cache' : 'local'
    }
  }
  const emit: ProgressFn = (progress) => report(emit, onProgress, progress)

  try {
    const release = await getLatestRelease()
    const assetName = adbAssetName()
    const asset = await resolveCommonAsset(release, assetName)
    if (!asset) throw new Error(`版本版与资源版里都没有找到 ${assetName}`)
    const meta = matchingMeta(release.manifest?.artifacts.adb, assetName)
    const zipPath = join(tmpdir(), `growbuddy-adb-${Date.now()}.zip`)
    emit({
      kind: 'adb',
      phase: 'resolving',
      received: 0,
      total: asset.size,
      source: 'gitee',
      message: '正在准备 adb 下载'
    })
    try {
      await downloadToFile(asset.url, zipPath, {
        expectedSha256: meta?.sha256,
        expectedSize: meta?.size ?? asset.size,
        onProgress: (p) =>
          emit({
            kind: 'adb',
            phase: 'downloading',
            received: p.received,
            total: p.total,
            source: 'gitee'
          })
      })
      emit({
        kind: 'adb',
        phase: 'extracting',
        received: 0,
        total: null,
        source: 'gitee',
        message: '正在解压 adb'
      })
      await extractAdbZip(zipPath, adbDir())
    } finally {
      await rm(zipPath, { force: true })
    }
    const path = join(adbDir(), adbBinaryName())
    if (!existsSync(path)) throw new Error('adb 解压后不可用')
    writeMeta(adbDir(), {
      sha256: meta?.sha256,
      tag: release.tag,
      downloadedAt: new Date().toISOString()
    })
    invalidateAdbPathCache()
    emit({ kind: 'adb', phase: 'done', received: 0, total: null, source: 'gitee' })
    return { ok: true, path, source: 'gitee' }
  } catch (error) {
    log.warn('从 Gitee 下载 adb 失败，尝试 Google 官方 platform-tools', error)
  }

  const googleUrl = GOOGLE_PLATFORM_TOOLS[process.platform]
  if (!googleUrl) {
    return {
      ok: false,
      error: `adb 下载失败。可打开 ${RELEASES_PAGE} 手动下载，或运行 npm run fetch:adb。`
    }
  }
  const zipPath = join(tmpdir(), `platform-tools-${Date.now()}.zip`)
  try {
    emit({
      kind: 'adb',
      phase: 'downloading',
      received: 0,
      total: null,
      source: 'google',
      message: '正在从 Google 下载 adb'
    })
    await downloadToFile(googleUrl, zipPath, {
      onProgress: (p) =>
        emit({
          kind: 'adb',
          phase: 'downloading',
          received: p.received,
          total: p.total,
          source: 'google'
        })
    })
    emit({
      kind: 'adb',
      phase: 'extracting',
      received: 0,
      total: null,
      source: 'google',
      message: '正在解压 adb'
    })
    await extractAdbZip(zipPath, adbDir())
    const path = join(adbDir(), adbBinaryName())
    if (!existsSync(path)) throw new Error('adb 解压后不可用')
    writeMeta(adbDir(), { downloadedAt: new Date().toISOString() })
    invalidateAdbPathCache()
    emit({ kind: 'adb', phase: 'done', received: 0, total: null, source: 'google' })
    return { ok: true, path, source: 'google' }
  } catch (error) {
    log.error('adb 下载失败', error)
    return {
      ok: false,
      error: `adb 下载失败：${errorMessage(error)}。可打开 ${RELEASES_PAGE} 手动下载，或运行 npm run fetch:adb。`
    }
  } finally {
    await rm(zipPath, { force: true })
  }
}

function devApkPath(): string | null {
  if (app.isPackaged) return null
  const candidates = [
    join(process.cwd(), 'resources', 'mobile', APK_ASSET),
    join(process.cwd(), 'android', 'app', 'build', 'outputs', 'apk', 'debug', 'app-debug.apk')
  ]
  return candidates.find((candidate) => existsSync(candidate)) ?? null
}

async function runEnsureMobileApk(onProgress?: ProgressFn): Promise<ArtifactEnsureResult> {
  const emit: ProgressFn = (progress) => report(emit, onProgress, progress)
  const cached = mobileApkPath()
  const localMeta = readMeta(mobileDir())

  let release: LatestRelease | null = null
  try {
    release = await getLatestRelease()
  } catch (error) {
    log.warn('获取 Gitee 最新发行版失败', error)
  }
  const meta = release?.manifest?.artifacts.mobileApk

  // 缓存里若是本地新构建的、比发行版更新的安装包（比如给平板推送内测版），不能被发行版覆盖回旧版
  const cachedCode = localMeta?.versionCode ?? 0
  const releaseCode = meta?.versionCode ?? 0
  const cachedNewer = existsSync(cached) && cachedCode > 0 && cachedCode >= releaseCode

  if (
    existsSync(cached) &&
    (!meta || cachedNewer || (await fileMatches(cached, meta)))
  ) {
    return {
      ok: true,
      path: cached,
      source: 'cache',
      versionName: cachedNewer
        ? localMeta?.versionName ?? meta?.versionName
        : meta?.versionName ?? localMeta?.versionName
    }
  }

  if (release) {
    const asset = pickAsset(release.assets, APK_ASSET)
    if (asset) {
      try {
        emit({
          kind: 'mobile-apk',
          phase: 'resolving',
          received: 0,
          total: asset.size,
          source: 'gitee',
          message: '正在准备手机安装包'
        })
        await downloadToFile(asset.url, cached, {
          expectedSha256: meta?.sha256,
          expectedSize: meta?.size ?? asset.size,
          onProgress: (p) =>
            emit({
              kind: 'mobile-apk',
              phase: 'downloading',
              received: p.received,
              total: p.total,
              source: 'gitee'
            })
        })
        writeMeta(mobileDir(), {
          versionName: meta?.versionName,
          versionCode: meta?.versionCode,
          sha256: meta?.sha256,
          tag: release.tag,
          downloadedAt: new Date().toISOString()
        })
        emit({ kind: 'mobile-apk', phase: 'done', received: 0, total: null, source: 'gitee' })
        return {
          ok: true,
          path: cached,
          source: 'gitee',
          versionName: meta?.versionName
        }
      } catch (error) {
        log.warn('从 Gitee 下载手机安装包失败', error)
      }
    } else {
      log.warn(`最新发行版里没有找到 ${APK_ASSET}`)
    }
  }

  const local = devApkPath()
  if (local) return { ok: true, path: local, source: 'local' }
  if (existsSync(cached)) {
    return { ok: true, path: cached, source: 'cache', versionName: localMeta?.versionName }
  }
  return {
    ok: false,
    error: `没有找到手机安装包，且从 Gitee 下载失败。可打开 ${RELEASES_PAGE} 手动下载 ${APK_ASSET}，或运行 npm run android:apk。`
  }
}

/** 确保 adb 可用：已有内置/SDK 版本直接复用，否则从 Gitee 下载，失败回退 Google。 */
export function ensureAdb(onProgress?: ProgressFn): Promise<ArtifactEnsureResult> {
  if (!adbTask) {
    adbTask = runEnsureAdb(onProgress).finally(() => {
      adbTask = null
    })
  }
  return adbTask
}

/** 确保手机安装包可用：缓存优先，缺失时从 Gitee 下载并校验。 */
export function ensureMobileApk(onProgress?: ProgressFn): Promise<ArtifactEnsureResult> {
  if (!mobileTask) {
    mobileTask = runEnsureMobileApk(onProgress).finally(() => {
      mobileTask = null
    })
  }
  return mobileTask
}

async function runEnsureGo2rtc(onProgress?: ProgressFn): Promise<ArtifactEnsureResult> {
  const emit: ProgressFn = (progress) => report(emit, onProgress, progress)
  const existing = existsSync(go2rtcBinaryPath()) ? go2rtcBinaryPath() : bundledGo2rtcPath()
  if (existing) return { ok: true, path: existing, source: 'local' }

  try {
    const release = await getLatestRelease()
    const assetName = go2rtcAssetName()
    const asset = await resolveCommonAsset(release, assetName)
    if (!asset) throw new Error(`版本版与资源版里都没有找到 ${assetName}`)
    const meta = matchingMeta(release.manifest?.artifacts.go2rtc, assetName)
    emit({
      kind: 'go2rtc',
      phase: 'resolving',
      received: 0,
      total: asset.size,
      source: 'gitee',
      message: '正在准备 go2rtc'
    })
    await downloadToFile(asset.url, go2rtcBinaryPath(), {
      expectedSha256: meta?.sha256,
      expectedSize: meta?.size ?? asset.size,
      onProgress: (p) =>
        emit({
          kind: 'go2rtc',
          phase: 'downloading',
          received: p.received,
          total: p.total,
          source: 'gitee'
        })
    })
    await ensureExecutable(go2rtcBinaryPath())
    writeMeta(go2rtcDir(), {
      sha256: meta?.sha256,
      tag: release.tag,
      downloadedAt: new Date().toISOString()
    })
    emit({ kind: 'go2rtc', phase: 'done', received: 0, total: null, source: 'gitee' })
    return { ok: true, path: go2rtcBinaryPath(), source: 'gitee' }
  } catch (error) {
    log.error('go2rtc 下载失败', error)
    return {
      ok: false,
      error: `go2rtc 下载失败：${errorMessage(error)}。可打开 ${RELEASES_PAGE} 手动下载 ${go2rtcAssetName()}。`
    }
  }
}

async function runEnsurePets(onProgress?: ProgressFn): Promise<ArtifactEnsureResult> {
  const emit: ProgressFn = (progress) => report(emit, onProgress, progress)
  if (petsReady()) return { ok: true, path: petsDir(), source: 'cache' }
  if (!app.isPackaged && devPetsReady()) return { ok: true, path: petsDir(), source: 'local' }

  try {
    const release = await getLatestRelease()
    const asset = await resolveCommonAsset(release, PETS_ASSET)
    if (!asset) throw new Error(`版本版与资源版里都没有找到 ${PETS_ASSET}`)
    const meta = release.manifest?.artifacts.pets
    const zipPath = join(tmpdir(), `growbuddy-pets-${Date.now()}.zip`)
    emit({
      kind: 'pets',
      phase: 'resolving',
      received: 0,
      total: asset.size,
      source: 'gitee',
      message: '正在准备养成物模型'
    })
    try {
      await downloadToFile(asset.url, zipPath, {
        expectedSha256: meta?.sha256,
        expectedSize: meta?.size ?? asset.size,
        onProgress: (p) =>
          emit({
            kind: 'pets',
            phase: 'downloading',
            received: p.received,
            total: p.total,
            source: 'gitee'
          })
      })
      emit({
        kind: 'pets',
        phase: 'extracting',
        received: 0,
        total: null,
        source: 'gitee',
        message: '正在解压养成物模型'
      })
      await extractZipTo(zipPath, petsDir())
    } finally {
      await rm(zipPath, { force: true })
    }
    if (!petsReady()) throw new Error('养成物模型解压后不完整')
    writeMeta(petsDir(), {
      sha256: meta?.sha256,
      tag: release.tag,
      downloadedAt: new Date().toISOString()
    })
    emit({ kind: 'pets', phase: 'done', received: 0, total: null, source: 'gitee' })
    return { ok: true, path: petsDir(), source: 'gitee' }
  } catch (error) {
    log.warn('养成物模型下载失败', error)
    return {
      ok: false,
      error: `养成物模型下载失败：${errorMessage(error)}。可打开 ${RELEASES_PAGE} 手动下载 ${PETS_ASSET}。`
    }
  }
}

/** 确保 go2rtc 可用：本地已存在直接复用，否则从 Gitee 发行版下载。 */
export function ensureGo2rtc(onProgress?: ProgressFn): Promise<ArtifactEnsureResult> {
  if (!go2rtcTask) {
    go2rtcTask = runEnsureGo2rtc(onProgress).finally(() => {
      go2rtcTask = null
    })
  }
  return go2rtcTask
}

async function runEnsureFfmpeg(onProgress?: ProgressFn): Promise<ArtifactEnsureResult> {
  const emit: ProgressFn = (progress) => report(emit, onProgress, progress)
  const cached = ffmpegCachePath()
  if (existsSync(cached)) return { ok: true, path: cached, source: 'cache' }
  const bundled = bundledFfmpegPath()
  if (bundled) return { ok: true, path: bundled, source: 'local' }

  try {
    const release = await getLatestRelease()
    const assetName = ffmpegAssetName()
    const asset = await resolveCommonAsset(release, assetName)
    if (!asset) throw new Error(`版本版与资源版里都没有找到 ${assetName}`)
    const meta = matchingMeta(release.manifest?.artifacts.ffmpeg, assetName)
    emit({
      kind: 'ffmpeg',
      phase: 'resolving',
      received: 0,
      total: asset.size,
      source: 'gitee',
      message: '正在准备 ffmpeg'
    })
    await downloadToFile(asset.url, cached, {
      expectedSha256: meta?.sha256,
      expectedSize: meta?.size ?? asset.size,
      onProgress: (p) =>
        emit({
          kind: 'ffmpeg',
          phase: 'downloading',
          received: p.received,
          total: p.total,
          source: 'gitee'
        })
    })
    await ensureExecutable(cached)
    writeMeta(ffmpegDir(), {
      sha256: meta?.sha256,
      tag: release.tag,
      downloadedAt: new Date().toISOString()
    })
    emit({ kind: 'ffmpeg', phase: 'done', received: 0, total: null, source: 'gitee' })
    return { ok: true, path: cached, source: 'gitee' }
  } catch (error) {
    log.error('ffmpeg 下载失败', error)
    const hint =
      process.platform === 'darwin'
        ? '也可在终端执行 brew install ffmpeg 后直接使用系统版本'
        : `可打开 ${RELEASES_PAGE} 手动下载 ${ffmpegAssetName()}`
    return {
      ok: false,
      error: `ffmpeg 下载失败：${errorMessage(error)}。${hint}`
    }
  }
}

/** 确保 ffmpeg 可用：缓存优先，缺失时从 Gitee 发行版按需下载。 */
export function ensureFfmpeg(onProgress?: ProgressFn): Promise<ArtifactEnsureResult> {
  if (!ffmpegTask) {
    ffmpegTask = runEnsureFfmpeg(onProgress).finally(() => {
      ffmpegTask = null
    })
  }
  return ffmpegTask
}

/** 确保养成物 3D 模型可用：本地已存在直接复用，否则从 Gitee 发行版下载并解压。 */
export function ensurePets(onProgress?: ProgressFn): Promise<ArtifactEnsureResult> {
  if (!petsTask) {
    petsTask = runEnsurePets(onProgress).finally(() => {
      petsTask = null
    })
  }
  return petsTask
}

async function downloadPoetryPiece(
  release: LatestRelease,
  piece: { key: string; file: string },
  emit: ProgressFn
): Promise<void> {
  const meta = release.manifest?.artifacts.poetry?.[piece.key]
  const asset = await resolveCommonAsset(release, piece.file)
  if (!asset) throw new Error(`版本版与资源版里都没有找到 ${piece.file}`)
  const zipPath = join(tmpdir(), `growbuddy-poetry-${piece.key}-${Date.now()}.zip`)
  emit({
    kind: 'poetry',
    phase: 'resolving',
    received: 0,
    total: asset.size,
    source: 'gitee',
    message: `正在准备古诗词素材（${piece.key}）`
  })
  try {
    await downloadToFile(asset.url, zipPath, {
      expectedSha256: meta?.sha256,
      expectedSize: meta?.size ?? asset.size,
      onProgress: (p) =>
        emit({
          kind: 'poetry',
          phase: 'downloading',
          received: p.received,
          total: p.total,
          source: 'gitee'
        })
    })
    emit({
      kind: 'poetry',
      phase: 'extracting',
      received: 0,
      total: null,
      source: 'gitee',
      message: `正在解压古诗词素材（${piece.key}）`
    })
    await extractZipTo(zipPath, poetryDir())
    markPoetryPiece(piece.key)
  } finally {
    await rm(zipPath, { force: true })
  }
}

async function runEnsurePoetry(onProgress?: ProgressFn): Promise<ArtifactEnsureResult> {
  const emit: ProgressFn = (progress) => report(emit, onProgress, progress)
  if (POETRY_ASSETS.every((piece) => poetryPieceReady(piece.key))) {
    return { ok: true, path: poetryDir(), source: 'cache' }
  }
  if (!app.isPackaged && devPoetryReady()) return { ok: true, path: poetryDir(), source: 'local' }

  try {
    const release = await getLatestRelease()
    const pending = POETRY_ASSETS.filter((piece) => !poetryPieceReady(piece.key))
    for (const piece of pending) {
      await downloadPoetryPiece(release, piece, emit)
    }
    if (!poetryReady()) throw new Error('古诗词素材解压后不完整')
    writeMeta(poetryDir(), { tag: release.tag, downloadedAt: new Date().toISOString() })
    emit({ kind: 'poetry', phase: 'done', received: 0, total: null, source: 'gitee' })
    return { ok: true, path: poetryDir(), source: 'gitee' }
  } catch (error) {
    log.warn('古诗词素材下载失败', error)
    const files = POETRY_ASSETS.map((piece) => piece.file).join('、')
    return {
      ok: false,
      error: `古诗词素材下载失败：${errorMessage(error)}。可打开 ${RELEASES_PAGE} 手动下载 ${files}。`
    }
  }
}

/** 确保古诗词素材可用：本地已存在直接复用，否则从 Gitee 发行版下载并解压。 */
export function ensurePoetry(onProgress?: ProgressFn): Promise<ArtifactEnsureResult> {
  if (!poetryTask) {
    poetryTask = runEnsurePoetry(onProgress).finally(() => {
      poetryTask = null
    })
  }
  return poetryTask
}

export function artifactsStatus(): ArtifactStatus {
  const adbPath = resolveAdbPath()
  const cached = mobileApkPath()
  const local = devApkPath()
  const apkPath = existsSync(cached) ? cached : local
  const go2rtcPath = existsSync(go2rtcBinaryPath()) ? go2rtcBinaryPath() : bundledGo2rtcPath()
  const ffmpegPath = localFfmpegPath()
  return {
    adb: { ready: Boolean(adbPath), path: adbPath ?? undefined },
    mobileApk: {
      ready: Boolean(apkPath),
      path: apkPath ?? undefined,
      versionName: readMeta(mobileDir())?.versionName
    },
    go2rtc: { ready: Boolean(go2rtcPath), path: go2rtcPath ?? undefined },
    pets: {
      ready: petsReady() || (!app.isPackaged && devPetsReady()),
      path: petsReady() ? petsDir() : undefined
    },
    poetry: {
      ready: poetryReady() || (!app.isPackaged && devPoetryReady()),
      path: poetryReady() ? poetryDir() : undefined
    },
    ffmpeg: { ready: Boolean(ffmpegPath), path: ffmpegPath ?? undefined },
    releaseUrl: RELEASES_PAGE
  }
}

const PETS_MIME: Record<string, string> = {
  '.glb': 'model/gltf-binary',
  '.gltf': 'model/gltf+json',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp'
}

const THEME_MIME: Record<string, string> = {
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg'
}

const POETRY_MIME: Record<string, string> = {
  '.webp': 'image/webp',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav'
}

const CORS_HEADERS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*'
}

function notFoundResponse(): Response {
  return new Response('Not found', {
    status: 404,
    headers: { ...CORS_HEADERS, 'Content-Type': 'text/plain; charset=UTF-8' }
  })
}

interface ServeArtifactOptions {
  /** 协议名，仅用于日志定位，如 app-pets / app-themes */
  scheme: string
  /** 优先读取的用户数据缓存目录 */
  cacheDir: string
  /** 缓存未命中时依次回退的内置目录（开发态 public、打包态 resources 等） */
  fallbackDirs: string[]
  mime: Record<string, string>
}

/**
 * 通用静态资源协议：优先用户数据缓存目录，再按回退目录依次查找。
 * 未命中 / 读盘失败都会写入主进程日志；失败响应同样带 CORS 头，
 * 避免浏览器把 404 误报成 “CORS error”，掩盖真实原因。
 */
async function serveArtifact(request: Request, options: ServeArtifactOptions): Promise<Response> {
  const { scheme, cacheDir, fallbackDirs, mime } = options
  try {
    const url = new URL(request.url)
    const pathname = decodeURIComponent(url.pathname).replace(/^\/+/, '')
    const host = decodeURIComponent(url.host)
    // app-pets://models/... 与 app-poetry://assets/... 用虚拟 host，直接取 pathname；
    // 若未带虚拟 host（如 app-poetry://icons/...），把 host 拼回相对路径。
    const relative =
      host && host !== 'models' && host !== 'assets'
        ? pathname
          ? `${host}/${pathname}`
          : host
        : pathname
    if (!relative || relative.includes('..')) {
      log.warn(`[${scheme}] 非法资源路径`, { relative })
      return notFoundResponse()
    }

    let target = ''
    const searched: string[] = []
    for (const base of [cacheDir, ...fallbackDirs]) {
      const candidate = join(base, relative)
      searched.push(candidate)
      if (existsSync(candidate)) {
        target = candidate
        break
      }
    }
    if (!target) {
      log.warn(`[${scheme}] 资源未找到`, { relative, searched })
      return notFoundResponse()
    }

    const data = await readFile(target)
    return new Response(data, {
      status: 200,
      headers: {
        'Content-Type': mime[extname(target).toLowerCase()] ?? 'application/octet-stream',
        ...CORS_HEADERS,
        'Cache-Control': 'public, max-age=31536000'
      }
    })
  } catch (error) {
    log.error(`[${scheme}] 读取附加资源失败`, error)
    return new Response('Internal error', {
      status: 500,
      headers: { ...CORS_HEADERS, 'Content-Type': 'text/plain; charset=UTF-8' }
    })
  }
}

/** 养成物模型独立协议：读取用户数据目录，开发态回退到 public/pets。 */
function registerPetsProtocol(): void {
  protocol.handle('app-pets', (request) =>
    serveArtifact(request, {
      scheme: 'app-pets',
      cacheDir: petsDir(),
      fallbackDirs: app.isPackaged ? [] : [devPublicPetsDir()],
      mime: PETS_MIME
    })
  )
}

/** 古诗词素材独立协议：读取用户数据目录，开发态回退到 public/poetry。 */
function registerPoetryProtocol(): void {
  protocol.handle('app-poetry', (request) =>
    serveArtifact(request, {
      scheme: 'app-poetry',
      cacheDir: poetryDir(),
      fallbackDirs: app.isPackaged ? [] : [devPublicPoetryDir()],
      mime: POETRY_MIME
    })
  )
}

/** 主题封面与碎片贴图协议：缓存目录优先，回退到内置主题资源根。 */
function registerThemesProtocol(): void {
  protocol.handle('app-themes', (request) =>
    serveArtifact(request, {
      scheme: 'app-themes',
      cacheDir: themesCacheDir(),
      fallbackDirs: [bundledThemesDir()],
      mime: THEME_MIME
    })
  )
}

let registered = false

export function registerArtifactsIpc(): void {
  if (registered) return
  registered = true
  registerPetsProtocol()
  registerPoetryProtocol()
  registerThemesProtocol()
  ipcMain.handle('artifacts:status', () => artifactsStatus())
  ipcMain.handle('artifacts:ensure-adb', () => ensureAdb())
  ipcMain.handle('artifacts:ensure-mobile-apk', () => ensureMobileApk())
  ipcMain.handle('artifacts:ensure-pets', () => ensurePets())
  ipcMain.handle('artifacts:ensure-poetry', () => ensurePoetry())
  ipcMain.handle('artifacts:open-release-page', async () => {
    await shell.openExternal(RELEASES_PAGE)
  })
}
