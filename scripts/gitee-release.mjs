// 创建 Gitee 发行版并上传桌面安装包（Windows + macOS）、手机 APK、adb 压缩包与校验清单。
// 在 macOS 上直接运行（或传入 --mac-only）时，自动进入 macOS 补传模式：
// 仅上传 release/ 中的 macOS 安装包并合并更新远端 artifacts.json，不影响已有 Windows / Android 附件。
// 用法：GITEE_TOKEN=xxx npm run release:gitee -- [--dry-run] [--tag v1.16.0] [--notes <file>]
//        [--mac-only] [--skip-installer] [--force] [--prerelease] [--help]
import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { createReadStream } from 'node:fs'
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  rmSync,
  statSync,
  writeFileSync
} from 'node:fs'
import { basename, dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { runReleaseCheck } from './release-check.mjs'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const OWNER = process.env.GITEE_OWNER ?? 'growbuddy'
const REPO = 'growbuddy'
const API = `https://gitee.com/api/v5/repos/${OWNER}/${REPO}`
const RELEASES_PAGE = `https://gitee.com/${OWNER}/${REPO}/releases`
const MAX_ATTACHMENT = 100 * 1024 * 1024
/** 公共资源独立存放的资源发行版代际号，与客户端 RESOURCE_TAG 保持一致 */
const RESOURCE_TAG = 'resources-1'

const PKG = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'))
const PRODUCT_NAME = PKG.build?.productName ?? '宝贝快长大'
const VERSION = PKG.version
/** GitHub 镜像上 Windows 安装包的固定 ASCII 文件名（与 github-release.mjs 保持一致） */
const GITHUB_INSTALLER_NAME = `GrowBuddy-Setup-${VERSION}.exe`

/** 读取项目根目录下被 git 忽略的 .env.local / .env，避免把令牌写进命令行或仓库。 */
function loadLocalEnv() {
  for (const name of ['.env.local', '.env']) {
    const file = join(ROOT, name)
    if (!existsSync(file)) continue
    for (const line of readFileSync(file, 'utf8').split(/\r?\n/)) {
      const match = /^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/.exec(line)
      if (!match) continue
      let value = match[2]
      if (
        (value.startsWith('"') && value.endsWith('"')) ||
        (value.startsWith("'") && value.endsWith("'"))
      ) {
        value = value.slice(1, -1)
      }
      if (!process.env[match[1]]) process.env[match[1]] = value
    }
  }
}

loadLocalEnv()

const argv = process.argv.slice(2)
const hasFlag = (name) => argv.includes(name)
const argValue = (name) => {
  const index = argv.indexOf(name)
  return index >= 0 ? argv[index + 1] : undefined
}

if (hasFlag('--help')) {
  console.log(`用法：GITEE_TOKEN=xxx npm run release:gitee -- [选项]

选项：
  --dry-run           只校验产物并打印清单，不调用 Gitee API
  --tag <tag>         发行版标签，默认 v${VERSION}
  --notes <file>      用文件内容作为发行说明（默认取 changelog.ts）
  --mac-only          仅上传 macOS 安装包并合并更新远端 artifacts.json（macOS 平台默认开启）
  --skip-installer    不上传 Windows 安装包，只补 APK / adb / 清单
  --force             删除发行版中同名旧附件后重新上传
  --prerelease        标记为预发行
  --help              显示帮助

前置：GITEE_TOKEN 需要 projects 权限；安装包用 npm run dist 生成，APK 用 npm run android:apk 生成。
macOS 安装包在 Mac 上用 npm run dist:mac 生成，把 *.dmg 或 *-mac-*.zip 复制到 release/ 后运行本脚本即可一并上传。`)
  process.exit(0)
}

const dryRun = hasFlag('--dry-run')
const macOnly = hasFlag('--mac-only') || process.platform === 'darwin'
const skipInstaller = hasFlag('--skip-installer')
const force = hasFlag('--force')
const prerelease = hasFlag('--prerelease')
const tag = argValue('--tag') ?? `v${VERSION}`
const notesFile = argValue('--notes')
const token = process.env.GITEE_TOKEN?.trim() ?? ''

// 版本门禁：package.json / shared/version.ts / 更新日志必须一致，否则不继续发版。
if (runReleaseCheck(['--root', ROOT, '--tag', tag]) !== 0) process.exit(1)

function fail(message) {
  console.error(`\n❌ ${message}`)
  process.exit(1)
}

function log(message) {
  console.log(message)
}

/** 读取 GitHub 脚本回写的附件直链映射：{ [assetName]: { url, size } }。 */
function loadGithubMirror() {
  const mapPath = join(ROOT, 'release', 'github-assets.json')
  if (!existsSync(mapPath)) return {}
  try {
    const parsed = JSON.parse(readFileSync(mapPath, 'utf8'))
    return parsed && typeof parsed === 'object' ? parsed : {}
  } catch {
    return {}
  }
}

async function sha256File(file) {
  const hash = createHash('sha256')
  for await (const chunk of createReadStream(file)) hash.update(chunk)
  return hash.digest('hex')
}

function formatSize(bytes) {
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`
}

function releaseNotes() {
  if (notesFile) {
    const file = join(ROOT, notesFile)
    if (!existsSync(file)) fail(`找不到说明文件：${file}`)
    return readFileSync(file, 'utf8').trim()
  }

  const source = readFileSync(join(ROOT, 'src/renderer/src/lib/changelog.ts'), 'utf8')
  const blockRe = /version:\s*'([^']+)',\s*date:\s*'([^']+)',\s*items:\s*\[([\s\S]*?)\]/g
  let entry = null
  for (const match of source.matchAll(blockRe)) {
    if (match[1] !== VERSION) continue
    const items = []
    for (const item of match[3].matchAll(/'([^'\\]*(?:\\.[^'\\]*)*)'/g)) {
      const text = item[1].replace(/\\'/g, "'").trim()
      if (text) items.push(text)
    }
    entry = { version: match[1], date: match[2], items }
    break
  }
  if (!entry) fail(`changelog.ts 里没有找到 v${VERSION} 的条目，可用 --notes <file> 指定发行说明`)

  const lines = [`## ${PRODUCT_NAME} v${entry.version}`, '', `发布日期：${entry.date}`, '']
  for (const item of entry.items) lines.push(`- ${item}`)
  return lines.join('\n')
}

function findInstaller() {
  const dir = join(ROOT, 'release')
  if (!existsSync(dir)) fail('release/ 目录不存在，请先运行 npm run dist')
  const expected = join(dir, `${PRODUCT_NAME} Setup ${VERSION}.exe`)
  if (existsSync(expected)) return expected
  const candidates = readdirSync(dir)
    .filter((name) => name.startsWith(`${PRODUCT_NAME} Setup`) && name.endsWith('.exe'))
    .map((name) => join(dir, name))
    .sort((a, b) => statSync(b).mtimeMs - statSync(a).mtimeMs)
  if (candidates.length === 0) fail('没有找到安装包，请先运行 npm run dist')
  log(`⚠️ 未找到 ${basename(expected)}，改用最新安装包：${basename(candidates[0])}`)
  return candidates[0]
}

/** macOS 包在 Mac 上由 npm run dist:mac 生成，把 dmg / zip 放到 release/ 即可随本次发行一起上传 */
function macArchLabel(name) {
  if (/universal/i.test(name)) return '通用'
  if (/arm64|aarch64/i.test(name)) return 'Apple Silicon'
  if (/x64|intel/i.test(name)) return 'Intel'
  return '未标注架构'
}

function macArch(name) {
  if (/arm64|aarch64/i.test(name)) return 'arm64'
  if (/x64|x86_64|intel/i.test(name)) return 'x64'
  return null
}

function findMacPackages() {
  const dir = join(ROOT, 'release')
  if (!existsSync(dir)) return []
  return readdirSync(dir)
    .filter((name) => /\.dmg$/i.test(name) || (/mac/i.test(name) && /\.zip$/i.test(name)))
    .map((name) => join(dir, name))
    .sort((a, b) => a.localeCompare(b))
}

function ensureAdbFiles() {
  const dir = join(ROOT, 'resources', 'adb')
  const binary = process.platform === 'win32' ? 'adb.exe' : 'adb'
  if (!existsSync(join(dir, binary))) {
    log('resources/adb 不完整，正在执行 npm run fetch:adb …')
    execFileSync(process.execPath, [join(ROOT, 'scripts', 'fetch-adb.mjs')], { stdio: 'inherit' })
  }
  if (!existsSync(join(dir, binary))) fail('adb 仍然缺失，请检查网络后重试 npm run fetch:adb')
  return dir
}

function zipDirectory(sourceDir, target) {
  if (process.platform !== 'win32') {
    fail('发布脚本目前只在 Windows 上生成压缩包')
  }
  if (!existsSync(sourceDir)) fail(`找不到要打包的目录：${sourceDir}`)
  rmSync(target, { force: true })
  const command = `Compress-Archive -Path '${join(sourceDir, '*')}' -DestinationPath '${target}' -Force`
  execFileSync('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-Command', command], {
    stdio: 'inherit'
  })
  if (!existsSync(target)) fail(`压缩包生成失败：${target}`)
  return target
}

