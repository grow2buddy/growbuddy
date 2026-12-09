/* 打包前清理原生模块的本地编译残留。
 *
 * 背景：better-sqlite3 13.2.0 的两个行为变更里，第一条是「本地存在自行编译的二进制时，
 * 优先加载本地编译产物而不是包内预编译包」。本机换过 Node / Electron 版本后残留的
 * node_modules/better-sqlite3/build 会被静默带上，装机版就可能出现
 * "本地能跑、装机版报 NODE_MODULE_VERSION 不匹配" 这类难以复现的问题。
 *
 * 做法：打包前删掉本地 build 目录，让包内自带的 Node-API 预编译包（prebuilds/）生效。
 * 清理是幂等的，没有残留时只打印一行提示，不影响打包流程。
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const MODULE = path.join(ROOT, 'node_modules', 'better-sqlite3')

if (!fs.existsSync(MODULE)) {
  console.log('  • 跳过原生模块清理：node_modules/better-sqlite3 不存在')
  process.exit(0)
}

const buildDir = path.join(MODULE, 'build')
if (fs.existsSync(buildDir)) {
  try {
    fs.rmSync(buildDir, { recursive: true, force: true })
    console.log('  • 已清理 better-sqlite3 本地编译产物（build/），改用预编译包')
  } catch (error) {
    // 文件被占用时提示但不中断：打包仍会继续，只是有可能带上旧产物
    console.log(`  • 清理 better-sqlite3/build 失败（请关闭占用进程后重试）：${error.message}`)
  }
} else {
  console.log('  • better-sqlite3 无本地编译残留（build/ 不存在）')
}

const prebuild = path.join(MODULE, 'prebuilds', `${process.platform}-${process.arch}.node`)
if (!fs.existsSync(prebuild)) {
  console.log(
    `  • 警告：未找到 ${process.platform}-${process.arch} 的预编译包，` +
      '装机版可能无法加载 better-sqlite3'
  )
}