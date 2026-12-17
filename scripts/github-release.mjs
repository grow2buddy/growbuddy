// 把安装包同步到 GitHub 发行版：Windows 安装包、手机 APK、校验清单、以及 release/ 里已有的 macOS 包。
// 与 release:gitee 互补：GitHub 单附件上限 2GB，不受 Gitee 100MB 限制，适合放 Windows/macOS 大包。
// 用法：GH_TOKEN=xxx npm run release:github -- [--tag v1.15.9] [--force] [--dry-run] [--notes <file>] [--help]
import { createHash } from 'node:crypto'
import { createReadStream } from 'node:fs'
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs'
import { basename, dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { runReleaseCheck } from './release-check.mjs'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const OWNER = process.env.GH_OWNER ?? 'grow2buddy'
const REPO = process.env.GH_REPO ?? 'growbuddy'
const API = `https://api.github.com/repos/${OWNER}/${REPO}`
const UPLOAD = `https://uploads.github.com/repos/${OWNER}/${REPO}`
const RELEASES_PAGE = `https://github.com/${OWNER}/${REPO}/releases`

const PKG = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'))
const PRODUCT_NAME = PKG.build?.productName ?? '宝贝快长大'
const VERSION = PKG.version

/** 读取被 git 忽略的 .env.local / .env，避免把令牌写进命令行。 */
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
  console.log(`用法：GH_TOKEN=xxx npm run release:github -- [选项]

选项：
  --tag <tag>     发行版标签，默认 v${VERSION}
  --force         同名附件已存在时覆盖上传（默认跳过大小一致的附件）
  --dry-run       只列出将要上传的文件，不调用 GitHub API
  --notes <file>  用文件内容作为发行说明（默认取 changelog.ts）
  --help          显示帮助

前置：GH_TOKEN 需要 contents 读写权限（创建发行版与上传附件）。
macOS 包由 GitHub Actions 的 macOS Release 工作流产出并自动补进同一发行版。`)
  process.exit(0)
}

const force = hasFlag('--force')
const dryRun = hasFlag('--dry-run')
const tag = argValue('--tag') ?? `v${VERSION}`
const tagVersion = tag.replace(/^v/i, '')
const notesFile = argValue('--notes')
const token = (process.env.GH_TOKEN ?? process.env.GITHUB_TOKEN ?? '').trim()

// 版本门禁：package.json / shared/version.ts / 更新日志必须一致，否则不继续发版。
if (runReleaseCheck(['--root', ROOT, '--tag', tag]) !== 0) process.exit(1)

function fail(message) {
  console.error(`\n❌ ${message}`)
  process.exit(1)
}

function log(message) {
  console.log(message)
}

function formatSize(bytes) {
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`
}

async function sha256File(file) {
  const hash = createHash('sha256')
  for await (const chunk of createReadStream(file)) hash.update(chunk)
  return hash.digest('hex')
}

/** 发行说明：优先读 --notes 指定的文件，否则从 changelog.ts 取当前版本条目。 */
function releaseNotes() {
  if (notesFile) {
    const file = join(ROOT, notesFile)
    if (!existsSync(file)) fail(`找不到说明文件：${file}`)
    return readFileSync(file, 'utf8').trim()
  }
  const source = readFileSync(join(ROOT, 'src/renderer/src/lib/changelog.ts'), 'utf8')
  const blockRe = /version:\s*'([^']+)',\s*date:\s*'([^']+)',\s*items:\s*\[([\s\S]*?)\]/g
  for (const match of source.matchAll(blockRe)) {
    if (match[1] !== tagVersion) continue
    const items = []
    for (const item of match[3].matchAll(/'([^'\\]*(?:\\.[^'\\]*)*)'/g)) {
      const text = item[1].replace(/\\'/g, "'").trim()
      if (text) items.push(text)
    }
    const lines = [`## ${PRODUCT_NAME} v${match[1]}`, '', `发布日期：${match[2]}`, '']
    for (const text of items) lines.push(`- ${text}`)
    return lines.join('\n')
  }
  return `## ${PRODUCT_NAME} ${tag}`
}

