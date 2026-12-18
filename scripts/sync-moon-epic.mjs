#!/usr/bin/env node
/**
 * 同步《同一轮月亮下》内容到项目内置数据。
 *
 * 内容源（飞书在线表 / 在线文档，个人版 my.feishu.cn）：
 *   数据地基 https://my.feishu.cn/sheets/TgPDsFgcmhY44Jt7BBpcPeONnGb （17 张子表）
 *   全书索引 https://my.feishu.cn/sheets/PGOUsDEyWhByHutOX8dc3ySunYg （24 格总览）
 *   12 册成书 + 总目 + 方案文档（docx）
 *
 * 产出：src/shared/moon/data/*.json（运行时只读这些文件，不联网）
 *
 * 用法：node scripts/sync-moon-epic.mjs [--raw]
 *   --raw  同时把飞书原始返回落到 .moon-sync/raw/ 便于审计
 */
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const outDir = path.join(root, 'src', 'shared', 'moon', 'data')
const rawDir = path.join(root, '.moon-sync', 'raw')
const keepRaw = process.argv.includes('--raw')

const SHEET_BASE = 'TgPDsFgcmhY44Jt7BBpcPeONnGb'
const SHEET_INDEX = 'PGOUsDEyWhByHutOX8dc3ySunYg'

const PLAN_DOC = 'AOxAdICPBoT47FxcP8sc8DJVnkh'
const VOLUME_DOCS = [
  ['第一册', 'TqjZdb7fLoVmzqxrGuCcCT0anCe'],
  ['第二册', 'JAIgdax2LoLSnaxWBipcjYKcngg'],
  ['第三册', 'UosWdQyLOoLS1Tx1V1Sc2nLbneb'],
  ['第四册', 'NqkodHAeeoOrRexaA8PcjmbLnjB'],
  ['第五册', 'H44wd5D2doTgowxZR6RcMfZLn7d'],
  ['第六册', 'ZPNadpBXCo64YYxh4KKc7F47nPg'],
  ['第七册', 'CjAFdeJvao8BkDx9TDWc18vPnqh'],
  ['第八册', 'SuN8dTKjwomBq6xNZZ0cgCJenAe'],
  ['第九册', 'Jotodopq8obmT7xf74xcsQgBnre'],
  ['第十册', 'L1Und7omBoMMnaxE8pVcXjmin9g'],
  ['第十一册', 'RAfCd9vW8ozrNxxVPO8c5IncnUz'],
  ['第十二册', 'HjtNd83aNoFj3jxccV4cy6wxn9c']
]

/* ------------------------------ 基础工具 ------------------------------ */

function lark(args) {
  const bin = process.env.LARK_CLI || 'lark-cli'
  const out = execFileSync(bin, args, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 })
  return JSON.parse(out)
}

function parseCsv(text) {
  const rows = []
  let row = []
  let cell = ''
  let quoted = false
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]
    if (quoted) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          cell += '"'
          i++
        } else quoted = false
      } else cell += ch
      continue
    }
    if (ch === '"') quoted = true
    else if (ch === ',') {
      row.push(cell)
      cell = ''
    } else if (ch === '\n') {
      row.push(cell)
      rows.push(row)
      row = []
      cell = ''
    } else if (ch !== '\r') cell += ch
  }
  if (cell !== '' || row.length) {
    row.push(cell)
    rows.push(row)
  }
  return rows
}

const tmpDir = path.join(root, '.moon-sync', 'tmp')

function fetchSheet(token, name, range = 'A1:U900') {
  fs.mkdirSync(tmpDir, { recursive: true })
  const outPath = path.join(tmpDir, `${name}.json`)
  const args = [
    'sheets',
    '+csv-get',
    '--spreadsheet-token',
    token,
    '--sheet-name',
    name,
    '--range',
    range,
    '--output-path',
    outPath
  ]
  const res = lark(args)
  if (!res.ok) throw new Error(`读取子表失败：${name} ${res.error?.message ?? ''}`)
  let csv = res.data?.csv
  if (!csv) {
    // 超过 50000 字节时 CLI 会把整个 data 落到 output_path
    if (!fs.existsSync(outPath)) throw new Error(`子表 ${name} 返回为空且没有落盘文件`)
    csv = JSON.parse(fs.readFileSync(outPath, 'utf8')).csv ?? ''
  }
  const rows = parseCsv(csv)
  if (keepRaw) {
    fs.mkdirSync(rawDir, { recursive: true })
    fs.writeFileSync(path.join(rawDir, `${name}.csv`), csv, 'utf8')
  }
  return rows.map((cells) => cells.map((cell) => cell.trim()))
}

const isBlank = (row) => row.every((cell) => !cell?.length)
const startsWithBookMark = (row) => /^《/.test(row[0] ?? '')

