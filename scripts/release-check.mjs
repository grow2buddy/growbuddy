// 发版前版本一致性校验：package.json、src/shared/version.ts、更新日志必须指向同一版本。
// 用法：npm run release:check -- [--tag v1.16.53] [--root <仓库目录>] [--help]
// release:gitee / release:github 启动时会调用同一套校验，不一致直接退出，禁止发版。
import { readFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const DEFAULT_ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const PACKAGE_FILE = 'package.json'
const VERSION_FILE = 'src/shared/version.ts'
const CHANGELOG_FILE = 'src/renderer/src/lib/changelog.ts'
/** 与 release:gitee / release:github 解析更新日志用的是同一套块级规则 */
const CHANGELOG_BLOCK_RE = /version:\s*'([^']+)',\s*date:\s*'([^']+)',\s*items:\s*\[([\s\S]*?)\]/g

/** 读取参与校验的三处版本信息；文件缺失或格式错误时抛出异常，由调用方转成可读报错。 */
export function readReleaseInfo(root = DEFAULT_ROOT) {
  const pkg = JSON.parse(readFileSync(join(root, PACKAGE_FILE), 'utf8'))
  const versionSource = readFileSync(join(root, VERSION_FILE), 'utf8')
  const appVersion = /export\s+const\s+APP_VERSION\s*=\s*'([^']+)'/.exec(versionSource)?.[1] ?? ''
  const changelogSource = readFileSync(join(root, CHANGELOG_FILE), 'utf8')

  const changelog = []
  for (const match of changelogSource.matchAll(CHANGELOG_BLOCK_RE)) {
    const items = []
    for (const item of match[3].matchAll(/'([^'\\]*(?:\\.[^'\\]*)*)'/g)) {
      const text = item[1].replace(/\\'/g, "'").trim()
      if (text) items.push(text)
    }
    changelog.push({ version: match[1], date: match[2], items })
  }

  return { pkgVersion: String(pkg.version ?? '').trim(), appVersion, changelog }
}

/** 返回所有不一致项；空数组表示校验通过。 */
export function findVersionProblems(info, { tag } = {}) {
  const problems = []
  const { pkgVersion, appVersion, changelog } = info

  if (!pkgVersion) problems.push(`${PACKAGE_FILE} 缺少 version`)
  if (!appVersion) problems.push(`${VERSION_FILE} 里没有找到 APP_VERSION`)
  if (pkgVersion && appVersion && pkgVersion !== appVersion) {
    problems.push(`${PACKAGE_FILE} 是 ${pkgVersion}，但 ${VERSION_FILE} 的 APP_VERSION 是 ${appVersion}`)
  }

  if (changelog.length === 0) {
    problems.push(`${CHANGELOG_FILE} 里没有解析到任何版本条目`)
  } else if (pkgVersion) {
    const latest = changelog[0]
    if (latest.version !== pkgVersion) {
      problems.push(
        `更新日志最新条目是 ${latest.version}，与 ${PACKAGE_FILE} 的 ${pkgVersion} 不一致（新版本要追加在数组最前面）`
      )
    }

    const current = changelog.find((entry) => entry.version === pkgVersion)
    if (!current) {
      problems.push(`更新日志里找不到 ${pkgVersion} 的条目`)
    } else {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(current.date)) {
        problems.push(`更新日志 ${pkgVersion} 的日期「${current.date}」不是 YYYY-MM-DD`)
      }
      if (current.items.length === 0) {
        problems.push(`更新日志 ${pkgVersion} 的条目没有内容`)
      }
    }

    const seen = new Set()
    for (const entry of changelog) {
      if (seen.has(entry.version)) {
        problems.push(`更新日志里 ${entry.version} 出现了不止一次`)
        break
      }
      seen.add(entry.version)
    }
  }

  if (tag) {
    const tagVersion = String(tag).replace(/^v/i, '')
    if (pkgVersion && tagVersion !== pkgVersion) {
      problems.push(`发行标签 v${tagVersion} 与 ${PACKAGE_FILE} 的 ${pkgVersion} 不一致`)
    }
  }

  return problems
}

const HELP = `用法：npm run release:check -- [选项]

校验 package.json、${VERSION_FILE} 与 ${CHANGELOG_FILE} 的版本是否一致，
不一致时退出码为 1。release:gitee / release:github 启动时会先执行同样的校验。

选项：
  --tag <tag>    额外校验发行标签，如 v1.16.53（可省略 v）
  --root <dir>   校验指定目录，默认仓库根目录（测试用）
  --help         显示帮助`

function parseArgs(argv) {
  const options = { root: DEFAULT_ROOT, tag: undefined, help: false }
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index]
    if (arg === '--help' || arg === '-h') {
      options.help = true
      continue
    }
    if (arg === '--root' || arg === '--tag') {
      const value = argv[index + 1]
      if (!value || value.startsWith('--')) throw new Error(`${arg} 缺少参数`)
      index += 1
      if (arg === '--root') options.root = resolve(value)
      else options.tag = value
      continue
    }
    throw new Error(`未知参数：${arg}`)
  }
  return options
}

/** 执行校验并返回退出码（0 通过，1 失败）。 */
export function runReleaseCheck(argv = process.argv.slice(2), logger = console) {
  let options
  try {
    options = parseArgs(argv)
  } catch (error) {
    logger.error(`❌ ${error.message}\n\n${HELP}`)
    return 1
  }

  if (options.help) {
    logger.log(HELP)
    return 0
  }

  let info
  try {
    info = readReleaseInfo(options.root)
  } catch (error) {
    logger.error(`❌ 读取版本信息失败：${error.message}`)
    return 1
  }

  const problems = findVersionProblems(info, { tag: options.tag })
  if (problems.length > 0) {
    logger.error(`\n❌ 版本校验未通过，已禁止发版：\n- ${problems.join('\n- ')}`)
    logger.error('\n修复后重跑：npm run release:check')
    return 1
  }

  logger.log(`✅ 版本一致：v${info.pkgVersion}（package.json / ${VERSION_FILE} / 更新日志 ${info.changelog[0].date}）`)
  return 0
}

const invokedDirectly =
  Boolean(process.argv[1]) && resolve(process.argv[1]) === fileURLToPath(import.meta.url)
if (invokedDirectly) process.exitCode = runReleaseCheck()
