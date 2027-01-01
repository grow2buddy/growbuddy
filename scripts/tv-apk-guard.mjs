// 打包前校验：内置到安装包里的电视端 APK 必须和当前版本一致。
// 背景：resources/tv 里的 APK 是 2026-12-14 的 1.16.23，安装包一路把旧包带出门，
// 家长从「家庭电视大屏」推给电视的还是两个月前的电视端。
// 用法：node scripts/tv-apk-guard.mjs（打包前置；失败只告警，不阻断打包）
import { spawnSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const MANIFEST = join(ROOT, 'resources', 'tv', 'manifest.json')
const APK = join(ROOT, 'resources', 'tv', 'GrowBuddyTV.apk')

const pkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'))
const wantCode = String(pkg.version ?? '')
  .split('.')
  .map((part, index) => (index === 0 ? Number(part) * 10000 : index === 1 ? Number(part) * 100 : Number(part)))
  .reduce((sum, value) => sum + value, 0)

let current = null
try {
  current = JSON.parse(readFileSync(MANIFEST, 'utf8'))
} catch {
  current = null
}

const ok = Boolean(current) && existsSync(APK) && Number(current.versionCode) === wantCode
if (ok) {
  console.log(`[tv-apk-guard] 电视端 APK 已是 ${current.versionName}（${current.versionCode}），跳过重建`)
  process.exit(0)
}

console.warn(
  `[tv-apk-guard] 电视端 APK 与当前版本不一致：包内 ${current?.versionName ?? '无'}（${current?.versionCode ?? '-'}），期望 ${pkg.version}（${wantCode}）→ 重新构建`
)

const result = spawnSync(process.platform === 'win32' ? 'npm.cmd' : 'npm', ['run', 'android:tv'], {
  cwd: ROOT,
  stdio: 'inherit',
  shell: process.platform === 'win32'
})

if (result.status !== 0) {
  console.warn('[tv-apk-guard] 电视端 APK 重建失败（可能本机没有 Android SDK），安装包会带上现有 APK，请手动确认电视端版本')
  process.exit(0)
}

const after = JSON.parse(readFileSync(MANIFEST, 'utf8'))
if (Number(after.versionCode) !== wantCode) {
  console.warn(`[tv-apk-guard] 重建后仍是 ${after.versionName}（${after.versionCode}），请检查 android/tvapp 的版本推导`)
  process.exit(0)
}
console.log(`[tv-apk-guard] 电视端 APK 已更新到 ${after.versionName}（${after.versionCode}）`)
