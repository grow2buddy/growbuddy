#!/usr/bin/env node
/**
 * 校验诗词素材是否就绪。
 *
 * poetry 已拆到独立仓 growbuddy-media，主仓以 submodule 挂在
 * src/renderer/public/poetry。没初始化子模块时目录是空的，
 * 开发时看不到插画、打包时也拿不到分片素材，所以这里提前失败并给出修复命令。
 *
 * 用法：npm run media:check
 */

import { execFileSync } from 'node:child_process'
import { existsSync, readdirSync, statSync } from 'node:fs'
import { dirname, join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const POETRY_DIR = join(ROOT, 'src', 'renderer', 'public', 'poetry')
const SUBMODULE_PATH = 'src/renderer/public/poetry'

/** 各子目录的期望文件数下限。低于这个数说明素材缺失或子模块没拉全。 */
const EXPECTED_MIN = {
  scenes: 2600,
  'audio-lines': 1400,
  audio: 260,
  icons: 260
}

function countFiles(dir) {
  let total = 0
  for (const entry of readdirSync(dir)) {
    if (entry === '.git') continue
    const full = join(dir, entry)
    const info = statSync(full)
    total += info.isDirectory() ? countFiles(full) : 1
  }
  return total
}

function submoduleState() {
  try {
    const out = execFileSync('git', ['submodule', 'status', '--', SUBMODULE_PATH], {
      cwd: ROOT,
      encoding: 'utf8'
    }).trim()
    if (out.startsWith('-')) return 'uninitialized'
    if (out.startsWith('+')) return 'mismatch'
    return 'ok'
  } catch {
    return 'unknown'
  }
}

const problems = []

if (!existsSync(POETRY_DIR)) {
  problems.push(`素材目录不存在：${relative(ROOT, POETRY_DIR)}`)
} else {
  const state = submoduleState()
  if (state === 'uninitialized') {
    problems.push('诗词素材子模块尚未初始化')
  } else if (state === 'mismatch') {
    problems.push('诗词素材子模块的提交与主仓记录的不一致')
  }

  console.log('诗词素材子目录：')
  for (const [name, min] of Object.entries(EXPECTED_MIN)) {
    const dir = join(POETRY_DIR, name)
    if (!existsSync(dir)) {
      problems.push(`缺少子目录 ${name}（应为 ${relative(ROOT, dir)}）`)
      console.log(`  ${name.padEnd(12)} 缺失`)
      continue
    }
    const count = countFiles(dir)
    console.log(`  ${name.padEnd(12)} ${String(count).padStart(5)} 个（下限 ${min}）`)
    if (count < min) problems.push(`${name} 只有 ${count} 个文件，低于下限 ${min}`)
  }
  console.log(`  合计         ${String(countFiles(POETRY_DIR)).padStart(5)} 个`)
}

if (problems.length > 0) {
  console.error('\n素材校验未通过：')
  for (const item of problems) console.error(`  - ${item}`)
  console.error('\n修复：git submodule update --init --recursive')
  console.error('素材仓地址：https://gitee.com/growbuddy/growbuddy-media')
  process.exit(1)
}

console.log('\n素材校验通过。')
