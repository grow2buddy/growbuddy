#!/usr/bin/env node
/**
 * 把语音包里「小芽」的那部分同步到手机端静态目录。
 *
 * 手机端没有养成小屋，只带 sprout/*.mp3（约 1.1MB）；桌面端仍用 src/renderer/public/voice 全量。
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
const sprout = (index.entries ?? []).filter((entry) => entry.role === 'sprout')

rmSync(join(TARGET, 'sprout'), { recursive: true, force: true })
mkdirSync(join(TARGET, 'sprout'), { recursive: true })

let copied = 0
for (const entry of sprout) {
  const from = join(SOURCE, entry.file)
  if (!existsSync(from)) continue
  const to = join(TARGET, entry.file)
  mkdirSync(dirname(to), { recursive: true })
  copyFileSync(from, to)
  copied += 1
}

// 手机端只需要小芽的条目，索引也裁一份，免得运行时去请求不存在的养成物音频
const mobileIndex = {
  ...index,
  entries: sprout,
  voices: { sprout: index.voices?.sprout }
}
writeFileSync(join(TARGET, 'index.json'), `${JSON.stringify(mobileIndex, null, 2)}\n`)

const files = readdirSync(join(TARGET, 'sprout')).length
process.stdout.write(`手机端语音包：${copied} 条（目录内 ${files} 个文件）\n`)