/** 递归复制目录（诗词场景图按关卡目录拆分时使用）。 */
function copyTree(src, dest) {
  mkdirSync(dest, { recursive: true })
  for (const entry of readdirSync(src, { withFileTypes: true })) {
    const from = join(src, entry.name)
    const to = join(dest, entry.name)
    if (entry.isDirectory()) copyTree(from, to)
    else copyFileSync(from, to)
  }
}

/** 诗词关卡前缀 → 分片。按年级与实测体积均衡拆 6 包，单包控制在 100MB 内；core 内置关卡归入 a 包。 */
const POETRY_PIECES = [
  { key: 'a', file: 'poetry-a.zip', prefixes: ['g1', 'g2', 'g3'] },
  { key: 'b', file: 'poetry-b.zip', prefixes: ['g4', 'g5', 'g6'] },
  { key: 'c', file: 'poetry-c.zip', prefixes: ['m1', 'm2'] },
  { key: 'd', file: 'poetry-d.zip', prefixes: ['m3'] },
  { key: 'e', file: 'poetry-e.zip', prefixes: ['h1', 'h2'] },
  { key: 'f', file: 'poetry-f.zip', prefixes: ['h3'] }
]

function stagePrefix(stageId) {
  const match = /^poem_([a-z]+\d?)_/.exec(stageId)
  return match ? match[1] : null
}

