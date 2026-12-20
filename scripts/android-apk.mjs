import { copyFileSync, mkdirSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const androidDir = join(root, 'android')
const windows = process.platform === 'win32'
const wrapper = windows ? 'gradlew.bat' : './gradlew'

const result = spawnSync(wrapper, ['assembleDebug'], {
  cwd: androidDir,
  stdio: 'inherit',
  shell: windows
})

if (result.error) {
  console.error(`[android:apk] 无法启动 ${wrapper}：${result.error.message}`)
  process.exit(1)
}
if (result.status !== 0) {
  process.exit(result.status ?? 1)
}

const source = join(androidDir, 'app', 'build', 'outputs', 'apk', 'debug', 'app-debug.apk')
const target = join(root, 'resources', 'mobile', 'GrowBuddyMobile.apk')
mkdirSync(dirname(target), { recursive: true })
copyFileSync(source, target)
console.log(`[android:apk] 已生成 ${target}`)
