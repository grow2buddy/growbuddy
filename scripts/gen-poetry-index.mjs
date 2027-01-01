/*
 * 重新生成客户端诗词完整性索引 src/main/artifacts/poetryIndex.generated.ts。
 *
 * 什么时候必须跑：
 *   - growbuddy-media 子模块更新了诗词素材（新增/替换封面、音频、场景图）之后；
 *   - 发版前（scripts/gitee-release.mjs 打诗词分片时会自动重建一次，保证包与索引一致）。
 *
 * 运行：node scripts/gen-poetry-index.mjs
 */
import { existsSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { collectPieceFiles, assertCoverage, writePoetryIndex } from './poetry-pieces.mjs'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const SOURCE = join(ROOT, 'src', 'renderer', 'public', 'poetry')

if (!existsSync(SOURCE)) {
  console.error(`❌ 找不到诗词素材目录：${SOURCE}（growbuddy-media 子模块是否已初始化？）`)
  process.exit(1)
}

const collected = collectPieceFiles(SOURCE)
assertCoverage(SOURCE, collected)
const counts = writePoetryIndex(ROOT, collected)

const total = Object.values(counts).reduce((sum, n) => sum + n, 0)
const unique = new Set(Object.values(collected).flat()).size
console.log('✅ 已生成诗词完整性索引')
for (const [key, n] of Object.entries(counts)) console.log(`   ${key}: ${n} 个文件`)
console.log(`   合计 ${total} 个条目 / ${unique} 个不重复文件`)