/** 把诗词素材按学段前缀拆到临时目录后分别压缩；core 内置关卡归入 upper 包。 */
function zipPoetryPieces() {
  const sourceRoot = join(ROOT, 'src', 'renderer', 'public', 'poetry')
  const tmpRoot = join(ROOT, 'release', '.poetry-split')
  rmSync(tmpRoot, { recursive: true, force: true })

  const groups = Object.fromEntries(POETRY_PIECES.map((piece) => [piece.key, []]))
  groups.a.push('open', 'land', 'home', 'frontier', 'song', 'fusion', 'boss', 'opt')

  // 收集每首诗对应的关卡目录名（scenes 下按 stageId 建目录）与音频文件名前缀
  const sceneDirs = existsSync(join(sourceRoot, 'scenes'))
    ? readdirSync(join(sourceRoot, 'scenes'), { withFileTypes: true })
        .filter((entry) => entry.isDirectory())
        .map((entry) => entry.name)
    : []
  const pieceOfStage = (stageId) => {
    const prefix = stagePrefix(stageId)
    if (!prefix) return 'a'
    return POETRY_PIECES.find((item) => item.prefixes.some((p) => prefix === p || prefix.startsWith(p)))?.key ?? 'a'
  }
  for (const dir of sceneDirs) {
    groups[pieceOfStage(dir)].push(dir)
  }

  const outputs = []
  for (const piece of POETRY_PIECES) {
    const stageIds = groups[piece.key]
    console.log(`DEBUG ${piece.key}: ${stageIds.length} 首`, stageIds.slice(0, 4), '| sample prefix=', stageIds[0] ? stagePrefix(stageIds[0]) : '-')
    const stageSet = new Set(stageIds)
    const pieceDir = join(tmpRoot, piece.key)
    mkdirSync(pieceDir, { recursive: true })

    const copyMatching = (subDir, matchStageDir, isTree) => {
      const src = join(sourceRoot, subDir)
      if (!existsSync(src)) return
      const dest = join(pieceDir, subDir)
      mkdirSync(dest, { recursive: true })
      for (const entry of readdirSync(src, { withFileTypes: true })) {
        if (!matchStageDir(entry.name, entry.isDirectory())) continue
        const from = join(src, entry.name)
        const to = join(dest, entry.name)
        if (isTree && entry.isDirectory()) copyTree(from, to)
        else copyFileSync(from, to)
      }
    }

    copyMatching('scenes', (name, isDir) => isDir && stageSet.has(name), true)
    copyMatching('audio', (name) => {
      const stem = name.replace(/\.mp3$/, '')
      return stageSet.has(stem)
    })
    copyMatching('audio-lines', (name, isDir) => isDir && stageSet.has(name), true)
    copyMatching('icons', (name) => {
      const stem = name.replace(/\.(png|webp|jpg)$/, '')
      return stageSet.has(stem)
    })

    // 吉祥物与通用音效随任意分片都带一份，保证各端离线可用
    for (const coreFile of ['cat-peek.png', 'cat-study.webp']) {
      const src = join(sourceRoot, coreFile)
      if (existsSync(src)) copyFileSync(src, join(pieceDir, coreFile))
    }
    const soundsSrc = join(sourceRoot, 'sounds')
    if (existsSync(soundsSrc)) {
      const soundsDest = join(pieceDir, 'sounds')
      mkdirSync(soundsDest, { recursive: true })
      for (const file of readdirSync(soundsSrc)) copyFileSync(join(soundsSrc, file), join(soundsDest, file))
    }

    const out = join(ROOT, 'release', piece.file)
    outputs.push({ file: zipDirectory(pieceDir, out), role: `古诗词素材（${piece.key}）` })
  }

  rmSync(tmpRoot, { recursive: true, force: true })
  return outputs
}