/** 表头定位：找第一行包含指定列名之一的行；数据从它下一行开始 */
function table(rows, headerHints) {
  let headerIdx = -1
  for (let i = 0; i < Math.min(rows.length, 6); i++) {
    const row = rows[i]
    if (headerHints.filter((hint) => row.includes(hint)).length >= Math.min(2, headerHints.length)) {
      headerIdx = i
      break
    }
  }
  const headers = headerIdx >= 0 ? rows[headerIdx] : []
  const dataStart = headerIdx >= 0 ? headerIdx + 1 : 1
  const body = rows
    .slice(dataStart)
    .filter((row) => !isBlank(row) && !startsWithBookMark(row))
  return { headers, body }
}

/** 无表头的表（事件库/器物/地点/真假）：数据从第二行开始 */
function bareTable(rows) {
  return rows
    .slice(1)
    .filter((row) => !isBlank(row) && !startsWithBookMark(row) && !/^(编号|卷|人物)$/.test(row[0] ?? ''))
}

const uniqBy = (list, key) => {
  const seen = new Set()
  return list.filter((item) => {
    const value = key(item)
    if (!value || seen.has(value)) return false
    seen.add(value)
    return true
  })
}

const slug = (text) =>
  text
    .replace(/[《》·／/\s]/g, '')
    .slice(0, 24)

/* ------------------------------ 文档解析 ------------------------------ */

const ENTITIES = { '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&#39;': "'", '&nbsp;': ' ' }

