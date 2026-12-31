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
    // 一屏内有几十个真实 Electron 窗口逐个启动，慢机器上单关卡片偶尔会跑到 2 分钟以上，
    // 给默认超时留出余量，避免把「慢」当「坏」
    testTimeout: 180000,
    hookTimeout: 180000,
    // Electron 托盘与单实例锁相互独立，串行执行更稳定
    fileParallelism: false,
    sequence: { concurrent: false }
  }
})