/** 收集本次要上传到 GitHub 的安装包（Windows / Android / 已生成的 macOS 包）。 */
function collectFiles() {
  const files = []
  const releaseDir = join(ROOT, 'release')

  const installer = join(releaseDir, `${PRODUCT_NAME} Setup ${tagVersion}.exe`)
  if (existsSync(installer)) {
    // GitHub 附件名统一用 ASCII，避免中文名在下载链接里被编码成 %E5%AE%9D…
    files.push({
      file: installer,
      name: `GrowBuddy-Setup-${tagVersion}.exe`,
      role: 'Windows 安装包（NSIS）'
    })
  } else {
    log(`ℹ️ 未找到 ${basename(installer)}，跳过 Windows 安装包`)
  }

  const apk = join(ROOT, 'resources', 'mobile', 'GrowBuddyMobile.apk')
  if (existsSync(apk)) {
    // Android 版本号由 package.json 自动计算，和 gitee-release.mjs 保持同一套规则。
    const parts = String(PKG.version ?? '').split('.').map(Number)
    const apkVersion =
      parts.length === 3 && parts.every((part) => Number.isInteger(part) && part >= 0)
        ? String(PKG.version)
        : null
    const apkCode =
      parts.length === 3 && parts.every((part) => Number.isInteger(part) && part >= 0)
        ? parts[0] * 10000 + parts[1] * 100 + parts[2]
        : 0
    if (apkVersion === tagVersion) {
      files.push({ file: apk, role: `手机 / 平板 APK（versionCode ${apkCode}）` })
    } else {
      log(`ℹ️ 本地 APK 版本 ${apkVersion ?? '未知'} 与 ${tag} 不一致，跳过`)
    }
  }

  const manifest = join(releaseDir, 'artifacts.json')
  if (existsSync(manifest)) {
    try {
      const parsed = JSON.parse(readFileSync(manifest, 'utf8'))
      if (parsed.appVersion === tagVersion) files.push({ file: manifest, role: '客户端校验清单' })
      else log(`ℹ️ artifacts.json 版本 ${parsed.appVersion} 与 ${tag} 不一致，跳过`)
    } catch {
      log('ℹ️ artifacts.json 解析失败，跳过')
    }
  }

  if (existsSync(releaseDir)) {
    for (const name of readdirSync(releaseDir)) {
      if (!name.includes(tagVersion)) continue
      if (!/\.dmg$/i.test(name) && !(/mac/i.test(name) && /\.zip$/i.test(name))) continue
      files.push({ file: join(releaseDir, name), role: 'macOS 安装包' })
    }
  }

  for (const item of files) {
    item.name = item.name ?? basename(item.file)
    item.size = statSync(item.file).size
  }
  return files
}

function buildBody(files) {
  const lines = [releaseNotes(), '', '### 本次附件', '']
  for (const item of files) lines.push(`- \`${item.name}\`（${formatSize(item.size)}）：${item.role}`)
  lines.push(
    '',
    '> Windows 安装包直接安装；手机 / 平板 APK 由系统确认安装；macOS 选对应架构的 DMG（Apple Silicon 用 arm64，Intel 用 x64）。',
    '> macOS 包未签名、未公证：首次打开请右键 →「打开」，或执行 `xattr -dr com.apple.quarantine /Applications/宝贝快长大.app`。'
  )
  return lines.join('\n')
}

async function api(path, init = {}) {
  const response = await fetch(`${API}${path}`, {
    ...init,
    headers: {
      Authorization: `token ${token}`,
      Accept: 'application/vnd.github+json',
      'User-Agent': 'growbuddy-release',
      ...(init.headers ?? {})
    }
  })
  const text = await response.text()
  let json = null
  try {
    json = text ? JSON.parse(text) : null
  } catch {
    json = null
  }
  if (!response.ok) {
    throw new Error(`${init.method ?? 'GET'} ${path} -> HTTP ${response.status} ${json?.message ?? text.slice(0, 200)}`)
  }
  return json
}

