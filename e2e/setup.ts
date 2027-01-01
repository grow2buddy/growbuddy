import { afterAll } from 'vitest'
import { execFileSync } from 'node:child_process'

/**
 * 每个 e2e 文件跑完清一次残留 electron。
 *
 * 用例失败或提前 return 时，被测应用可能没被 closeApp 关掉；这些进程会一直占 CPU，
 * 让后面 legit 很慢的用例（4K 投屏、打字史诗）撞超时——本机实测叠加到十多个 electron 时，
 * 同一个用例从 100 秒涨到 150 秒以上。这里只按进程名清 electron.exe，
 * 不会碰到本机安装的 GrowBuddy.exe。
 */
afterAll(() => {
  if (process.platform !== 'win32') return
  try {
    execFileSync('taskkill', ['/F', '/IM', 'electron.exe'], { stdio: 'ignore' })
  } catch {
    // 没有残留进程时 taskkill 返回非 0，忽略
  }
})
