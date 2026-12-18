#!/usr/bin/env node
/**
 * 把语音包里手机端需要的那部分同步到手机端静态目录。
 *
 * 手机端带：小芽 87 条 + 七种养成物/植物的非变体 141 条（约 1.61MB）。
 * 成长变声 / 情绪变声 63 条（id 带 @young / @grown / @low）仍为桌面专属，
 * 缺失时播放器自动回退基础音。
 * 产物目录不入库（见 .gitignore），由 dev:mobile / build:mobile 自动生成。
 */
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const SOURCE = join(ROOT, 'src/renderer/public/voice')
const TARGET = join(ROOT, 'src/mobile/public/voice')

if (!existsSync(join(SOURCE, 'index.json'))) {
  process.stdout.write('跳过：还没有语音包，先跑 npm run voice:bake\n')
  process.exit(0)
}

const index = JSON.parse(readFileSync(join(SOURCE, 'index.json'), 'utf8'))
// 小芽全部 + 养成物/植物非变体；变体（@young / @grown / @low）先不随包
const wanted = (index.entries ?? []).filter(
  (entry) => entry.role === 'sprout' || !String(entry.id).includes('@')
)

rmSync(TARGET, { recursive: true, force: true })
mkdirSync(TARGET, { recursive: true })

let copied = 0
for (const entry of wanted) {
  const from = join(SOURCE, entry.file)
  if (!existsSync(from)) continue
  const to = join(TARGET, entry.file)
  mkdirSync(dirname(to), { recursive: true })
  copyFileSync(from, to)
  copied += 1
}

// 索引裁成手机端实际带的条目，避免运行时去请求不存在的变体音频
const mobileIndex = {
  ...index,
  entries: wanted,
  voices: index.voices
}
writeFileSync(join(TARGET, 'index.json'), `${JSON.stringify(mobileIndex, null, 2)}\n`)

const bytes = wanted.reduce((sum, entry) => sum + (Number(entry.bytes) || 0), 0)
process.stdout.write(
  `手机端语音包：${copied} 条（约 ${(bytes / 1024 / 1024).toFixed(2)}MB）\n`
)
