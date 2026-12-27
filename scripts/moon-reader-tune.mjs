#!/usr/bin/env node
/**
 * 《同一轮月亮下》读本儿童化润色。
 *
 * 不改事实、不改人物/谜面/真假/卷末表格的数据口径；只做四件事：
 *  1. 每册开头换成孩子能走进的场景化引言（故事性）；
 *  2. 每张人物卡自动接一张立绘卡（图文并茂）；
 *  3. 章首/小节自动配所在格的封面图；
 *  4. 保留原表、原条目、原读音，拼音由渲染层按词表自动标注。
 *
 * 原始 volumes.json 已备份到 docs/moon-reader-backup/。
 * 运行：node scripts/moon-reader-tune.mjs
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const dataDir = path.join(root, 'src', 'shared', 'moon', 'data')
const volumesPath = path.join(dataDir, 'volumes.json')
const peoplePath = path.join(dataDir, 'people.json')

const volumes = JSON.parse(fs.readFileSync(volumesPath, 'utf8'))
const people = JSON.parse(fs.readFileSync(peoplePath, 'utf8'))

/** 姓名 → 人物记录（读本人物卡按姓名匹配立绘） */
const byName = new Map(people.map((p) => [p.name, p]))

/** 各册两格的格号：卷 i·A / 卷 i·B（中文数字） */
const CN = ['一', '二', '三', '四', '五', '六', '七', '八', '九', '十', '十一', '十二']
function codesOf(bookIndex) {
  const vol = CN[bookIndex]
  return [`卷${vol}·A`, `卷${vol}·B`]
}

/**
 * 每册开头的场景化引言（故事性，60–110 字）。
 * 只写“这一年世界是什么样子”，不剧透人物事迹；配一条暖场说明。
 */
const openings = [
  {
    lead: '两千五百多年前，车轮碾在深深的车辙上，渡口一天要摆几十趟船。那时候没有电视，没有书本，大家都在想一件事：人这一辈子，到底该怎么活？',
    tip: '不用急着猜，先跟着月亮，把这一册的四个人慢慢认识一遍。'
  },
  {
    lead: '这一册回到两千多年前，天下刚打完大仗，到处都在修城墙、量土地、立规矩。一队队士兵从路上走过，城门口贴着新的告示。',
    tip: '我们来看：仗打完了，一个人要怎么把很多人的日子，拧成一套规矩。'
  },
  {
    lead: '那一年，一页纸还很贵，抄一本书要写上几个月。洛阳的作坊里飘着纸浆的味道，太史令的院子里，铜壶的水一滴一滴漏下来。',
    tip: '这一册里的人，都在低头做一件不起眼的小事——可这些小事后来都留下来了。'
  },
  {
    lead: '纸比前一个朝代便宜了，抄书的人多了起来。会稽的园子里，一池水被洗笔洗得发黑；亚历山大城的讲台上，学生为一个数学问题吵到天黑。',
    tip: '这一册讲字怎么写得好看、数怎么算得更准，还有人把自己做过的错事全写下来。'
  },
  {
    lead: '出了长安的西门，路就分成了好几条：一条往西过沙漠，一条往南上船，还有一条是留在屋里的人走的。风里全是沙子，也有人把药方一条条写定。',
    tip: '这一册有四条路、一个声音，每一条路上的人都带着自己的本子。'
  },
  {
    lead: '那时候识字的人还是很少。江南的渡口，船娘能背几十首曲子，却写不出自己的名字；巴格达的集市上，一个远方来的人算账，把十个数字写得飞快。',
    tip: '这一册的人，都在想办法让更多人读得懂、听得懂。'
  },
  {
    lead: '往南的官道上，一辆车走得很慢，行李里只有书和砚；巴黎的学堂里，一个学生用问题难住了老师，老师说：再来。',
    tip: '这一册的人都在琢磨同一件事：我该信什么？我凭什么信？'
  },
  {
    lead: '从草原到海边，驿站一间接一间，跑一趟要换十几匹马。南方的村子里，纺车从早转到晚；向西的商队里，有人边走边记，把见过的城一个个写下来。',
    tip: '这一册的落点不是谁最伟大，而是：东西怎么从一处走到另一处。'
  },
  {
    lead: '海边的船坞日夜开工，最大的一条船有九根桅；欧洲的印刷坊里，油墨混着纸味，一本印出来的书比抄的便宜十倍。',
    tip: '从这一册开始，船、书、地图三样东西一起跑起来，世界第一次被一起看见。'
  },
  {
    lead: '教堂的天顶在重画，脚手架从地面搭到屋顶；天文学家在夜里改星图，把地球挪出了中心；药铺的抽屉从几十个变成上百个。',
    tip: '这一册“争”得最凶：这件事，到底凭什么由你来解释？'
  },
  {
    lead: '历书一年比一年准，钟表开始走进宫廷；剑桥的苹果树下坐着一个人，纸上是密密麻麻的符号；另一个人的纸上也是符号，两人隔着海争论。',
    tip: '这一百年，回答“事情为什么这样”的人换了——从“书上写的”，变成“我算给你看”。'
  },
  {
    lead: '蒸汽把海面缩短了一半，码头上堆着远方来的箱子；铁轨把地图上画不出的小站连了起来；巴黎的画商看不懂一个红头发的人画的星空。',
    tip: '这是最后一册。四个地方的人都在拆一堵看不见的墙——那堵墙叫“本来就该这样”。'
  }
]