function zipAdb(adbDir) {
  const outDir = join(ROOT, 'release')
  mkdirSync(outDir, { recursive: true })
  return zipDirectory(adbDir, join(outDir, 'adb-win-x64.zip'))
}

function mobileVersion() {
  // Android 版本号现在由 package.json 自动计算（major*10000 + minor*100 + patch），
  // 这里必须用同一套规则，否则会把动态 versionCode 误读成 1。
  try {
    const pkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'))
    const versionName = String(pkg.version ?? '')
    const parts = versionName.split('.').map(Number)
    if (parts.length === 3 && parts.every((part) => Number.isInteger(part) && part >= 0)) {
      return {
        versionName,
        versionCode: parts[0] * 10000 + parts[1] * 100 + parts[2]
      }
    }
  } catch {
    // 回落到旧版手写字段，兼容历史分支
  }
  try {
    const gradle = readFileSync(join(ROOT, 'android', 'app', 'build.gradle'), 'utf8')
    return {
      versionName: /versionName\s+"([^"]+)"/.exec(gradle)?.[1] ?? '1.0',
      versionCode: Number(/versionCode\s+(\d+)/.exec(gradle)?.[1] ?? 1)
    }
  } catch {
    return { versionName: '1.0', versionCode: 1 }
  }
}

async function buildArtifacts() {
  const files = []

  if (!skipInstaller) {
    const installer = findInstaller()
    const installerSize = statSync(installer).size
    const mirror = loadGithubMirror()
    const mirrorEntry = mirror[GITHUB_INSTALLER_NAME]
    const mirrorUrl = typeof mirrorEntry?.url === 'string' ? mirrorEntry.url : ''
    const external = installerSize > MAX_ATTACHMENT
    if (external && !mirrorUrl) {
      fail(
        `Windows 安装包 ${formatSize(installerSize)} 超过 Gitee 单附件 100MB 限制，` +
          `且未找到 GitHub 镜像直链（release/github-assets.json 缺 ${GITHUB_INSTALLER_NAME}）。请先运行 npm run release:github。`
      )
    }
    files.push({
      group: 'version',
      file: installer,
      role: external ? 'Windows 安装包（GitHub 镜像，不挂 Gitee）' : 'Windows 安装包',
      external,
      mirrorUrl,
      desktopUpdate: { platform: 'win32', arch: 'x64', format: 'nsis' }
    })
  }

  const macPackages = findMacPackages()
  for (const file of macPackages) {
    const name = basename(file)
    const item = { group: 'version', file, role: `macOS 安装包（${macArchLabel(name)}）` }
    if (/\.dmg$/i.test(name)) {
      const arch = macArch(name)
      if (!arch) fail(`macOS DMG 文件名必须显式包含 arm64 或 x64：${name}`)
      item.desktopUpdate = { platform: 'darwin', arch, format: 'dmg' }
    }
    files.push(item)
  }
  if (macPackages.length === 0) {
    log(
      'ℹ️ release/ 里没有 macOS 安装包：本次只发 Windows 包。' +
        '需要在 Mac 上执行 npm run dist:mac，把 dmg（或 *-mac-*.zip）放到 release/ 后再次运行本脚本（加 --force）即可补传。'
    )
  }

  const apk = join(ROOT, 'resources', 'mobile', 'GrowBuddyMobile.apk')
  if (!existsSync(apk)) fail('找不到手机安装包，请先运行 npm run android:apk')
  files.push({ group: 'version', file: apk, role: '手机 / 平板 APK' })

  const adbDir = ensureAdbFiles()
  const adbZip = zipAdb(adbDir)
  files.push({ group: 'resource', file: adbZip, role: 'adb 调试工具' })

  const go2rtcSrc = join(ROOT, 'resources', 'go2rtc', 'go2rtc.exe')
  if (!existsSync(go2rtcSrc)) fail('找不到 resources/go2rtc/go2rtc.exe，请先恢复摄像头组件')
  const go2rtcOut = join(ROOT, 'release', 'go2rtc-win-x64.exe')
  copyFileSync(go2rtcSrc, go2rtcOut)
  files.push({ group: 'resource', file: go2rtcOut, role: 'go2rtc 摄像头组件' })

  const ffmpegSrc = join(ROOT, 'resources', 'ffmpeg', 'ffmpeg.exe')
  if (!existsSync(ffmpegSrc)) fail('找不到 resources/ffmpeg/ffmpeg.exe，请先运行 npm run fetch:ffmpeg')
  const ffmpegOut = join(ROOT, 'release', 'ffmpeg-win-x64.exe')
  copyFileSync(ffmpegSrc, ffmpegOut)
  files.push({ group: 'resource', file: ffmpegOut, role: 'ffmpeg 视频组件' })

  files.push(...zipPoetryPieces().map((item) => ({ ...item, group: 'resource' })))

  for (const item of files) {
    const size = statSync(item.file).size
    item.size = size
    item.name = basename(item.file)
    if (item.external) continue // 超限安装包走 GitHub 外链，不占用 Gitee 附件配额
    if (size > MAX_ATTACHMENT) {
      fail(`${item.name} 为 ${formatSize(size)}，超过 Gitee 单附件 100MB 限制；请先裁剪安装包`)
    }
  }

  const desktopInstallers = []
  for (const item of files) {
    if (!item.desktopUpdate) continue
    desktopInstallers.push({
      file: item.name,
      versionName: VERSION,
      ...item.desktopUpdate,
      size: item.size,
      sha256: await sha256File(item.file),
      ...(item.mirrorUrl ? { url: item.mirrorUrl } : {})
    })
  }

  const mobile = mobileVersion()
  const apkMeta = files.find((item) => item.name === 'GrowBuddyMobile.apk')
  const adbMeta = files.find((item) => item.name === 'adb-win-x64.zip')
  const go2rtcMeta = files.find((item) => item.name === 'go2rtc-win-x64.exe')
  const ffmpegMeta = files.find((item) => item.name === 'ffmpeg-win-x64.exe')
  const poetryMeta = Object.fromEntries(
    POETRY_PIECES.map((piece) => {
      const item = files.find((entry) => entry.name === piece.file)
      return [piece.key, item]
    })
  )
  const manifest = {
    appVersion: VERSION,
    generatedAt: new Date().toISOString(),
    artifacts: {
      ...(desktopInstallers.length > 0 ? { desktopInstallers } : {}),
      mobileApk: {
        file: 'GrowBuddyMobile.apk',
        versionName: mobile.versionName,
        versionCode: mobile.versionCode,
        size: apkMeta.size,
        sha256: await sha256File(apkMeta.file)
      },
      adb: {
        file: 'adb-win-x64.zip',
        size: adbMeta.size,
        sha256: await sha256File(adbMeta.file)
      },
      go2rtc: {
        file: 'go2rtc-win-x64.exe',
        size: go2rtcMeta.size,
        sha256: await sha256File(go2rtcMeta.file)
      },
      ffmpeg: {
        file: 'ffmpeg-win-x64.exe',
        size: ffmpegMeta.size,
        sha256: await sha256File(ffmpegMeta.file)
      },
      poetry: Object.fromEntries(
        await Promise.all(
          POETRY_PIECES.map(async (piece) => {
            const item = poetryMeta[piece.key]
            return [
              piece.key,
              { file: piece.file, size: item.size, sha256: await sha256File(item.file) }
            ]
          })
        )
      )
    }
  }
  const manifestPath = join(ROOT, 'release', 'artifacts.json')
  writeFileSync(manifestPath, JSON.stringify(manifest, null, 2), 'utf8')
  files.push({
    group: 'version',
    file: manifestPath,
    name: 'artifacts.json',
    role: '客户端校验清单',
    size: statSync(manifestPath).size
  })

  return files
}

