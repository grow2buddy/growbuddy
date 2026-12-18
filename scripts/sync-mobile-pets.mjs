#!/usr/bin/env node
/**
 * 把养成 2D 美术（基础立绘 + 表情层 + 房间背景）同步到手机端静态目录。
 *
 * 手机端与桌面端共用同一套 pets2d 资源与路径规则，组件无需改；
 * 产物目录不入库（见 .gitignore），由 dev:mobile / build:mobile 自动生成。
 */
import { copyFileSync, existsSync, mkdirSync, readdirSync, rmSync, statSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const SOURCE = join(ROOT, 'src/renderer/public/pets2d')
const TARGET = join(ROOT, 'src/mobile/public/pets2d')

if (!existsSync(SOURCE)) {
  process.stdout.write('跳过：还没有 pets2d 美术资源\n')
  process.exit(0)
}

rmSync(TARGET, { recursive: true, force: true })
mkdirSync(TARGET, { recursive: true })

let copied = 0
let bytes = 0
for (const name of readdirSync(SOURCE)) {
  if (!name.endsWith('.webp')) continue
  const from = join(SOURCE, name)
  if (!statSync(from).isFile()) continue
  copyFileSync(from, join(TARGET, name))
  copied += 1
  bytes += statSync(from).size
}

process.stdout.write(
  `手机端养成美术：${copied} 张（约 ${(bytes / 1024 / 1024).toFixed(2)}MB）\n`
)