/** 找到一张卡片小节在 blocks 里的边界：从 h2 到下一个 h1/h2 */
function sliceCard(blocks, start) {
  let end = blocks.length
  for (let i = start + 1; i < blocks.length; i += 1) {
    if (blocks[i].t === 'h1' || blocks[i].t === 'h2') {
      end = i
      break
    }
  }
  return { start, end }
}

/** 卡片小节里的第一张表（生卒/身份表），第二列是同框人物 */
function peerNames(tableBlock) {
  const row = tableBlock.rows.find((r) => r[0] === '同框')
  if (!row) return []
  return row[1].split(/[、,，]/).map((s) => s.trim()).filter(Boolean)
}

/** 卡片小节标题里的名字线索：h2 是“卡一 · 他在河边站了很久”，名字在正文表/同框里找 */
function cardPerson(blocks, cardStart, used, chapterCode) {
  const { end } = sliceCard(blocks, cardStart)
  const tables = blocks.slice(cardStart, end).filter((b) => b.t === 'table')
  const infoTable = tables[0]
  if (!infoTable) return undefined
  const peers = peerNames(infoTable)
  const blurb = infoTable.rows.find((r) => r[0] === '一句身份')?.[1] ?? ''
  const civ = infoTable.rows.find((r) => r[0] === '文明')?.[1] ?? ''
  const civKey = civ.split(/[· ]/).pop() ?? ''
  const [vol, slot] = chapterCode.replace('卷', '').split('·')
  // 1) 同格四人里还没用过的（本人就在这四人里，同框列是另外三个）；2) blurb 精确；3) 文明相同
  const sameSlot = people.filter((p) => p.volume === vol && p.slot === slot && !used.has(p.id))
  let hit = sameSlot[0]
  if (!hit) hit = people.find((p) => p.blurb === blurb && !used.has(p.id))
  if (!hit) {
    const fromPeers = people.filter((p) => peers.includes(p.name) && !used.has(p.id))
    hit = fromPeers[0]
  }
  if (!hit) hit = people.find((p) => !used.has(p.id) && p.civ.includes(civKey))
  return hit
}

/** 给每册做润色：返回新的 volumes 数组 */
const tuned = volumes.map((volume, bookIndex) => {
  const blocks = volume.blocks.map((b) => ({ ...b }))
  const [codeA, codeB] = codesOf(bookIndex)
  const open = openings[bookIndex]

  // 1) 开头：title 之后，丢弃原有的笼统导读段，插入场景化引言；保留月亮定场 quote
  const out = []
  let passedFirstH1 = false
  for (let i = 0; i < blocks.length; i += 1) {
    const b = blocks[i]
    if (b.t === 'h1') passedFirstH1 = true
    // 第一章之前的 p 都是笼统导读，全部丢弃；quote 定场句保留
    if (!passedFirstH1 && b.t === 'p') continue
    out.push(b)
  }

  // 2) 在第一个 h1 之前插入场景引言 + 提示 quote
  const firstH1 = out.findIndex((b) => b.t === 'h1')
  if (firstH1 >= 0 && open) {
    out.splice(firstH1, 0, { t: 'p', text: open.lead }, { t: 'quote', text: open.tip })
  }

  // 3) 遍历人物卡小节：在 h2 后插入人物立绘卡；章首插入封面
  const final = []
  const used = new Set()
  let chapterCode = codeA
  for (let i = 0; i < out.length; i += 1) {
    const b = out[i]
    if (b.t === 'h1') {
      // 第一章对应 A 格，第二章对应 B 格；其余卷末章不配封面
      const isFirstChapter = /第一章/.test(b.text)
      const isSecondChapter = /第二章/.test(b.text)
      if (isFirstChapter) chapterCode = codeA
      if (isSecondChapter) chapterCode = codeB
      final.push(b)
      if (isFirstChapter || isSecondChapter) {
        final.push({ t: 'img', code: chapterCode, caption: chapterLabel(volume.title) })
      }
      continue
    }
    if (b.t === 'h2' && /^卡[一二三四五六七八]/.test(b.text)) {
      final.push(b)
      const person = cardPerson(out, indexOf(out, b), used, chapterCode)
      if (person) {
        used.add(person.id)
        final.push({ t: 'person', name: person.name })
      }
      continue
    }
    final.push(b)
  }

  return { ...volume, blocks: final }
})

function indexOf(arr, item) {
  return arr.findIndex((x) => x === item)
}

function chapterLabel(title) {
  return title.split('·')[1]?.trim() ?? ''
}

fs.writeFileSync(volumesPath, JSON.stringify(tuned, null, 1) + '\n', 'utf8')

// 自检：块数、人物卡数、封面数
const report = tuned.map((vol, i) => ({
  book: i + 1,
  blocks: vol.blocks.length,
  people: vol.blocks.filter((b) => b.t === 'person').length,
  imgs: vol.blocks.filter((b) => b.t === 'img').length
}))
console.log(JSON.stringify(report, null, 1))
