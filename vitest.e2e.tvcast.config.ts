import { resolve } from 'path'
import { defineConfig } from 'vitest/config'

/**
 * 只跑 4K 投屏那条重用例。
 *
 * 默认 e2e 套件排除了 `e2e/tvcast.e2e.test.ts`：它要真让 ffmpeg 编一条 120 秒 4K 视频，
 * 和别的用例挤同一轮会被拖到超时（单跑约 100s，满载 250s+）。验投屏时用这个配置单跑：
 * `npm run test:ui:tvcast`。
 */
export default defineConfig({
  resolve: {
    alias: {
      '@renderer': resolve(__dirname, 'src/renderer/src'),
      '@shared': resolve(__dirname, 'src/shared')
    }
  },
  test: {
    environment: 'node',
    include: ['e2e/tvcast.e2e.test.ts'],
    setupFiles: ['e2e/setup.ts'],
    testTimeout: 360000,
    hookTimeout: 180000,
    fileParallelism: false,
    sequence: { concurrent: false }
  }
})


