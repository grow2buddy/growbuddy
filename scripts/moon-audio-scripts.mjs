// 生成《同一轮月亮下》12 册「开卷朗读」文本：assets-src/moon/audio/scripts.json
import fs from 'node:fs'
import path from 'node:path'

const root = path.resolve(import.meta.dirname, '..')
const read = (p) => JSON.parse(fs.readFileSync(path.join(root, p), 'utf8'))
const volumes = read('src/shared/moon/data/volumes.json')
const grid = read('src/shared/moon/data/grid.json')

const clean = (text) =>
  text
    .replace(/[“”]/g, '')
    .replace(/\s+/g, '')
    .replace(/——/g, '，')
    .trim()

const scripts = volumes.map((item, index) => {
  const heading = item.blocks.find((block) => block.t === 'title')?.text ?? item.title
  const [, volumePart] = heading.split('·')
  const volumeName = clean(volumePart ?? '').replace(/^卷[一二三四五六七八九十]+：/, '')
  const quote = clean(item.blocks.find((block) => block.t === 'quote')?.text ?? '')
  const introBlock =
    item.blocks.find((block) => block.t === 'p' && block.text.startsWith(`${item.title}含两格`)) ??
    item.blocks.find((block) => block.t === 'p')
  const intro = clean(introBlock?.text ?? '')
  const text = [`《同一轮月亮下》，${item.title}，${volumeName}。`, quote, intro].filter(Boolean).join('\n')
  return {
    key: `v${String(index + 1).padStart(2, '0')}`,
    volumeId: item.id,
    title: `${item.title} ${volumeName}`,
    chars: text.replace(/\n/g, '').length,
    text
  }
})

fs.mkdirSync(path.join(root, 'assets-src/moon/audio'), { recursive: true })
fs.writeFileSync(path.join(root, 'assets-src/moon/audio/scripts.json'), JSON.stringify(scripts, null, 2), 'utf8')
for (const item of scripts) console.log(item.key, item.chars, item.title)
