// 创建 Gitee 发行版并上传桌面安装包、手机 APK、adb 压缩包与校验清单。
// 用法：GITEE_TOKEN=xxx npm run release:gitee -- [--dry-run] [--tag v1.5.0] [--notes <file>]
//        [--skip-installer] [--force] [--prerelease] [--help]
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

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const OWNER = 'xl_wenqiang'
const REPO = 'growbuddy'
const API = `https://gitee.com/api/v5/repos/${OWNER}/${REPO}`
const RELEASES_PAGE = `https://gitee.com/${OWNER}/${REPO}/releases`
const MAX_ATTACHMENT = 100 * 1024 * 1024

const PKG = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'))
const PRODUCT_NAME = PKG.build?.productName ?? '宝贝快长大'
const VERSION = PKG.version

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
  --skip-installer    不上传 Windows 安装包，只补 APK / adb / 清单
  --force             删除发行版中同名旧附件后重新上传
  --prerelease        标记为预发行
  --help              显示帮助

前置：GITEE_TOKEN 需要 projects 权限；安装包用 npm run dist 生成，APK 用 npm run android:apk 生成。`)
  process.exit(0)
}

const dryRun = hasFlag('--dry-run')
const skipInstaller = hasFlag('--skip-installer')
const force = hasFlag('--force')
const prerelease = hasFlag('--prerelease')
const tag = argValue('--tag') ?? `v${VERSION}`
const notesFile = argValue('--notes')
const token = process.env.GITEE_TOKEN?.trim() ?? ''

function fail(message) {
  console.error(`\n❌ ${message}`)
  process.exit(1)
}

function log(message) {
  console.log(message)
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

function zipAdb(adbDir) {
  const outDir = join(ROOT, 'release')
  mkdirSync(outDir, { recursive: true })
  return zipDirectory(adbDir, join(outDir, 'adb-win-x64.zip'))
}

function mobileVersion() {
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
    files.push({ file: installer, role: 'Windows 安装包' })
  }

  const apk = join(ROOT, 'resources', 'mobile', 'GrowBuddyMobile.apk')
  if (!existsSync(apk)) fail('找不到手机安装包，请先运行 npm run android:apk')
  files.push({ file: apk, role: '手机 / 平板 APK' })

  const adbDir = ensureAdbFiles()
  const adbZip = zipAdb(adbDir)
  files.push({ file: adbZip, role: 'adb 调试工具' })

  const go2rtcSrc = join(ROOT, 'resources', 'go2rtc', 'go2rtc.exe')
  if (!existsSync(go2rtcSrc)) fail('找不到 resources/go2rtc/go2rtc.exe，请先恢复摄像头组件')
  const go2rtcOut = join(ROOT, 'release', 'go2rtc-win-x64.exe')
  copyFileSync(go2rtcSrc, go2rtcOut)
  files.push({ file: go2rtcOut, role: 'go2rtc 摄像头组件' })

  const ffmpegSrc = join(ROOT, 'resources', 'ffmpeg', 'ffmpeg.exe')
  if (!existsSync(ffmpegSrc)) fail('找不到 resources/ffmpeg/ffmpeg.exe，请先运行 npm run fetch:ffmpeg')
  const ffmpegOut = join(ROOT, 'release', 'ffmpeg-win-x64.exe')
  copyFileSync(ffmpegSrc, ffmpegOut)
  files.push({ file: ffmpegOut, role: 'ffmpeg 视频组件' })

  const petsOut = join(ROOT, 'release', 'pets-models.zip')
  zipDirectory(join(ROOT, 'src', 'renderer', 'public', 'pets'), petsOut)
  files.push({ file: petsOut, role: '养成物 3D 模型' })

  for (const item of files) {
    const size = statSync(item.file).size
    item.size = size
    item.name = basename(item.file)
    if (size > MAX_ATTACHMENT) {
      fail(`${item.name} 为 ${formatSize(size)}，超过 Gitee 单附件 100MB 限制；请先裁剪安装包`)
    }
  }

  const mobile = mobileVersion()
  const apkMeta = files.find((item) => item.name === 'GrowBuddyMobile.apk')
  const adbMeta = files.find((item) => item.name === 'adb-win-x64.zip')
  const go2rtcMeta = files.find((item) => item.name === 'go2rtc-win-x64.exe')
  const ffmpegMeta = files.find((item) => item.name === 'ffmpeg-win-x64.exe')
  const petsMeta = files.find((item) => item.name === 'pets-models.zip')
  const manifest = {
    appVersion: VERSION,
    generatedAt: new Date().toISOString(),
    artifacts: {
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
      pets: {
        file: 'pets-models.zip',
        size: petsMeta.size,
        sha256: await sha256File(petsMeta.file)
      }
    }
  }
  const manifestPath = join(ROOT, 'release', 'artifacts.json')
  writeFileSync(manifestPath, JSON.stringify(manifest, null, 2), 'utf8')
  files.push({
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
  lines.push('', '> 桌面端会按需下载 APK、adb、go2rtc、ffmpeg 与 3D 模型到本地缓存，之后离线可用。')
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

async function findRelease() {
  try {
    return await apiRequest(`/releases/tags/${encodeURIComponent(tag)}`)
  } catch (error) {
    if (/HTTP 404/.test(error.message)) return null
    throw error
  }
}

async function createRelease(body) {
  return apiRequest('/releases', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      tag_name: tag,
      name: `${PRODUCT_NAME} ${tag}`,
      body,
      target_commitish: 'main',
      prerelease
    })
  })
}

async function removeExistingAssets(release, names) {
  const assets = Array.isArray(release.assets) ? release.assets : []
  for (const asset of assets) {
    if (!names.includes(asset.name)) continue
    log(`  删除旧附件：${asset.name}`)
    await apiRequest(`/releases/${release.id}/attach_files/${asset.id}`, { method: 'DELETE' })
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

async function main() {
  if (process.platform !== 'win32') fail('发布脚本目前只支持 Windows')
  log(`📦 ${PRODUCT_NAME} ${VERSION} → Gitee 发行版 ${tag}`)

  const files = await buildArtifacts()
  log('\n待上传附件：')
  for (const item of files) log(`  - ${item.name}  ${formatSize(item.size)}  ${item.role}`)

  const body = buildReleaseBody(files)

  if (dryRun) {
    log('\n🧪 dry-run：未调用 Gitee API')
    log('\n发行说明预览：\n')
    log(body)
    return
  }

  if (!token) {
    fail('缺少 GITEE_TOKEN。请在 Gitee「设置 → 私人令牌」创建带 projects 权限的令牌后重试')
  }

  let release = await findRelease()
  if (release) {
    log(`\n复用已有发行版：${release.name ?? tag}`)
  } else {
    log('\n创建发行版…')
    release = await createRelease(body)
    log(`已创建：${release.name ?? tag}`)
  }

  if (force) await removeExistingAssets(release, files.map((item) => item.name))

  for (const item of files) {
    log(`上传 ${item.name}（${formatSize(item.size)}）…`)
    await uploadAsset(release.id, item.file)
  }

  log(`\n✅ 发布完成：${RELEASES_PAGE}/tag/${encodeURIComponent(tag)}`)
}

main().catch((error) => {
  fail(error instanceof Error ? error.message : String(error))
})
