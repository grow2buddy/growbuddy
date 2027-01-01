import { resolve } from 'path'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  resolve: {
    alias: {
      '@renderer': resolve(__dirname, 'src/renderer/src'),
      '@shared': resolve(__dirname, 'src/shared')
    }
  },
  test: {
    environment: 'node',
    include: ['e2e/**/*.test.ts'],
    // 4K 投屏要真跑 ffmpeg 编一条 120 秒 4K 视频，跟别的用例挤在一轮里必然互相拖慢
    // （单跑约 100s，满载时 250s 以上），所以默认套件不跑它：
    // 单独验投屏用 `npm run test:ui:tvcast`。
    exclude: ['e2e/tvcast.e2e.test.ts'],
    // 每个文件跑完清掉残留的 electron，避免进程越积越多把后面的长用例拖到超时
    setupFiles: ['e2e/setup.ts'],
    // 一屏内有几十个真实 Electron 窗口逐个启动，慢机器上单关卡片偶尔会跑到 2 分钟以上，
    // 给默认超时留出余量，避免把「慢」当「坏」
    testTimeout: 180000,
    hookTimeout: 180000,
    // Electron 托盘与单实例锁相互独立，串行执行更稳定
    fileParallelism: false,
    sequence: { concurrent: false }
  }
})
