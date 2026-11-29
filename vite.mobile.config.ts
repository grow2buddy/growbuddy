import { resolve } from 'path'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// 手机 / 平板端独立应用：产出 Capacitor 使用的静态资源到 dist-mobile/
export default defineConfig({
  root: resolve(__dirname, 'src/mobile'),
  base: './',
  resolve: {
    alias: {
      '@shared': resolve(__dirname, 'src/shared')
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
    emptyOutDir: true
  }
})
