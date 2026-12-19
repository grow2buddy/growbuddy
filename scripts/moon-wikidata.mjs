#!/usr/bin/env node
/**
 * 《同一轮月亮下》的外链与依据：Wikidata 映射（L1）、快照解析（L2）、引用回填（L3）。
 *
 * 三条子命令：
 *   link      给 96 人 / 122 地点 / 65 作品配 Wikidata QID，并做生卒、坐标、馆藏校验
 *   snapshot  把本地 Wikidata 快照（.nt / .ndjson）过滤成一个小库，供离线 join
 *   refs      从那个小库回填引用，写进 src/shared/moon/data/external/wikidata.json
 *
 * 约定：
 *   - 构建期跑，运行时只读 data/external/wikidata.json，绝不联网
 *   - 缓存落到仓库外（默认 %USERPROFILE%\.growbuddy\wikidata），不污染 git status
 *   - 只写 wikidata.json，内容口径以飞书同步出来的 data/*.json 为准
 *
 * 例：
 *   node scripts/moon-wikidata.mjs link --only=people
 *   node scripts/moon-wikidata.mjs link --import .\wikidata-links.json
 *   node scripts/moon-wikidata.mjs snapshot --file D:\wikidata\main.nt.gz
 *   node scripts/moon-wikidata.mjs snapshot --selftest
 *   node scripts/moon-wikidata.mjs refs
 */
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import readline from 'node:readline'
import zlib from 'node:zlib'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const dataDir = path.join(root, 'src', 'shared', 'moon', 'data')
const outFile = path.join(dataDir, 'external', 'wikidata.json')
const cacheDir = process.env.GROWBUDDY_WIKIDATA_CACHE || path.join(os.homedir(), '.growbuddy', 'wikidata')
const UA = 'GrowBuddy-moon-link/1.0 (local build; https://gitee.com/xl_wenqiang/growbuddy)'

const args = process.argv.slice(2)
const cmd = args[0]
const opt = (name, fallback = null) => {
  const inline = args.find((item) => item.startsWith(`--${name}=`))
  if (inline) return inline.split('=').slice(1).join('=')
  const index = args.indexOf(`--${name}`)
  if (index >= 0) {
    const next = args[index + 1]
    return next && !next.startsWith('--') ? next : true
  }
  return fallback
}

const readJson = (name) => JSON.parse(fs.readFileSync(path.join(dataDir, `${name}.json`), 'utf8'))
const writeJson = (file, value) => {
  fs.mkdirSync(path.dirname(file), { recursive: true })
  fs.writeFileSync(file, `${JSON.stringify(value, null, 2)}\n`, 'utf8')
}

function loadExternal() {
  try {
    return JSON.parse(fs.readFileSync(outFile, 'utf8'))
  } catch {
    return { version: 1, generatedAt: null, source: 'wikidata', links: {}, refs: {} }
  }
}

/** 生卒年：Wikidata 里记作 +0551-01-01T00:00:00Z / -0551-… */
function yearsFrom(claims, property) {
  const rows = claims?.[property] ?? []
  return rows
    .map((row) => row?.mainsnak?.datavalue?.value?.time)
    .filter((time) => typeof time === 'string')
    .map((time) => {
      const match = time.match(/^([+-])(\d+)-/)
      if (!match) return null
      return (match[1] === '-' ? -1 : 1) * Number(match[2])
    })
    .filter((year) => Number.isFinite(year))
}

function claimQids(claims, property) {
  const rows = claims?.[property] ?? []
  return rows
    .map((row) => row?.mainsnak?.datavalue?.value?.id)
    .filter((id) => typeof id === 'string')
}

function coordinateOf(claims) {
  const value = claims?.P625?.[0]?.mainsnak?.datavalue?.value
  if (!value) return null
  const { latitude, longitude } = value
  return Number.isFinite(latitude) && Number.isFinite(longitude) ? { lat: latitude, lng: longitude } : null
}

function distanceKm(a, b) {
  const rad = Math.PI / 180
  const dLat = (b.lat - a.lat) * rad
  const dLng = (b.lng - a.lng) * rad
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLng / 2) ** 2
  return 2 * 6371 * Math.asin(Math.sqrt(h))
}

