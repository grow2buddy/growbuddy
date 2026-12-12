#!/usr/bin/env node
/**
 * 家长精选阅读材料的命令行入口（先顶着，后面接 App 界面）
 *
 * 数据写在 %APPDATA%\GrowBuddy\readings.json，家庭桥每次请求都现读，
 * 所以加完文章不用重启 App，板子上点「读书」就能看到。
 *
 * 用法：
 *   node scripts/gbcontent.cjs list
 *   node scripts/gbcontent.cjs add --title "小猫钓鱼" --file D:\a.txt
 *   node scripts/gbcontent.cjs add --title "小猫钓鱼" --text "从前有一只小猫……"
 *   node scripts/gbcontent.cjs add --title "小猫钓鱼" --file a.txt --child 东东
 *   node scripts/gbcontent.cjs del <id前缀>
 *   node scripts/gbcontent.cjs childs
 */
const fs = require('node:fs')
const path = require('node:path')
const os = require('node:os')
const crypto = require('node:crypto')

const APPDATA = process.env.APPDATA || path.join(os.homedir(), 'AppData', 'Roaming')
const ROOT = path.join(APPDATA, 'GrowBuddy')
const FILE = path.join(ROOT, 'readings.json')
const DB = path.join(ROOT, 'growup.db')

function load() {
  try {
    const parsed = JSON.parse(fs.readFileSync(FILE, 'utf8'))
    return Array.isArray(parsed) ? parsed : parsed.items || []
  } catch {
    return []
  }
}

function save(items) {
  fs.mkdirSync(path.dirname(FILE), { recursive: true })
  fs.writeFileSync(FILE, JSON.stringify({ version: 1, items }, null, 2), 'utf8')
}

function children() {
  try {
    const Database = require('better-sqlite3')
    const db = new Database(DB, { readonly: true })
    const rows = db.prepare('SELECT id, name FROM children').all()
    db.close()
    return rows
  } catch (error) {
    return []
  }
}

function resolveChild(value) {
  if (!value) return ''
  const list = children()
  const hit = list.find((item) => item.name === value || item.id === value)
  if (hit) return hit.id
  console.warn(`⚠ 没在数据库里找到孩子「${value}」，先按 id 原样存；现有孩子：${list.map((i) => i.name).join('、') || '（读不到，App 可能没关）'}`)
  return value
}

function parseArgs(argv) {
  const out = { _: [] }
  for (let i = 0; i < argv.length; i++) {
    const item = argv[i]
    if (item.startsWith('--')) {
      const key = item.slice(2)
      const next = argv[i + 1]
      if (!next || next.startsWith('--')) out[key] = true
      else {
        out[key] = next
        i++
      }
    } else out._.push(item)
  }
  return out
}

const args = parseArgs(process.argv.slice(2))
const cmd = args._[0] || 'list'

if (cmd === 'childs') {
  const list = children()
  if (!list.length) console.log('读不到孩子们（需要关掉 App 再跑，或没装 better-sqlite3）')
  for (const item of list) console.log(`${item.name}  ${item.id}`)
  process.exit(0)
}

if (cmd === 'list') {
  const items = load().sort((a, b) => (a.sort || 0) - (b.sort || 0))
  if (!items.length) console.log(`还没有文章：${FILE}`)
  for (const item of items) {
    const who = item.childId ? item.childId : '所有孩子'
    console.log(`${item.id.slice(0, 8)}  ${item.title}  ${item.body.length}字  ${who}`)
  }
  process.exit(0)
}

if (cmd === 'del') {
  const key = args._[1]
  if (!key) {
    console.error('用法：gbcontent.cjs del <id前缀>')
    process.exit(1)
  }
  const items = load()
  const left = items.filter((item) => !item.id.startsWith(key))
  if (left.length === items.length) console.error('没找到匹配的文章')
  else {
    save(left)
    console.log(`已删除 ${items.length - left.length} 篇`)
  }
  process.exit(0)
}

if (cmd === 'add') {
  const title = typeof args.title === 'string' ? args.title.trim() : ''
  let body = ''
  if (typeof args.file === 'string') body = fs.readFileSync(args.file, 'utf8')
  else if (typeof args.text === 'string') body = args.text
  if (!title || !body.trim()) {
    console.error('用法：gbcontent.cjs add --title "标题" --file 文件.txt（或 --text "正文"）')
    process.exit(1)
  }
  body = body.replace(/\r\n?/g, '\n').trim()
  if (body.length > 600) console.warn(`⚠ 正文 ${body.length} 字，超过单篇 600 字的上限，屏上会被截到 8 页`)
  const now = new Date().toISOString()
  const items = load()
  const childId = resolveChild(typeof args.child === 'string' ? args.child : '')
  const exist = items.findIndex((item) => item.title === title && item.childId === childId)
  const record = {
    id: existing(items, exist) || crypto.randomUUID(),
    childId,
    title,
    body,
    sort: typeof args.sort === 'string' ? Number(args.sort) : items.length,
    createdAt: exist >= 0 ? items[exist].createdAt : now,
    updatedAt: now
  }
  if (exist >= 0) items[exist] = record
  else items.push(record)
  save(items)
  const pages = Math.ceil(body.length / 230) || 1
  console.log(`${exist >= 0 ? '已更新' : '已添加'}《${title}》 ${body.length} 字，约 ${pages} 屏`)
  process.exit(0)
}

function existing(items, index) {
  return index >= 0 ? items[index].id : ''
}

console.error(`未知命令：${cmd}`)
process.exit(1)