async function findRelease() {
  try {
    return await api(`/releases/tags/${encodeURIComponent(tag)}`)
  } catch (error) {
    if (/HTTP 404/.test(error.message)) return null
    throw error
  }
}

async function ensureRelease(body) {
  const existing = await findRelease()
  if (existing) return existing
  log('创建 GitHub 发行版…')
  return api('/releases', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      tag_name: tag,
      name: `${PRODUCT_NAME} ${tag}`,
      body,
      draft: false,
      prerelease: false
    })
  })
}

async function uploadAsset(releaseId, item) {
  const url = `${UPLOAD}/releases/${releaseId}/assets?name=${encodeURIComponent(item.name)}`
  const response = await fetch(url, {
    method: 'POST',
    headers: {
      Authorization: `token ${token}`,
      Accept: 'application/vnd.github+json',
      'User-Agent': 'growbuddy-release',
      'Content-Type': 'application/octet-stream',
      'Content-Length': String(item.size)
    },
    body: readFileSync(item.file)
  })
  const text = await response.text()
  if (!response.ok) {
    throw new Error(`上传 ${item.name} 失败：HTTP ${response.status} ${text.slice(0, 200)}`)
  }
  try {
    return JSON.parse(text)
  } catch {
    return null
  }
}

async function main() {
  log(`📦 ${PRODUCT_NAME} ${tag} → GitHub 发行版（${OWNER}/${REPO}）`)
  const files = collectFiles()
  if (files.length === 0) fail(`没有找到可上传到 ${tag} 的产物，请先运行 npm run dist / android:apk`)

  for (const item of files) {
    log(`  - ${item.name}  ${formatSize(item.size)}  ${item.role}`)
  }

  if (dryRun) {
    log('\n🧪 dry-run：未调用 GitHub API')
    return
  }
  if (!token) fail('缺少 GH_TOKEN（需要 contents 读写权限）')

  const body = buildBody(files)
  const release = await ensureRelease(body)
  log(`\n发行版：${release.html_url ?? RELEASES_PAGE + '/tag/' + tag}`)

  const assets = Array.isArray(release.assets) ? release.assets : []
  // 记录每个附件的 GitHub 直链，供 Gitee 清单在安装包超限时回填外部镜像 URL。
  const assetUrls = {}
  for (const item of files) {
    const remote = assets.find((asset) => asset.name === item.name)
    if (remote && !force) {
      if (remote.size === item.size) {
        log(`⏭ 已存在，跳过：${item.name}`)
        assetUrls[item.name] = { url: remote.browser_download_url, size: remote.size }
        continue
      }
      log(`⚠️ ${item.name} 远端 ${formatSize(remote.size)} ≠ 本地 ${formatSize(item.size)}，改为覆盖上传`)
    }
    if (remote) {
      log(`  删除旧附件：${item.name}`)
      await api(`/releases/assets/${remote.id}`, { method: 'DELETE' })
    }
    log(`上传 ${item.name}（${formatSize(item.size)}，sha256 ${(await sha256File(item.file)).slice(0, 12)}…）…`)
    const created = await uploadAsset(release.id, item)
    assetUrls[item.name] = { url: created?.browser_download_url, size: item.size }
  }

  try {
    const assetMapPath = join(ROOT, 'release', 'github-assets.json')
    mkdirSync(dirname(assetMapPath), { recursive: true })
    writeFileSync(assetMapPath, JSON.stringify(assetUrls, null, 2), 'utf8')
    log(`已写入 GitHub 附件直链映射：release/github-assets.json`)
  } catch (error) {
    log(`⚠️ 写入 GitHub 附件映射失败（不影响发布）：${error.message}`)
  }

  // 同步发行说明（保留 macOS 工作流后续追加的附件清单不冲突：只更新正文）
  try {
    await api(`/releases/${release.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ body })
    })
    log('发行说明已更新')
  } catch (error) {
    log(`⚠️ 发行说明更新失败（不影响附件）：${error.message}`)
  }

  log(`\n✅ 完成：${RELEASES_PAGE}/tag/${encodeURIComponent(tag)}`)
}

main().catch((error) => fail(error instanceof Error ? error.message : String(error)))