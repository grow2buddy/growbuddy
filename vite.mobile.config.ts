import { resolve } from 'path'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// 手机 / 平板端独立应用：产出 Capacitor 使用的静态资源到 dist-mobile/
export default defineConfig({
  root: resolve(__dirname, 'src/mobile'),
  base: './',
  resolve: {
    alias: {
      '@shared': resolve(__dirname, 'src/shared'),
      // 手机端复用桌面同一份预合成语音播放器，避免两端行为分叉
      '@renderer': resolve(__dirname, 'src/renderer/src')
    }
  },
  plugins: [react()],
  server: {
    port: 5181,
    strictPort: true,
    host: true
  },
  build: {
    outDir: resolve(__dirname, 'dist-mobile'),
    emptyOutDir: true,
    // Android 10 及更老的 WebView 可能停在 Chrome 80 左右，
    // 需要把 ??= / 可选链等语法降级，否则真机或模拟器会白屏。
    target: 'chrome80'
  }
})