function plain(xml) {
  return xml
    .replace(/<br\s*\/?>/g, '\n')
    .replace(/<\/(p|li|h1|h2|h3|blockquote|td|th)>/g, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&[a-z#0-9]+;/gi, (m) => ENTITIES[m] ?? m)
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

function cellsOf(rowXml) {
  const cells = []
  const re = /<(td|th)[^>]*>([\s\S]*?)<\/\1>/g
  let m
  while ((m = re.exec(rowXml))) cells.push(plain(m[2]).replace(/\n+/g, ' '))
  return cells
}

/** 把飞书 docx 的 XML 转成渲染块序列 */
function toBlocks(xml) {
  const blocks = []
  const re = /<(title|h1|h2|h3|p|blockquote|ol|ul|table|img)([^>]*)>([\s\S]*?)<\/\1>|<img([^>]*)\/>/g
  let m
  while ((m = re.exec(xml))) {
    const tag = m[1]
    const inner = m[3] ?? ''
    if (tag === 'title' || tag === 'h1' || tag === 'h2' || tag === 'h3') {
      const text = plain(inner).replace(/\n+/g, ' ')
      if (text) blocks.push({ t: tag === 'title' ? 'title' : tag, text })
    } else if (tag === 'p') {
      const text = plain(inner)
      if (text) blocks.push({ t: 'p', text })
    } else if (tag === 'blockquote') {
      const text = plain(inner)
      if (text) blocks.push({ t: 'quote', text })
    } else if (tag === 'ol' || tag === 'ul') {
      const items = []
      const liRe = /<li[^>]*>([\s\S]*?)<\/li>/g
      let li
      while ((li = liRe.exec(inner))) {
        const text = plain(li[1]).replace(/\n+/g, ' ')
        if (text) items.push(text)
      }
      if (items.length) blocks.push({ t: 'list', items })
    } else if (tag === 'table') {
      const rows = []
      const trRe = /<tr[^>]*>([\s\S]*?)<\/tr>/g
      let tr
      while ((tr = trRe.exec(inner))) {
        const cells = cellsOf(tr[1])
        if (cells.some((cell) => cell.length)) rows.push(cells)
      }
      if (rows.length) blocks.push({ t: 'table', rows })
    }
  }
  return blocks
}

function fetchDoc(docId) {
  const res = lark(['docs', '+fetch', '--doc', docId])
  if (!res.ok) throw new Error(`读取文档失败：${docId} ${res.error?.message ?? ''}`)
  const content = res.data?.document?.content ?? ''
  if (keepRaw) {
    fs.mkdirSync(rawDir, { recursive: true })
    fs.writeFileSync(path.join(rawDir, `${docId}.xml`), content, 'utf8')
  }
  return { blocks: toBlocks(content), revision: res.data?.document?.revision ?? null }
}

/* ------------------------------ 主流程 ------------------------------ */

const log = (...args) => console.log(...args)

log('① 读数据地基子表…')
const peopleRows = fetchSheet(SHEET_BASE, '人物')
const cardRows = fetchSheet(SHEET_BASE, '卡面')
const sourceRows = fetchSheet(SHEET_BASE, '出处')
const xiaonianRows = fetchSheet(SHEET_BASE, '小年形态')
const questionRows = fetchSheet(SHEET_BASE, '疑问图鉴')
const threadRows = fetchSheet(SHEET_BASE, '三条纵线')
const crossRows = fetchSheet(SHEET_BASE, '通栏卡')
const eventRows = fetchSheet(SHEET_BASE, '事件库')
const thingRows = fetchSheet(SHEET_BASE, '器物图鉴')
const placeRows = fetchSheet(SHEET_BASE, '地点库')
const relationRows = fetchSheet(SHEET_BASE, '关系库')
const truthRows = fetchSheet(SHEET_BASE, '真假图鉴')
const workRows = fetchSheet(SHEET_BASE, '作品图鉴')
const noteRows = fetchSheet(SHEET_BASE, '说明')
const gridRows = fetchSheet(SHEET_INDEX, '24格总览')
log('   完成：14 张子表 + 1 张索引页')

/* 人物 */
const peopleTable = table(peopleRows, ['编号', '姓名'])
const people = uniqBy(
  peopleTable.body.map((row) => {
    const [id, volume, slot, name, life, birth, death, blurb, tier, civ, gender, voice, peers, note] = row
    return {
      id,
      volume,
      slot,
      name,
      life,
      birth: Number(birth) || 0,
      death: Number(death) || 0,
      blurb,
      tier,
      civ,
      gender,
      voice,
      peers: (peers ?? '').split(/[、／]/).map((item) => item.trim()).filter(Boolean),
      note: note ?? ''
    }
  }),
  (item) => item.id
)

/* 卡面：四行谜面 + 三档提示 */
const cardTable = table(cardRows, ['编号', '姓名'])
const cards = new Map()
for (const row of cardTable.body) {
  const [id, , r1, r2, r3, twist, h1, h2, h3] = row
  if (!id) continue
  cards.set(id, {
    riddles: [r1, r2, r3].filter(Boolean),
    twist: twist ?? '',
    hints: [h1, h2, h3].filter(Boolean)
  })
}

/* 出处：能证明什么 / 不能证明什么 */
const sourceTable = table(sourceRows, ['编号', '姓名', '主要出处'])
const sources = new Map()
for (const row of sourceTable.body) {
  const [id, , title, nature, provable, notProvable] = row
  if (!id) continue
  sources.set(id, { title: title ?? '', nature: nature ?? '', provable: provable ?? '', notProvable: notProvable ?? '' })
}

/* 真假图鉴：按人物挂到卡面 */
const truths = uniqBy(
  bareTable(truthRows).map((row) => {
    const [id, person, claim, truth, verdict, kind] = row
    return { id, person, claim, truth, verdict, kind: kind ?? '' }
  }),
  (item) => item.id
)
const truthByPerson = new Map(truths.map((item) => [item.person, item]))

const peopleFull = people.map((person) => {
  const card = cards.get(person.id) ?? { riddles: [], twist: '', hints: [] }
  const source = sources.get(person.id) ?? null
  const truth = truthByPerson.get(person.name) ?? null
  return {
    ...person,
    riddle: card.riddles,
    twist: card.twist,
    hints: card.hints,
    source,
    truth
  }
})

/* 小年形态 */
const xiaonianTable = table(xiaonianRows, ['编号', '卷'])
const xiaonian = uniqBy(
  xiaonianTable.body.map((row) => {
    const [id, volume, slot, form, vessel, action, teacher, look] = row
    return { id, volume, slot, form, vessel, action, teacher, look }
  }),
  (item) => item.id
)

/* 疑问图鉴 */
const questionTable = table(questionRows, ['编号', '问题'])
const questions = uniqBy(
  questionTable.body.map((row) => {
    const [id, at, question, v1, v2, v3, why, person] = row
    return { id, at, question, views: [v1, v2, v3].filter(Boolean), why, person }
  }),
  (item) => item.id
)

/* 三条纵线 */
const threadTable = table(threadRows, ['时刻', '纵线'])
const threads = threadTable.body.map((row) => {
  const [at, line, sentence, change, keywords] = row
  return { at, line, sentence, change, keywords }
})

/* 通栏卡 */
const crossTable = table(crossRows, ['卷', '卡类'])
const cross = crossTable.body.map((row) => {
  const [volume, kind, sentence, items] = row
  return { volume, kind, sentence, items }
})

/* 事件库 */
const events = uniqBy(
  bareTable(eventRows).map((row) => {
    const [id, at, title, year, place, radius, why, person, tag] = row
    return { id, at, title, year, place, radius, why, person, tag: tag ?? '' }
  }),
  (item) => item.id
)

/* 器物图鉴 */
const things = uniqBy(
  bareTable(thingRows).map((row) => {
    const [id, volume, name, solves, today, note] = row
    return { id, volume, name, solves, today, note: note ?? '' }
  }),
  (item) => item.id
)

/* 地点库 */
const places = uniqBy(
  bareTable(placeRows).map((row) => {
    const [id, volume, name, modern, lat, lng, today, events] = row
    return { id, volume, name, modern, lat: Number(lat) || 0, lng: Number(lng) || 0, today, events: events ?? '' }
  }),
  (item) => item.id
)

/* 关系库 */
const relations = uniqBy(
  bareTable(relationRows).map((row) => {
    const [id, type, a, b, sentence, from] = row
    return { id, type, a, b, sentence, from }
  }),
  (item) => item.id
)

/* 作品图鉴 */
const workTable = table(workRows, ['编号', '人物', '作品'])
const works = uniqBy(
  workTable.body.map((row) => {
    const [id, person, title, what, where, original] = row
    return { id, person, title, what, where, original }
  }),
  (item) => item.id
)

/* 24 格总览 */
const gridTable = table(gridRows, ['格号', '四个人'])
const grid = gridTable.body
  .map((row) => {
    const [code, years, four, about, volume, book, theme] = row
    return {
      code,
      years: years ?? '',
      four: (four ?? '').split('／').map((item) => item.trim()).filter(Boolean),
      about: about ?? '',
      volume: volume ?? '',
      book: book ?? '',
      theme: theme ?? ''
    }
  })
  .filter((item) => /^卷/.test(item.code ?? ''))

/* 说明表：整表元信息 */
const notes = table(noteRows, ['项', '内容']).body.filter((row) => row[0] && row[1])

fs.mkdirSync(outDir, { recursive: true })
const write = (name, data) => {
  fs.writeFileSync(path.join(outDir, name), `${JSON.stringify(data, null, 1)}\n`, 'utf8')
  const size = fs.statSync(path.join(outDir, name)).size
  log(`   ${name.padEnd(18)} ${Array.isArray(data) ? `${data.length} 条` : '对象'}  ${(size / 1024).toFixed(1)} KB`)
}

log('② 写内置数据…')
write('people.json', peopleFull)
write('grid.json', grid)
write('xiaonian.json', xiaonian)
write('truth.json', truths)
write('questions.json', questions)
write('threads.json', threads)
write('cross.json', cross)
write('events.json', events)
write('things.json', things)
write('places.json', places)
write('relations.json', relations)
write('works.json', works)
write('notes.json', notes.map((row) => ({ key: row[0], value: row[1] })))

log('③ 读 12 册成书 + 方案文档…')
const volumes = []
for (const [title, id] of VOLUME_DOCS) {
  const doc = fetchDoc(id)
  volumes.push({ id, title, blocks: doc.blocks, revision: doc.revision })
  log(`   ${title}  ${doc.blocks.length} 块`)
}
write('volumes.json', volumes)
const plan = fetchDoc(PLAN_DOC)
write('plan.json', { blocks: plan.blocks, revision: plan.revision })

const meta = {
  generatedAt: new Date().toISOString(),
  source: {
    sheets: `https://my.feishu.cn/sheets/${SHEET_BASE}`,
    index: `https://my.feishu.cn/sheets/${SHEET_INDEX}`,
    plan: `https://my.feishu.cn/docx/${PLAN_DOC}`
  },
  counts: {
    people: peopleFull.length,
    grid: grid.length,
    xiaonian: xiaonian.length,
    truth: truths.length,
    questions: questions.length,
    threads: threads.length,
    cross: cross.length,
    events: events.length,
    things: things.length,
    places: places.length,
    relations: relations.length,
    works: works.length,
    volumes: volumes.length,
    volumeBlocks: volumes.reduce((sum, item) => sum + item.blocks.length, 0),
    planBlocks: plan.blocks.length
  }
}
write('meta.json', meta)

log('④ 自检…')
const problems = []
if (meta.counts.people !== 96) problems.push(`人物应为 96，实际 ${meta.counts.people}`)
if (meta.counts.grid !== 24) problems.push(`24 格总览应为 24，实际 ${meta.counts.grid}`)
if (meta.counts.volumes !== 12) problems.push(`成书应为 12 册，实际 ${meta.counts.volumes}`)
for (const slot of grid) {
  if (slot.four.length !== 4) problems.push(`${slot.code} 只有 ${slot.four.length} 人`)
}
for (const person of peopleFull) {
  if (person.riddle.length !== 3) problems.push(`${person.id} ${person.name} 谜面只有 ${person.riddle.length} 行`)
  if (person.hints.length !== 3) problems.push(`${person.id} ${person.name} 提示只有 ${person.hints.length} 档`)
}
if (problems.length) {
  log(`   发现问题 ${problems.length} 处：`)
  problems.slice(0, 20).forEach((item) => log(`   - ${item}`))
  process.exitCode = 1
} else {
  log('   全部通过')
}
