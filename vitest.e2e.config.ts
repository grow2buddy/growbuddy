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
    testTimeout: 120000,
    hookTimeout: 120000,
    // Electron 托盘与单实例锁相互独立，串行执行更稳定
    fileParallelism: false,
    sequence: { concurrent: false }
  }
})
