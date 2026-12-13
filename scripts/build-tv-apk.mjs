// 构建电视端 WebView 壳 APK，并复制到 resources/tv，供连接向导安装到电视。
// 用法：npm run android:tv
import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const ANDROID_DIR = join(ROOT, 'android')
const OUT_DIR = join(ROOT, 'resources', 'tv')
const APK_NAME = 'GrowBuddyTV.apk'
const BUILT_APK = join(ANDROID_DIR, 'tvapp', 'build', 'outputs', 'apk', 'debug', 'tvapp-debug.apk')

const pkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'))

/** 1.16.6 → 11606，和 android/tvapp/build.gradle 的 versionCodeOf 同算法 */
function majorMinorPatch(version) {
  const match = /^(\d+)\.(\d+)\.(\d+)/.exec(String(version ?? '').trim())
  if (!match) return 1
  return Number(match[1]) * 10000 + Number(match[2]) * 100 + Number(match[3])
}

const versionName = pkg.version || '1.0.0'
// 1.16.6 → 11606：与 build.gradle 里的算法保持一致，manifest 记的就是 APK 真实的 versionCode
const versionCode =
  Number(process.env.TV_VERSION_CODE) || majorMinorPatch(versionName)

if (!existsSync(join(ANDROID_DIR, 'gradlew.bat')) && !existsSync(join(ANDROID_DIR, 'gradlew'))) {
  console.error('没有找到 Android Gradle 工程，请先执行 npm run android:sync 生成 android 目录')
  process.exit(1)
}

const gradlew = process.platform === 'win32' ? 'gradlew.bat' : './gradlew'
console.log(`构建电视端 APK（版本 ${versionName} / versionCode ${versionCode}）…`)
const result = spawnSync(
  gradlew,
  [':tvapp:assembleDebug', `-PtvVersion=${versionName}`, `-PtvVersionCode=${versionCode}`],
  { cwd: ANDROID_DIR, stdio: 'inherit', shell: process.platform === 'win32' }
)

if (result.status !== 0) {
  console.error('电视端 APK 构建失败')
  process.exit(result.status ?? 1)
}

if (!existsSync(BUILT_APK)) {
  console.error(`没有找到构建产物：${BUILT_APK}`)
  process.exit(1)
}

mkdirSync(OUT_DIR, { recursive: true })
const target = join(OUT_DIR, APK_NAME)
copyFileSync(BUILT_APK, target)

const sha256 = createHash('sha256').update(readFileSync(target)).digest('hex')
writeFileSync(
  join(OUT_DIR, 'manifest.json'),
  JSON.stringify({ versionName, versionCode, sha256, builtAt: new Date().toISOString() }, null, 2)
)

console.log(`完成：${target}`)
console.log('现在可以在家长中心「设置 → 智能家居 → 家庭电视大屏」里连接电视。')
