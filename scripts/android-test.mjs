import { spawnSync } from 'node:child_process'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const androidDir = join(root, 'android')
const windows = process.platform === 'win32'
const wrapper = windows ? 'gradlew.bat' : './gradlew'

const result = spawnSync(wrapper, ['testDebugUnitTest'], {
  cwd: androidDir,
  stdio: 'inherit',
  shell: windows
})

if (result.error) {
  console.error(`[android:test] 无法启动 ${wrapper}：${result.error.message}`)
  process.exit(1)
}
process.exit(result.status ?? 1)
