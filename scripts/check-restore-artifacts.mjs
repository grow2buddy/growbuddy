#!/usr/bin/env node
/**
 * 恢复产物守门检查：防止 v1.20 阶段二与 P2/P3 批次再次被静默覆盖。
 *
 * 只做静态存在性与关键标记检查，不启动服务、不改数据。
 * 任一断言失败即以非 0 退出，便于在 CI 或发版前手动执行：
 *   node scripts/check-restore-artifacts.mjs
 */
import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join, resolve } from 'node:path'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const failures = []
let total = 0

function ok(label) {
  total += 1
  console.log(`OK   ${label}`)
}

function fail(label, detail) {
  total += 1
  failures.push(label)
  console.log(`FAIL ${label}${detail ? `：${detail}` : ''}`)
}

/** 文件必须存在 */
function requireFile(relative, label = relative) {
  if (existsSync(join(root, relative))) {
    ok(label)
  } else {
    fail(label, '文件缺失')
  }
}

/** 文件内容必须包含指定标记 */
function requireMarker(relative, marker, label = marker) {
  const file = join(root, relative)
  if (!existsSync(file)) {
    fail(label, `文件缺失 ${relative}`)
    return
  }
  if (readFileSync(file, 'utf8').includes(marker)) {
    ok(label)
  } else {
    fail(label, `缺少标记「${marker}」`)
  }
}

console.log('== v1.20 阶段二 ==')
requireFile('server/scripts/backup.ts')
requireFile('server/src/backup/manifest.ts')
requireFile('server/src/observability/alerts.ts')
requireFile('server/src/observability/relay-stats.ts')
requireFile('server/src/routes/observability.ts')
requireFile('server/test/admin-p2.test.ts')
requireMarker('server/src/db/index.ts', 'idx_families_created')
requireMarker('server/src/db/index.ts', 'idx_users_family')
requireMarker('server/src/app.ts', 'registerAdminConsole')
requireMarker('server/src/app.ts', 'registerObservability')
requireMarker('server/src/routes/admin-console.ts', "'/admin/api/devices'")
requireMarker('server/src/routes/admin-console.ts', "'/admin/api/backups'")
requireMarker('server/src/routes/observability.ts', "'/admin/api/observability'")

console.log('== P2/P3 批次 ==')
requireFile('src/main/tray.ts')
requireFile('src/main/tray.test.ts')
requireFile('e2e/badge-audit.e2e.test.ts')
requireFile('scripts/android-apk.mjs')
requireFile('scripts/android-test.mjs')
requireMarker('src/renderer/src/lib/badges.ts', 'CALIBRATION_AUDIT_LIMIT = 50')

console.log('== v1.20.1 之后的合法提交 ==')
requireFile('src/renderer/src/components/moon/MoonSameMoment.tsx')
requireFile('src/shared/moon/evidence.ts')
requireFile('src/shared/moon/evidence.test.ts')
requireFile('scripts/moon-wikidata.mjs')
requireFile('src/shared/moon/data/external/wikidata.json')

console.log('== 版本口径 ==')
const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'))
const lock = JSON.parse(readFileSync(join(root, 'package-lock.json'), 'utf8'))
const versionTs = readFileSync(join(root, 'src/shared/version.ts'), 'utf8')
const changelog = readFileSync(join(root, 'src/renderer/src/lib/changelog.ts'), 'utf8')
const expected = '1.20.2'
if (pkg.version === expected) ok(`package.json ${expected}`)
else fail(`package.json 版本`, `期望 ${expected}，实际 ${pkg.version}`)
if (lock.version === expected) ok(`package-lock 顶部 ${expected}`)
else fail(`package-lock 顶部版本`, `期望 ${expected}，实际 ${lock.version}`)
if (lock.packages?.['']?.version === expected) ok(`package-lock packages[""] ${expected}`)
else fail(`package-lock packages[""] 版本`, `期望 ${expected}，实际 ${lock.packages?.['']?.version}`)
if (versionTs.includes(`APP_VERSION = '${expected}'`)) ok(`src/shared/version.ts ${expected}`)
else fail('src/shared/version.ts 版本', `期望 ${expected}`)
if (changelog.includes(`version: '${expected}'`)) ok(`changelog 首条 ${expected}`)
else fail('changelog 首条版本', `期望 ${expected}`)
if (changelog.includes("version: '1.20.1'")) ok('changelog 保留 1.20.1')
else fail('changelog 保留 1.20.1', '未找到 1.20.1 条目')

if (failures.length > 0) {
  console.error(`\n共 ${total} 项检查，${failures.length} 项失败`)
  process.exit(1)
}
console.log(`\n共 ${total} 项检查，全部通过`)