function buildReleaseBody(files) {
  const notes = releaseNotes()
  const lines = [notes, '', '### 本次附件', '']
  for (const item of files) {
    lines.push(`- \`${item.name}\`（${formatSize(item.size)}）：${item.role}`)
  }
  lines.push(
    '',
    '> 应用更新会优先读取本发行版并校验安装包：Windows 确认后重启安装，Android 由系统确认安装，macOS 打开对应架构的 DMG 后按提示替换。',
    '> 桌面端会按需下载 APK、adb、go2rtc、ffmpeg、3D 模型与古诗词素材到本地缓存，之后离线可用。'
  )
  if (files.some((item) => /\.dmg$/i.test(item.name) || (/mac/i.test(item.name) && /\.zip$/i.test(item.name)))) {
    lines.push(
      '> macOS 安装包为本地构建、未做公证：首次打开请右键选择「打开」；如被隔离，可在终端执行 `xattr -dr com.apple.quarantine /Applications/宝贝快长大.app`。'
    )
  }
  return lines.join('\n')
}

/** 公共资源发行版说明：列出跨版本复用的组件与素材。 */
function buildResourceBody(files) {
  const lines = [
    `## ${PRODUCT_NAME} 公共资源包（${RESOURCE_TAG}）`,
    '',
    '本发行版存放跨版本复用的公共组件与素材，不随 App 版本重复上传；内容不变更时不会重新占用附件配额。',
    '',
    '### 附件',
    ''
  ]
  for (const item of files) {
    lines.push(`- \`${item.name}\`（${formatSize(item.size)}）：${item.role}`)
  }
  lines.push(
    '',
    '> 客户端优先从最新版本发行版取用对应附件，缺失时兜底到本资源版；文件大小与哈希校验以版本版 artifacts.json 为准。'
  )
  return lines.join('\n')
}

