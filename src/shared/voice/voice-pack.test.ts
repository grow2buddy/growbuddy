import { createHash } from 'node:crypto'
import { existsSync, readFileSync, statSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { voiceCatalog } from './catalog'
import { voiceTextHash } from './hash'
import { buildVoiceLookup, findVoiceEntry, parseVoicePack } from './pack'

/**
 * 音频覆盖度：单测里重算一遍 `index.json`，和烘焙脚本算的指纹对账。
 *
 * 这是「文案改了没重烘」的最后一道闸：脚本用 JS 算 hash、运行时用 TS 算，
 * 两边只要有一处手滑，这里就会红。CI 里与 `npm run voice:check` 一起跑。
 */

const HERE = dirname(fileURLToPath(import.meta.url))
const VOICE_DIR = resolve(HERE, '../../renderer/public/voice')
const INDEX_PATH = join(VOICE_DIR, 'index.json')

describe('语音包覆盖度', () => {
  it('索引存在且能被解析', () => {
    expect(existsSync(INDEX_PATH)).toBe(true)
    const index = parseVoicePack(JSON.parse(readFileSync(INDEX_PATH, 'utf8')))
    expect(index).not.toBeNull()
  })

  it('每条台词都有音频，指纹与文件对得上', () => {
    const index = parseVoicePack(JSON.parse(readFileSync(INDEX_PATH, 'utf8')))
    expect(index).not.toBeNull()
    const lookup = buildVoiceLookup(index!)
    const catalog = voiceCatalog()

    const missing: string[] = []
    for (const line of catalog) {
      const entry = findVoiceEntry(
        index!,
        { role: line.role, text: line.text, variant: line.variant },
        lookup
      )
      if (!entry) {
        missing.push(line.id)
        continue
      }
      const file = join(VOICE_DIR, entry.file)
      if (!existsSync(file) || statSync(file).size < 1024) missing.push(`${line.id}(文件)`)
    }
    expect(missing).toEqual([])

    // 索引里不能有比台词表多出来的东西（多出来说明脚本和代码不同步）
    expect(index!.entries.length).toBe(catalog.length)
  })

  it('索引里的 textHash 与实际文本一致', () => {
    const index = parseVoicePack(JSON.parse(readFileSync(INDEX_PATH, 'utf8')))
    const wrong = index!.entries.filter((entry) => entry.textHash !== voiceTextHash(entry.text))
    expect(wrong.map((entry) => entry.id)).toEqual([])
  })

  it('文件内容与记录的 sha256 一致', () => {
    const index = parseVoicePack(JSON.parse(readFileSync(INDEX_PATH, 'utf8')))
    const broken: string[] = []
    for (const entry of index!.entries) {
      if (!entry.sha256) continue
      const buffer = readFileSync(join(VOICE_DIR, entry.file))
      const digest = createHash('sha256').update(buffer).digest('hex')
      if (digest !== entry.sha256 || buffer.length !== entry.bytes) broken.push(entry.id)
    }
    expect(broken).toEqual([])
  })
})
