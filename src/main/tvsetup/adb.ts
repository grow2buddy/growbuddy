import { execFile } from 'node:child_process'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { app } from 'electron'
import log from '../logger'
import {
  adbErrorHint,
  parseAdbVersion,
  parseConnectResult,
  parseDevices,
  parseInstallOutput,
  parsePackageVersion,
  type AdbConnectResult,
  type AdbDeviceInfo,
  type AdbInstallResult
} from './adbParse'

const TV_PACKAGE = 'com.growbuddy.tv'

export interface AdbResult {
  code: number
  stdout: string
  stderr: string
  timedOut?: boolean
}

function binaryName(): string {
  return process.platform === 'win32' ? 'adb.exe' : 'adb'
}

function sdkAdbPath(): string[] {
  const roots = [process.env.ANDROID_HOME, process.env.ANDROID_SDK_ROOT].filter(
    (value): value is string => Boolean(value)
  )
  const localAppData = process.env.LOCALAPPDATA
  if (localAppData) roots.push(join(localAppData, 'Android', 'Sdk'))
  return roots.map((root) => join(root, 'platform-tools', binaryName()))
}

function pathAdb(): string | null {
  const name = binaryName()
  const entries = (process.env.PATH ?? '').split(process.platform === 'win32' ? ';' : ':')
  for (const entry of entries) {
    if (!entry) continue
    const candidate = join(entry, name)
    if (existsSync(candidate)) return candidate
  }
  return null
}

let cachedAdbPath: string | null | undefined

/** 下载完成后需要让缓存失效，重新按新目录查找。 */
export function invalidateAdbPathCache(): void {
  cachedAdbPath = undefined
}

function downloadedAdbPath(): string | null {
  try {
    return join(app.getPath('userData'), 'artifacts', 'adb', binaryName())
  } catch {
    return null
  }
}

export function resolveAdbPath(): string | null {
  if (cachedAdbPath !== undefined) return cachedAdbPath
  const resourcesPath = (process as unknown as { resourcesPath?: string }).resourcesPath
  const candidates = [
    ...(resourcesPath ? [join(resourcesPath, 'adb', binaryName())] : []),
    downloadedAdbPath(),
    join(process.cwd(), 'resources', 'adb', binaryName()),
    join(__dirname, '../../../resources/adb', binaryName()),
    ...sdkAdbPath(),
    pathAdb()
  ].filter((value): value is string => Boolean(value))
  cachedAdbPath = candidates.find((candidate) => existsSync(candidate)) ?? null
  return cachedAdbPath
}

export function hasAdb(): boolean {
  return resolveAdbPath() !== null
}

function run(args: string[], timeoutMs = 20_000): Promise<AdbResult> {
  const adb = resolveAdbPath()
  if (!adb) {
    return Promise.resolve({
      code: -1,
      stdout: '',
      stderr: '没有找到 adb，请在设置页点击「下载 adb」，或运行 npm run fetch:adb'
    })
  }
  return new Promise((resolve) => {
    execFile(
      adb,
      args,
      { windowsHide: true, encoding: 'utf8', timeout: timeoutMs, maxBuffer: 8 * 1024 * 1024 },
      (error, stdout, stderr) => {
        const code =
          typeof (error as { code?: unknown } | null)?.code === 'number'
            ? ((error as { code: number }).code as number)
            : error
              ? 1
              : 0
        resolve({
          code,
          stdout: stdout ?? '',
          stderr: stderr ?? '',
          timedOut: Boolean((error as { killed?: boolean } | null)?.killed)
        })
      }
    )
  })
}

let startServerPromise: Promise<void> | null = null

export async function ensureAdbServer(): Promise<void> {
  if (!startServerPromise) {
    startServerPromise = run(['start-server'], 20_000).then((result) => {
      if (result.code !== 0) {
        log.warn('adb start-server failed', result.stderr.trim())
        // adb 还没下载下来时启动会失败，允许下载完成后重试
        startServerPromise = null
      }
    })
  }
  return startServerPromise
}

export async function adbVersion(): Promise<string> {
  const result = await run(['version'], 10_000)
  return parseAdbVersion(`${result.stdout}\n${result.stderr}`)
}

export async function listDevices(): Promise<AdbDeviceInfo[]> {
  await ensureAdbServer()
  const result = await run(['devices', '-l'], 10_000)
  return parseDevices(result.stdout)
}

export async function connect(host: string, port = 5555): Promise<AdbConnectResult> {
  await ensureAdbServer()
  const result = await run(['connect', `${host}:${port}`], 20_000)
  return parseConnectResult(`${result.stdout}\n${result.stderr}`)
}

export async function disconnect(serial: string): Promise<void> {
  await run(['disconnect', serial], 10_000)
}

export async function deviceProps(
  serial: string
): Promise<{ model: string; androidVersion: string; manufacturer: string }> {
  const read = async (key: string): Promise<string> => {
    const result = await run(['-s', serial, 'shell', 'getprop', key], 10_000)
    return result.stdout.trim()
  }
  const model = await read('ro.product.model')
  const androidVersion = await read('ro.build.version.release')
  const manufacturer = await read('ro.product.manufacturer')
  return { model, androidVersion, manufacturer }
}

export async function installedVersion(serial: string, packageName = TV_PACKAGE): Promise<string> {
  const result = await run(['-s', serial, 'shell', 'dumpsys', 'package', packageName], 20_000)
  return parsePackageVersion(result.stdout)
}

export async function installApk(serial: string, apkPath: string): Promise<AdbInstallResult> {
  const result = await run(['-s', serial, 'install', '-r', '-d', apkPath], 120_000)
  const combined = `${result.stdout}\n${result.stderr}`
  if (result.timedOut) {
    return { ok: false, hint: '安装超时；请检查手机是否弹出安装确认' }
  }
  const parsed = parseInstallOutput(combined)
  if (!parsed.ok) log.warn('tv install failed', combined.trim())
  return parsed
}

export async function uninstallApk(serial: string, packageName = TV_PACKAGE): Promise<void> {
  await run(['-s', serial, 'uninstall', packageName], 30_000)
}

export async function launchTvApp(serial: string, server: string, token: string): Promise<void> {
  await run(['-s', serial, 'shell', 'am', 'force-stop', TV_PACKAGE], 10_000)
  await run(
    [
      '-s',
      serial,
      'shell',
      'am',
      'start',
      '-n',
      `${TV_PACKAGE}/.MainActivity`,
      '--es',
      'server',
      server,
      '--es',
      'token',
      token
    ],
    15_000
  )
}

export function installHint(text: string): string {
  return adbErrorHint(text)
}

export { TV_PACKAGE }