async function apiRequest(path, init = {}) {
  const separator = path.includes('?') ? '&' : '?'
  const url = `${API}${path}${separator}access_token=${encodeURIComponent(token)}`
  const response = await fetch(url, {
    ...init,
    headers: { Accept: 'application/json', ...(init.headers ?? {}) }
  })
  const text = await response.text()
  let json = null
  try {
    json = text ? JSON.parse(text) : null
  } catch {
    json = null
  }
  if (!response.ok) {
    const detail = json?.message ?? text.slice(0, 200)
    throw new Error(`${init.method ?? 'GET'} ${path} -> HTTP ${response.status} ${detail}`)
  }
  return json
}

async function findRelease(tagName) {
  try {
    return await apiRequest(`/releases/tags/${encodeURIComponent(tagName)}`)
  } catch (error) {
    if (/HTTP 404/.test(error.message)) return null
    throw error
  }
}

async function createRelease(tagName, name, body) {
  return apiRequest('/releases', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      tag_name: tagName,
      name,
      body,
      target_commitish: 'main',
      prerelease
    })
  })
}

async function listAttachments(releaseId) {
  const list = await apiRequest(`/releases/${releaseId}/attach_files`)
  return Array.isArray(list) ? list : []
}

/**
 * 删除发行版里的同名旧附件。
 * 注意：/releases 列表接口返回的 assets 不带 id，必须走 attach_files 接口拿 id 才能删除。
 */
async function removeExistingAssets(release, names) {
  const attachments = await listAttachments(release.id)
  for (const asset of attachments) {
    if (!names.includes(asset.name)) continue
    log(`  删除旧附件：${asset.name}`)
    await apiRequest(`/releases/${release.id}/attach_files/${asset.id}`, { method: 'DELETE' })
  }
}

