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
  css: {
    postcss: {
      // 电视自带 System WebView 是 Chrome 66，构建期把 flex gap 降级、并拦截新语法
      plugins: [require('./scripts/tv-compat-postcss.cjs')()]
    }
  },
  build: {
    outDir: resolve(__dirname, 'resources/tv-web'),
    emptyOutDir: true,
    target: 'chrome66',
    cssTarget: 'chrome66'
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