async function api(params) {
  const url = `https://www.wikidata.org/w/api.php?${new URLSearchParams({ ...params, format: 'json' })}`
  const res = await fetch(url, { headers: { 'User-Agent': UA, Accept: 'application/json' } })
  if (!res.ok) throw new Error(`HTTP ${res.status} ${url}`)
  return res.json()
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

/** 人物打分：生卒年为主，性别、标签为辅 */
function scorePerson(person, entity) {
  const claims = entity.claims ?? {}
  const basis = []
  let score = 0

  const births = yearsFrom(claims, 'P569')
  const deaths = yearsFrom(claims, 'P570')
  if (births.length && Number.isFinite(person.birth)) {
    const diff = Math.min(...births.map((year) => Math.abs(year - person.birth)))
    if (diff <= 2) {
      score += 3
      basis.push('P569')
    } else if (diff > 20) {
      score -= 12
    }
  }
  if (deaths.length && Number.isFinite(person.death)) {
    const diff = Math.min(...deaths.map((year) => Math.abs(year - person.death)))
    if (diff <= 2) {
      score += 3
      basis.push('P570')
    } else if (diff > 20) {
      score -= 12
    }
  }

  const gender = claimQids(claims, 'P21')[0]
  if (gender === 'Q6581097' && person.gender === '男') {
    score += 1
    basis.push('P21')
  }
  if (gender === 'Q6581072' && person.gender === '女') {
    score += 1
    basis.push('P21')
  }

  const label = entity.labels?.zh?.value
  if (label && label === person.name) score += 3

  return { score, basis }
}

function scorePlace(place, entity) {
  const target = { lat: place.lat, lng: place.lng }
  const point = coordinateOf(entity.claims ?? {})
  if (!point) return { score: 0, basis: [] }
  const km = distanceKm(target, point)
  if (km <= 5) return { score: 5, basis: ['P625'] }
  if (km <= 20) return { score: 2, basis: ['P625'] }
  return { score: -10, basis: [] }
}

function scoreWork(work, entity, personQid) {
  const claims = entity.claims ?? {}
  const basis = []
  let score = 0
  if (personQid && claimQids(claims, 'P170').includes(personQid)) {
    score += 4
    basis.push('P170')
  }
  const label = entity.labels?.zh?.value ?? entity.labels?.en?.value
  if (label && (label === work.title || work.title.includes(label))) score += 2
  return { score, basis }
}

function pickConfidence(score) {
  if (score >= 6) return 'high'
  if (score >= 3) return 'medium'
  return 'low'
}

async function runLink() {
  const people = readJson('people')
  const places = readJson('places')
  const works = readJson('works')
  const only = opt('only', 'all')
  const limit = Number(opt('limit', 0)) || 0
  const delay = Number(opt('delay', 1100)) || 1100
  const importedFile = opt('import', null)

  const external = loadExternal()

  if (importedFile) {
    const imported = JSON.parse(fs.readFileSync(path.resolve(importedFile), 'utf8'))
    let count = 0
    for (const [id, link] of Object.entries(imported)) {
      external.links[id] = {
        qid: link.qid,
        label: link.label,
        description: link.description,
        basis: link.basis ?? ['import'],
        confidence: link.confidence ?? 'medium',
        checkedAt: new Date().toISOString(),
        note: link.note ?? '导入'
      }
      count += 1
    }
    external.generatedAt = new Date().toISOString()
    writeJson(outFile, external)
    console.log(`导入 ${count} 条映射 → ${path.relative(root, outFile)}`)
    return
  }

  const targets = []
  const personIdByName = new Map(people.map((person) => [person.name, person.id]))
  if (only === 'all' || only === 'people') {
    for (const person of people) targets.push({ kind: 'person', id: person.id, name: person.name, item: person })
  }
  if (only === 'all' || only === 'places') {
    for (const place of places) targets.push({ kind: 'place', id: place.id, name: place.name, item: place })
  }
  if (only === 'all' || only === 'works') {
    for (const work of works) targets.push({ kind: 'work', id: work.id, name: work.title, item: work })
  }

  const queue = limit > 0 ? targets.slice(0, limit) : targets
  console.log(`待配 ${queue.length} 条（${only}），逐条检索 …`)

  let done = 0
  let failed = 0
  for (const target of queue) {
    try {
      const searches = [target.name]
      if (target.item.name && target.item.name !== target.name) searches.push(target.item.name)
      let candidates = []
      for (const text of searches) {
        const result = await api({ action: 'wbsearchentities', search: text, language: 'zh', uselang: 'zh', type: 'item', limit: 5 })
        candidates = result.search ?? []
        if (candidates.length) break
        await sleep(delay)
      }
      if (!candidates.length) {
        external.links[target.id] = {
          qid: null,
          basis: [],
          confidence: 'low',
          checkedAt: new Date().toISOString(),
          note: '按中文名没搜到候选，需要人工补外文名'
        }
        failed += 1
        done += 1
        continue
      }

      const ids = candidates.slice(0, 5).map((item) => item.id)
      await sleep(delay)
      const entities = await api({
        action: 'wbgetentities',
        ids: ids.join('|'),
        props: 'labels|descriptions|claims',
        languages: 'zh|en'
      })

      const scored = ids.map((qid) => {
        const entity = entities.entities?.[qid] ?? {}
        let score = { score: 0, basis: [] }
        if (target.kind === 'person') score = scorePerson(target.item, entity)
        if (target.kind === 'place') score = scorePlace(target.item, entity)
        if (target.kind === 'work') {
          const personId = personIdByName.get(target.item.person)
          const personQid = personId ? external.links[personId]?.qid : undefined
          score = scoreWork(target.item, entity, personQid)
        }
        return {
          qid,
          label: entity.labels?.zh?.value ?? entity.labels?.en?.value,
          description: entity.descriptions?.zh?.value ?? entity.descriptions?.en?.value,
          score: score.score,
          basis: score.basis
        }
      })

      scored.sort((a, b) => b.score - a.score)
      const best = scored[0]
      const confidence = pickConfidence(best.score)
      const entry = {
        qid: best.qid,
        label: best.label,
        description: best.description,
        basis: best.basis,
        confidence,
        checkedAt: new Date().toISOString()
      }
      if (confidence !== 'high') {
        entry.note = '自动匹配置信度不高，进人工复核清单'
        entry.candidates = scored.slice(0, 3).map((row) => ({ qid: row.qid, label: row.label, score: row.score }))
        if (scored.length > 1) entry.qid = null
      }
      external.links[target.id] = entry
      done += 1
      if (done % 10 === 0) console.log(`  已处理 ${done}/${queue.length}`)
    } catch (error) {
      failed += 1
      console.error(`  ${target.id} ${target.name} 失败：${error.message}`)
      if (/fetch failed|EAI_AGAIN|ETIMEDOUT/i.test(error.message)) {
        console.error('网络不通，先停：请开代理（TUN 模式）或换一台能访问 wikidata.org 的机器再跑。')
        break
      }
    }
    await sleep(delay)
  }

  external.generatedAt = new Date().toISOString()
  external.note = '由 scripts/moon-wikidata.mjs link 生成；只改 links，不动 refs'
  writeJson(outFile, external)
  const links = Object.values(external.links)
  const high = links.filter((link) => link?.confidence === 'high').length
  console.log(`完成：处理 ${done} 条，失败 ${failed}；高置信 ${high} / 共 ${links.length}`)
  console.log(`写入 ${path.relative(root, outFile)}`)
}

/** 极简三元组解析：只认 <s> <p> <o> . 一行一条（.nt / .ndjson 的 statement 行） */
function parseTriple(line) {
  const match = line.match(/^<([^>]+)>\s+<([^>]+)>\s+(.+?)\s*\.\s*$/)
  if (!match) return null
  let object = match[3].trim()
  const iri = object.match(/^<([^>]+)>$/)
  if (iri) object = iri[1]
  else if (object.startsWith('"')) {
    object = object.replace(/^"([\s\S]*)"(\^\^.*|@[a-z-]+)?$/i, '$1')
    // 公元前年份某些序列化会多带一个 ^
    if (object.startsWith('^')) object = object.slice(1)
  }
  return { s: match[1], p: match[2], o: object }
}

function openStream(file) {
  const stream = fs.createReadStream(file)
  return file.endsWith('.gz') ? stream.pipe(zlib.createGunzip()) : stream
}

function qidOf(iri) {
  const match = iri?.match(/entity\/(Q\d+)$/)
  return match ? match[1] : null
}

async function runSnapshot() {
  if (opt('selftest')) return selftest()
  const file = opt('file', null)
  if (!file) {
    console.error('用法：snapshot --file <dump.nt|dump.nt.gz|dump.ndjson> 或 snapshot --selftest')
    process.exit(1)
  }
  const dbFile = path.join(cacheDir, 'moon-wikidata.db')
  fs.mkdirSync(cacheDir, { recursive: true })
  const Database = (await import('better-sqlite3')).default
  const db = new Database(dbFile)
  db.exec('DROP TABLE IF EXISTS triple; CREATE TABLE triple (s TEXT, p TEXT, o TEXT);')
  db.exec('CREATE INDEX IF NOT EXISTS idx_triple_s ON triple(s);')
  db.exec('CREATE TABLE IF NOT EXISTS meta (k TEXT PRIMARY KEY, v TEXT);')

  const external = loadExternal()
  const targetQids = Object.values(external.links)
    .map((link) => link?.qid)
    .filter(Boolean)
  if (!targetQids.length) {
    console.error('links 里还没有 QID，先跑 link，再解析快照。')
    process.exit(1)
  }
  const targetIris = new Set(targetQids.map((qid) => `http://www.wikidata.org/entity/${qid}`))

  const insert = db.prepare('INSERT INTO triple (s, p, o) VALUES (?, ?, ?)')
  const batch = db.transaction((rows) => {
    for (const row of rows) insert.run(row.s, row.p, row.o)
  })

  let lines = 0
  let kept = 0
  let buffer = []
  const nodes = new Set()
  const rl = readline.createInterface({ input: openStream(file), crlfDelay: Infinity })
  for await (const line of rl) {
    lines += 1
    const triple = parseTriple(line)
    if (!triple) continue
    const subjectHit = targetIris.has(triple.s) || nodes.has(triple.s)
    if (!subjectHit) continue
    buffer.push(triple)
    kept += 1
    if (/^https?:\/\//.test(triple.o)) nodes.add(triple.o)
    if (buffer.length >= 5000) {
      batch(buffer)
      buffer = []
    }
    if (lines % 2000000 === 0) console.log(`  扫过 ${lines / 1000000}M 行，留存 ${kept}`)
  }
  if (buffer.length) batch(buffer)
  db.prepare('INSERT OR REPLACE INTO meta (k, v) VALUES (?, ?)').run('source', file)
  db.prepare('INSERT OR REPLACE INTO meta (k, v) VALUES (?, ?)').run('scanned', String(lines))
  db.prepare('INSERT OR REPLACE INTO meta (k, v) VALUES (?, ?)').run('kept', String(kept))
  db.close()
  console.log(`快照解析完成：扫 ${lines} 行，留存 ${kept} 条三元组 → ${dbFile}`)
}

function selftest() {
  const sample = [
    '<http://www.wikidata.org/entity/Q4604> <http://www.wikidata.org/prop/direct/P569> "^-0551-01-01T00:00:00Z"^^<http://www.w3.org/2001/XMLSchema#dateTime> .',
    '<http://www.wikidata.org/entity/Q4604> <http://www.wikidata.org/prop/direct/P570> "^-0479-01-01T00:00:00Z"^^<http://www.w3.org/2001/XMLSchema#dateTime> .',
    '<http://www.wikidata.org/entity/Q4604> <http://www.wikidata.org/prop/P569> <http://www.wikidata.org/entity/statement/Q4604-x1> .',
    '<http://www.wikidata.org/entity/statement/Q4604-x1> <http://www.wikidata.org/prop/reference/P854> <https://www.wikidata.org/reference/abc> .',
    '<http://www.wikidata.org/entity/Q999999> <http://www.wikidata.org/prop/direct/P31> <http://www.wikidata.org/entity/Q5> .'
  ]
  let kept = 0
  const nodes = new Set()
  const targets = new Set(['http://www.wikidata.org/entity/Q4604'])
  for (const line of sample) {
    const triple = parseTriple(line)
    if (!triple) continue
    if (targets.has(triple.s) || nodes.has(triple.s)) {
      kept += 1
      if (/^https?:\/\//.test(triple.o)) nodes.add(triple.o)
    }
  }
  console.log(`selftest: 解析 ${sample.length} 行，命中 ${kept} 行（期望 4：Q4604 三行 + 引用节点一行）`)
  if (kept !== 4) process.exit(1)
  const parsed = parseTriple(sample[0])
  console.log('selftest: 首行解析 →', parsed.s.slice(-6), parsed.p.slice(-5), parsed.o)
  if (!parsed.o.startsWith('-0551')) process.exit(1)
  console.log('selftest: OK')
}

async function runRefs() {
  const dbFile = path.join(cacheDir, 'moon-wikidata.db')
  if (!fs.existsSync(dbFile)) {
    console.error('还没有小库，先跑 snapshot。')
    process.exit(1)
  }
  const Database = (await import('better-sqlite3')).default
  const db = new Database(dbFile, { readonly: true })
  const external = loadExternal()

  const statements = db
    .prepare("SELECT s, p, o FROM triple WHERE p LIKE '%/prop/P%' AND s LIKE '%/entity/Q%'")
    .all()
  const refUrls = db
    .prepare("SELECT s, o FROM triple WHERE p LIKE '%/prop/reference/P854' OR p LIKE '%/prop/reference/P248'")
    .all()

  const urlByNode = new Map()
  for (const row of refUrls) {
    if (!urlByNode.has(row.s)) urlByNode.set(row.s, [])
    urlByNode.get(row.s).push(row.o)
  }

  const refsByQid = new Map()
  for (const row of statements) {
    const qid = qidOf(row.s)
    const node = row.o
    const urls = urlByNode.get(node) ?? []
    if (!qid || !urls.length) continue
    if (!refsByQid.has(qid)) refsByQid.set(qid, [])
    for (const url of urls) {
      const property = row.p.split('/prop/')[1]
      refsByQid.get(qid).push({
        kind: 'wikidata',
        title: `Wikidata ${property}`,
        url: url.startsWith('http') ? url : `https://www.wikidata.org/wiki/${qid}`,
        property
      })
    }
  }
  db.close()

  let filled = 0
  for (const [moonId, link] of Object.entries(external.links)) {
    if (!link?.qid) continue
    const refs = refsByQid.get(link.qid)
    if (!refs?.length) continue
    external.refs[moonId] = refs.slice(0, 6)
    filled += 1
  }
  external.generatedAt = new Date().toISOString()
  writeJson(outFile, external)
  console.log(`回填 ${filled} 条引用 → ${path.relative(root, outFile)}`)
}

function runQueries() {
  const people = readJson('people')
  const places = readJson('places')
  const dir = path.join(cacheDir, 'queries')
  fs.mkdirSync(dir, { recursive: true })

  const values = (list) => list.map((name) => `"${name}"@zh`).join(' ')

  const peopleQuery = `# 一次查完 96 人的 QID 与生卒年，结果可直接喂给 link --import
PREFIX rdfs: <http://www.w3.org/2000/01/rdf-schema#>
PREFIX wdt: <http://www.wikidata.org/prop/direct/>
SELECT ?name ?item ?birth ?death WHERE {
  VALUES ?name { ${values(people.map((person) => person.name))} }
  ?item rdfs:label ?name .
  OPTIONAL { ?item wdt:P569 ?birth }
  OPTIONAL { ?item wdt:P570 ?death }
}
`
  const placesQuery = `# 122 个地点：按中文名查 QID 与坐标，回来跟本地的 lat/lng 对比
PREFIX rdfs: <http://www.w3.org/2000/01/rdf-schema#>
PREFIX wdt: <http://www.wikidata.org/prop/direct/>
SELECT ?name ?item ?coord WHERE {
  VALUES ?name { ${values(places.map((place) => place.name))} }
  ?item rdfs:label ?name .
  OPTIONAL { ?item wdt:P625 ?coord }
}
`
  fs.writeFileSync(path.join(dir, 'people.rq'), peopleQuery, 'utf8')
  fs.writeFileSync(path.join(dir, 'places.rq'), placesQuery, 'utf8')
  console.log(`查询写到 ${dir}`)
  console.log('跑法：浏览器打开 https://query.wikidata.org 粘贴执行，导出 CSV/JSON，再 link --import。')
}

const main = async () => {
  if (cmd === 'link') return runLink()
  if (cmd === 'snapshot') return runSnapshot()
  if (cmd === 'refs') return runRefs()
  if (cmd === 'queries') return runQueries()
  console.log('用法：moon-wikidata.mjs link|snapshot|refs|queries [--only=people|places|works] [--import=file] [--file=dump] [--selftest]')
}

main().catch((error) => {
  console.error(error)
  process.exit(1)
})