/** 追加附件后同步发行说明里的「本次附件」清单（失败不阻塞发布） */
async function updateReleaseBody(releaseId, tagName, name, body) {
  try {
    // Gitee 的 PATCH 要求同时带 tag_name 与 name，否则 400 tag_name is missing
    await apiRequest(`/releases/${releaseId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        tag_name: tagName,
        name,
        body,
        prerelease
      })
    })
    log('  发行说明已更新')
  } catch (error) {
    log(`  ⚠️ 发行说明更新失败（不影响附件）：${error instanceof Error ? error.message : error}`)
  }
}

async function uploadAsset(releaseId, file) {
  const form = new FormData()
  form.append('file', new Blob([readFileSync(file)]), basename(file))
  const response = await fetch(
    `${API}/releases/${releaseId}/attach_files?access_token=${encodeURIComponent(token)}`,
    { method: 'POST', body: form }
  )
  const text = await response.text()
  if (!response.ok) {
    let detail = text.slice(0, 200)
    try {
      detail = JSON.parse(text)?.message ?? detail
    } catch {
      // 保留原始文本
    }
    throw new Error(`上传 ${basename(file)} 失败：HTTP ${response.status} ${detail}`)
  }
}

/** 公共资源附件名规则：从版本版迁移到资源版后，版本版里残留的这类附件需要清理。 */
const RESOURCE_NAME_RE = /^(adb-|go2rtc-|ffmpeg-|pets-models\.zip|poetry-)/

/** 删除版本发行版里残留、已归入资源版的公共资源附件（不影响安装包 / APK / 清单）。 */
async function pruneVersionResources(release, keepNames) {
  const attachments = await listAttachments(release.id)
  for (const asset of attachments) {
    if (keepNames.includes(asset.name)) continue
    if (!RESOURCE_NAME_RE.test(asset.name)) continue
    log(`  版本版残留公共资源已迁入资源版，删除：${asset.name}`)
    await apiRequest(`/releases/${release.id}/attach_files/${asset.id}`, { method: 'DELETE' })
  }
}

/** 上传某发行版的一组附件；同名且大小一致则跳过，--force 时先删旧附件再重传。 */
async function uploadReleaseAssets(release, files) {
  if (force) await removeExistingAssets(release, files.map((item) => item.name))

  const existing = force ? [] : await listAttachments(release.id)
  const existingByName = new Map(existing.map((asset) => [asset.name, asset]))

  let skipped = 0
  for (const item of files) {
    const remote = existingByName.get(item.name)
    if (remote) {
      if (remote.size !== item.size) {
        fail(
          `已存在附件 ${item.name} 与本地文件大小不一致（远端 ${formatSize(remote.size)} / 本地 ${formatSize(item.size)}）。` +
            '请加 --force 用本地文件覆盖后重新上传'
        )
      }
      log(`⏭ 已存在，跳过：${item.name}`)
      skipped += 1
      continue
    }
    log(`上传 ${item.name}（${formatSize(item.size)}）…`)
    await uploadAsset(release.id, item.file)
  }
  return skipped
}

/** 从已有发行版下载并解析 artifacts.json，用于 macOS 补传时合并 desktopInstallers */
async function fetchRemoteManifest(release) {
  try {
    const attachments = await listAttachments(release.id)
    const asset = attachments.find((item) => item.name === 'artifacts.json')
    if (!asset?.browser_download_url) return null
    const resp = await fetch(asset.browser_download_url)
    if (!resp.ok) return null
    return await resp.json()
  } catch {
    return null
  }
}

/** macOS 补传模式：仅上传 release/ 中的 macOS 安装包，并与远端 artifacts.json 合并校验信息 */
async function runMacOnlyRelease() {
  log(`📦 ${PRODUCT_NAME} ${VERSION} → Gitee 发行版 ${tag}（macOS 补传模式）`)
  const macPackages = findMacPackages()
  if (macPackages.length === 0) {
    fail('release/ 里没有 macOS 安装包（*.dmg / *-mac-*.zip），请先运行 npm run dist:mac:arm64')
  }

  const files = []
  for (const file of macPackages) {
    const name = basename(file)
    const size = statSync(file).size
    if (size > MAX_ATTACHMENT) {
      fail(
        `${name} 为 ${formatSize(size)}，超过 Gitee 单附件 100MB 限制；` +
          '可先用 hdiutil convert -format ULMO 进一步压缩后再传'
      )
    }
    const item = {
      group: 'version',
      file,
      name,
      size,
      role: `macOS 安装包（${macArchLabel(name)}）`
    }
    if (/\.dmg$/i.test(name)) {
      const arch = macArch(name)
      if (!arch) fail(`macOS DMG 文件名必须显式包含 arm64 或 x64：${name}`)
      item.desktopUpdate = {
        file: name,
        versionName: VERSION,
        platform: 'darwin',
        arch,
        format: 'dmg',
        size,
        sha256: await sha256File(file)
      }
    }
    files.push(item)
  }

  log('\n【待补传 macOS 安装包】' + tag)
  for (const item of files) {
    log(`  - ${item.name}  ${formatSize(item.size)}  ${item.role}`)
  }

  if (dryRun) {
    log('\n🧪 dry-run：未调用 Gitee API（校验全部通过）')
    return
  }

  if (!token) {
    fail('缺少 GITEE_TOKEN。请在 Gitee「设置 → 私人令牌」创建带 projects 权限的令牌后重试')
  }

  let release = await findRelease(tag)
  if (release) {
    log(`\n复用已有版本发行版：${release.name ?? tag}`)
  } else {
    log('\n创建版本发行版…')
    release = await createRelease(tag, `${PRODUCT_NAME} ${tag}`, buildReleaseBody(files))
    log(`已创建：${release.name ?? tag}`)
  }

  // 合并远端 artifacts.json，保留既有 Windows / Android / 公共资源字段
  const macInstallers = files.map((item) => item.desktopUpdate).filter(Boolean)
  if (macInstallers.length > 0) {
    const remoteManifest = (await fetchRemoteManifest(release)) ?? {
      appVersion: VERSION,
      generatedAt: new Date().toISOString(),
      artifacts: {}
    }
    const existingDesktop = Array.isArray(remoteManifest.artifacts?.desktopInstallers)
      ? remoteManifest.artifacts.desktopInstallers
      : []
    const mergedDesktop = [
      ...existingDesktop.filter(
        (old) =>
          !macInstallers.some(
            (n) => old.platform === n.platform && old.arch === n.arch && old.format === n.format
          )
      ),
      ...macInstallers
    ]
    const nextManifest = {
      ...remoteManifest,
      appVersion: VERSION,
      generatedAt: new Date().toISOString(),
      artifacts: {
        ...(remoteManifest.artifacts ?? {}),
        desktopInstallers: mergedDesktop
      }
    }
    const manifestPath = join(ROOT, 'release', 'artifacts.json')
    writeFileSync(manifestPath, JSON.stringify(nextManifest, null, 2), 'utf8')
    await uploadReleaseAssets(release, files)
    // artifacts.json 每次合并后都会变化，强制替换远端旧清单
    await removeExistingAssets(release, ['artifacts.json'])
    log('上传合并后的 artifacts.json…')
    await uploadAsset(release.id, manifestPath)
  } else {
    await uploadReleaseAssets(release, files)
  }

  log(`\n✅ macOS 补传完成：${RELEASES_PAGE}/tag/${encodeURIComponent(tag)}`)
}

async function main() {
  if (macOnly) {
    await runMacOnlyRelease()
    return
  }
  if (process.platform !== 'win32') fail('完整发布模式目前只支持 Windows；macOS 请使用 --mac-only')
  log(`📦 ${PRODUCT_NAME} ${VERSION} → Gitee 发行版 ${tag}（公共资源归入 ${RESOURCE_TAG}）`)

  const files = await buildArtifacts()
  const versionFiles = files.filter((item) => item.group === 'version')
  const resourceFiles = files.filter((item) => item.group === 'resource')
  // 超限安装包走 GitHub 外链，不挂到 Gitee 版本发行版附件上。
  const versionAttach = versionFiles.filter((item) => !item.external)

  log('\n【版本发行版】' + tag)
  for (const item of versionFiles) {
    const mirror = item.external ? '（GitHub 镜像外链）' : ''
    log(`  - ${item.name}  ${formatSize(item.size)}  ${item.role}${mirror}`)
  }
  log('\n【公共资源发行版】' + RESOURCE_TAG)
  for (const item of resourceFiles) log(`  - ${item.name}  ${formatSize(item.size)}  ${item.role}`)

  const versionBody = buildReleaseBody(versionFiles)
  const resourceBody = buildResourceBody(resourceFiles)

  if (dryRun) {
    log('\n🧪 dry-run：未调用 Gitee API')
    log('\n版本发行说明预览：\n')
    log(versionBody)
    log('\n公共资源发行说明预览：\n')
    log(resourceBody)
    return
  }

  if (!token) {
    fail('缺少 GITEE_TOKEN。请在 Gitee「设置 → 私人令牌」创建带 projects 权限的令牌后重试')
  }

  // 顺序很重要：Gitee 的 /releases/latest 取的是「最近修改」的发行版。
  // 如果把资源包的发行说明放在最后更新，latest 会指向 tag=resources-1 的资源包，
  // 客户端解析不出语义版本号，就会报「发行版缺少有效版本号」。
  // 因此公共资源先更新，版本发行版最后收尾。

  // 1) 公共资源发行版：adb / go2rtc / ffmpeg / 模型 / 诗词分片
  let resourceRelease = await findRelease(RESOURCE_TAG)
  if (resourceRelease) {
    log(`\n复用已有公共资源发行版：${resourceRelease.name ?? RESOURCE_TAG}`)
  } else {
    log('\n创建公共资源发行版…')
    resourceRelease = await createRelease(
      RESOURCE_TAG,
      `${PRODUCT_NAME} 公共资源包 ${RESOURCE_TAG}`,
      resourceBody
    )
    log(`已创建：${resourceRelease.name ?? RESOURCE_TAG}`)
  }
  const resourceSkipped = await uploadReleaseAssets(resourceRelease, resourceFiles)
  if (resourceSkipped === resourceFiles.length) {
    log('  公共资源无变化，跳过发行说明更新（否则会把资源包顶成 latest）')
  } else {
    await updateReleaseBody(
      resourceRelease.id,
      RESOURCE_TAG,
      `${PRODUCT_NAME} 公共资源包 ${RESOURCE_TAG}`,
      resourceBody
    )
  }

  // 2) 版本发行版：安装包、APK、校验清单
  let release = await findRelease(tag)
  if (release) {
    log(`\n复用已有版本发行版：${release.name ?? tag}`)
  } else {
    log('\n创建版本发行版…')
    release = await createRelease(tag, `${PRODUCT_NAME} ${tag}`, versionBody)
    log(`已创建：${release.name ?? tag}`)
  }
  await uploadReleaseAssets(release, versionAttach)
  await pruneVersionResources(release, versionFiles.map((item) => item.name))
  await updateReleaseBody(release.id, tag, `${PRODUCT_NAME} ${tag}`, versionBody)

  // 3) 自检：确认 /releases/latest 指向版本发行版，否则重新置顶
  const latest = await apiRequest('/releases/latest').catch(() => null)
  if (latest?.tag_name && latest.tag_name !== tag) {
    log(`\n⚠️ Gitee 最新发行版仍指向 ${latest.tag_name}，重新置顶 ${tag}…`)
    const stamp = new Date().toLocaleString('zh-CN', { hour12: false })
    await updateReleaseBody(
      release.id,
      tag,
      `${PRODUCT_NAME} ${tag}`,
      `${versionBody}\n\n---\n\n最近发布：${stamp}`
    )
    const again = await apiRequest('/releases/latest').catch(() => null)
    if (again?.tag_name === tag) log(`  已恢复：latest = ${tag}`)
    else log(`  ⚠️ 仍未恢复，latest = ${again?.tag_name ?? '未知'}，请到 Gitee 后台检查发行版顺序`)
  } else if (latest?.tag_name === tag) {
    log(`  最新发行版校验通过：${tag}`)
  }

  log(`\n✅ 发布完成：${RELEASES_PAGE}/tag/${encodeURIComponent(tag)}`)
  log(`   公共资源：${RELEASES_PAGE}/tag/${encodeURIComponent(RESOURCE_TAG)}`)
}

main().catch((error) => {
  fail(error instanceof Error ? error.message : String(error))
})
