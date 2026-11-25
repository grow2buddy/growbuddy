import { resolve } from 'path'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// 电视端 Web：独立入口，构建到 resources/tv-web，由电脑端 HTTP 服务同源提供
export default defineConfig({
  root: resolve(__dirname, 'src/tv'),
  base: './',
  resolve: {
    alias: {
      '@shared': resolve(__dirname, 'src/shared')
    }
  },
  plugins: [react()],
  build: {
    outDir: resolve(__dirname, 'resources/tv-web'),
    emptyOutDir: true,
    target: 'chrome69',
    cssTarget: 'chrome69'
  },
  server: {
    host: '0.0.0.0',
    port: 5181,
    strictPort: true,
    proxy: {
      '/tv-link': {
        target: process.env.GROWDBUDDY_TV_API ?? 'http://127.0.0.1:18760',
        changeOrigin: true
      }
    }
  }
})
