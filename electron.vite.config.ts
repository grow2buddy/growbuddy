import { resolve } from 'path'
import { defineConfig } from 'electron-vite'
import react from '@vitejs/plugin-react'

// electron-vite 5：externalizeDepsPlugin / bytecodePlugin 已弃用，
// 改用 build.externalizeDeps / build.bytecode（externalizeDeps 默认开启）。
export default defineConfig({
  main: {
    build: {
      // ai / @ai-sdk/openai-compatible 需要打进 bundle，其余依赖保持 external
      externalizeDeps: { exclude: ['ai', '@ai-sdk/openai-compatible'] }
    }
  },
  preload: {
    build: {
      // 渲染进程 sandbox: true，preload 不能 require node_modules，依赖全部内联成单文件
      externalizeDeps: false
    }
  },
  renderer: {
    resolve: {
      alias: {
        '@renderer': resolve('src/renderer/src'),
        '@shared': resolve('src/shared')
      }
    },
    plugins: [react()],
    worker: {
      format: 'es'
    }
  }
})