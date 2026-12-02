// GrowBuddy TV 本地演示数据服务器。
// 启动：node scripts/tv-demo.mjs       # 只起数据服务 18880
//       npm run demo:tvweb             # 同时起数据服务 + vite dev:tvweb
//
// 浏览器打开 http://localhost:5181/?token=demo#/today|growth|epic|gallery
// 四个页面的数据都来自本脚本，不用打开桌面端。
//
// 也可以让真实电视端壳连：
//   adb shell am start -n com.growbuddy.tv/.MainActivity \
//     --es server http://<电脑IP>:18880 --es token demo

import { createServer } from 'node:http'
import { URL } from 'node:url'

const PORT = Number(process.env.TV_DEMO_PORT ?? 18880)
const TOKEN = process.env.TV_DEMO_TOKEN ?? 'demo'

// ============ 演示数据 ============
const now = new Date()
const dateLabel = `${now.getFullYear()}年${now.getMonth() + 1}月${now.getDate()}日`
const weekdayLabel = ['星期日', '星期一', '星期二', '星期三', '星期四', '星期五', '星期六'][now.getDay()]

const children = [
  { id: 'c1', name: '小满', avatar: '🦊', color: '#F97316', stageLabel: '大班' },
  { id: 'c2', name: '小禾', avatar: '🐰', color: '#20C6A8', stageLabel: '中班' }
]

const heightMetric = {
  id: 'height', label: '身高', unit: 'cm', emoji: '📏',
  points: [
    { date: '2026-05-01', value: 112.0 }, { date: '2026-07-01', value: 114.6 },
    { date: '2026-09-01', value: 116.8 }, { date: '2026-11-01', value: 118.5 }
  ]
}
const weightMetric = {
  id: 'weight', label: '体重', unit: 'kg', emoji: '⚖️',
  points: [
    { date: '2026-05-01', value: 18.9 }, { date: '2026-07-01', value: 19.8 },
    { date: '2026-09-01', value: 20.6 }, { date: '2026-11-01', value: 21.2 }
  ]
}
const visionL = { id: 'vision_left', label: '左眼视力', unit: '度', emoji: '👁️', lowerIsBetter: true, points: [{ date: '2026-10-12', value: 5.0 }] }
const visionR = { id: 'vision_right', label: '右眼视力', unit: '度', emoji: '👀', lowerIsBetter: true, points: [{ date: '2026-10-12', value: 4.9 }] }

const board = {
  now: new Date().toISOString(),
  dateLabel, weekdayLabel,
  totalChildren: children.length,
  timers: [
    { emoji: '📖', title: '亲子阅读', childName: '小满', minutes: 20, endsAtLabel: '20:30', endsAt: new Date(Date.now() + 12 * 60000).toISOString() }
  ],
  family: {
    done: 8, total: 12, percent: 67,
    weekCheckins: 27, todayCheckins: 8, badgesToday: 2,
    longestStreak: 12, longestStreakName: '小满',
    topChildName: '小满', topChildAvatar: '🦊', topChildCount: 18,
    workCount: 48, recordingCount: 6, allDoneChildren: 0,
    trend: [
      { date: '2026-11-26', label: '三', count: 3, isToday: false },
      { date: '2026-11-27', label: '四', count: 4, isToday: false },
      { date: '2026-11-28', label: '五', count: 2, isToday: false },
      { date: '2026-11-29', label: '六', count: 5, isToday: false },
      { date: '2026-11-30', label: '日', count: 3, isToday: false },
      { date: '2026-12-01', label: '一', count: 6, isToday: false },
      { date: '2026-12-02', label: '今', count: 8, isToday: true }
    ]
  },
  highlights: [
    { emoji: '📚', title: '完成「晨读 20 分钟」', detail: '小满 · 打卡成功', timeLabel: '今天 08:20', at: new Date(Date.now() - 20 * 60000).toISOString() },
    { emoji: '🏅', title: '收获「坚持之星」', detail: '小满 · 每一次坚持都算数', timeLabel: '今天 07:55', at: new Date(Date.now() - 45 * 60000).toISOString() },
    { emoji: '🎨', title: '画了一幅《海底世界》', detail: '小禾 · 已有 3 张照片', timeLabel: '今天 07:40', at: new Date(Date.now() - 60 * 60000).toISOString() },
    { emoji: '🌱', title: '第一次自己系鞋带', detail: '小禾 · 成长瞬间', timeLabel: '昨天 19:20', at: new Date(Date.now() - 13 * 60 * 60000).toISOString() }
  ],
  children: [
    {
      ...children[0],
      done: 5, total: 7, percent: Math.round(5 / 7 * 100), streak: 12, weekCount: 18, lastCheckinLabel: '08:20',
      todayCount: 5, firstCheckinLabel: '07:40', badgeTotal: 23, workCount: 31,
      trend: [
        { date: '2026-11-26', label: '三', count: 2, isToday: false },
        { date: '2026-11-27', label: '四', count: 3, isToday: false },
        { date: '2026-11-28', label: '五', count: 1, isToday: false },
        { date: '2026-11-29', label: '六', count: 4, isToday: false },
        { date: '2026-11-30', label: '日', count: 2, isToday: false },
        { date: '2026-12-01', label: '一', count: 5, isToday: false },
        { date: '2026-12-02', label: '今', count: 5, isToday: true }
      ],
      items: [
        { emoji: '📚', name: '晨读 20 分钟', done: true },
        { emoji: '🪥', name: '早晚刷牙', done: true },
        { emoji: '⚽', name: '户外运动', done: true },
        { emoji: '🎹', name: '钢琴练习', done: true },
        { emoji: '🧹', name: '整理书桌', done: true },
        { emoji: '🖌️', name: '画画', done: false },
        { emoji: '🧩', name: '拼图', done: false }
      ],
      awards: [
        { emoji: '🏅', name: '坚持之星' }, { emoji: '🌟', name: '晨读达人' },
        { emoji: '🔥', name: '连续 10 天' }, { emoji: '🎨', name: '小小画家' }, { emoji: '📚', name: '阅读者' }
      ],
      goals: [
        { name: '本月阅读', progress: 14, target: 20, unit: '本' },
        { name: '跳绳挑战', progress: 620, target: 1000, unit: '个' }
      ]
    },
    {
      ...children[1],
      done: 3, total: 5, percent: 60, streak: 4, weekCount: 9, lastCheckinLabel: '09:10',
      todayCount: 3, firstCheckinLabel: '08:05', badgeTotal: 11, workCount: 17,
      trend: [
        { date: '2026-11-26', label: '三', count: 1, isToday: false },
        { date: '2026-11-27', label: '四', count: 1, isToday: false },
        { date: '2026-11-28', label: '五', count: 1, isToday: false },
        { date: '2026-11-29', label: '六', count: 1, isToday: false },
        { date: '2026-11-30', label: '日', count: 1, isToday: false },
        { date: '2026-12-01', label: '一', count: 1, isToday: false },
        { date: '2026-12-02', label: '今', count: 3, isToday: true }
      ],
      items: [
        { emoji: '🪥', name: '早晚刷牙', done: true },
        { emoji: '🎵', name: '儿歌时间', done: true },
        { emoji: '🧸', name: '收拾玩具', done: true },
        { emoji: '🌱', name: '浇花', done: false },
        { emoji: '🖍️', name: '涂色', done: false }
      ],
      awards: [{ emoji: '🌱', name: '小园丁' }],
      goals: [{ name: '自己穿衣', progress: 5, target: 7, unit: '天' }]
    }
  ]
}

function growthPayload(childId) {
  const child = children.find((c) => c.id === childId) ?? children[0]
  return {
    child, children,
    stats: {
      height: { value: 118.5, unit: 'cm', date: '2026-11-01' },
      weight: { value: 21.2, unit: 'kg', date: '2026-11-01' },
      visionLeft: { value: 5.0, unit: '度', date: '2026-10-12' },
      visionRight: { value: 4.9, unit: '度', date: '2026-10-12' },
      badgeCount: 23, workCount: 48, recordingCount: 6, streak: 12
    },
    metrics: [heightMetric, weightMetric, visionL, visionR],
    awards: [
      { id: 'a1', name: '坚持之星', emoji: '🏅', tier: 'gold', level: 3, date: '2026-11-20' },
      { id: 'a2', name: '晨读达人', emoji: '🌟', tier: 'silver', level: 2, date: '2026-11-18' },
      { id: 'a3', name: '连续 10 天', emoji: '🔥', tier: 'rainbow', level: 1, date: '2026-11-10' },
      { id: 'a4', name: '小小画家', emoji: '🎨', tier: 'bronze', level: 1, date: '2026-11-02' },
      { id: 'a5', name: '阅读者', emoji: '📚', tier: 'gold', level: 2, date: '2026-10-28' },
      { id: 'a6', name: '古诗小诗人', emoji: '📜', tier: 'silver', level: 1, date: '2026-10-20' }
    ],
    moments: [
      { id: 'm1', kind: 'first', title: '第一次自己系鞋带', note: '出门前自己蹲下来系好了', date: '2026-11-15', emoji: '👟', images: [] },
      { id: 'm2', kind: 'funny', title: '讲了个冷笑话', note: '全家都笑了', date: '2026-11-12', emoji: '😄', images: [] },
      { id: 'm3', kind: 'growth', title: '身高又长了一点', note: '比上个月高 1.7cm', date: '2026-11-01', emoji: '🌱', images: [] }
    ]
  }
}

function galleryPayload() {
  return {
    children,
    works: [
      { id: 'w1', title: '秋天的树', date: '2026-11-18', shared: true, images: ['https://trae-api-cn.mchost.guru/api/ide/v1/text_to_image?prompt=child+watercolor+painting+of+autumn+tree%2C+colorful%2C+realistic&image_size=landscape_4_3'] },
      { id: 'w2', title: '我的机器人', date: '2026-11-15', shared: true, images: ['https://trae-api-cn.mchost.guru/api/ide/v1/text_to_image?prompt=colorful+block+robot+built+by+child+on+wooden+floor%2C+realistic&image_size=landscape_4_3'] },
      { id: 'w3', title: '全家福', date: '2026-11-10', shared: false, images: ['https://trae-api-cn.mchost.guru/api/ide/v1/text_to_image?prompt=child+crayon+drawing+of+family+of+four%2C+warm+colors&image_size=landscape_4_3'] },
      { id: 'w4', title: '折纸小船', date: '2026-11-08', shared: true, images: ['https://trae-api-cn.mchost.guru/api/ide/v1/text_to_image?prompt=origami+paper+boat+on+table+with+child+hands&image_size=landscape_4_3'] },
      { id: 'w5', title: '诗配画·静夜思', date: '2026-11-05', shared: true, images: ['https://trae-api-cn.mchost.guru/api/ide/v1/text_to_image?prompt=child+ink+painting+of+moonlight+over+bed%2C+chinese+poem&image_size=landscape_4_3'] },
      { id: 'w6', title: '沙滩城堡', date: '2026-10-28', shared: true, images: ['https://trae-api-cn.mchost.guru/api/ide/v1/text_to_image?prompt=sand+castle+on+beach+with+blue+sky%2C+realistic&image_size=landscape_4_3'] }
    ],
    recordings: [
      { id: 'r1', title: '钢琴小星星', date: '2026-11-16', durationSec: 95, video: 'https://www.w3schools.com/html/mov_bbb.mp4', thumb: 'https://trae-api-cn.mchost.guru/api/ide/v1/text_to_image?prompt=child+playing+piano+at+home%2C+warm+light&image_size=landscape_16_9' },
      { id: 'r2', title: '讲古诗《登鹳雀楼》', date: '2026-11-11', durationSec: 62, video: 'https://www.w3schools.com/html/movie.mp4', thumb: 'https://trae-api-cn.mchost.guru/api/ide/v1/text_to_image?prompt=child+reciting+poem+in+living+room%2C+cozy&image_size=landscape_16_9' }
    ]
  }
}

const epic = {
  requirePin: true,
  children,
  items: [
    { recordId: 'e1', childId: 'c1', childName: '小满', stageTitle: '静夜思 · 月下思乡', stageEmoji: '🌙', date: '2026-11-25', requestedAt: new Date().toISOString() },
    { recordId: 'e2', childId: 'c2', childName: '小禾', stageTitle: '咏鹅 · 白鹅戏水', stageEmoji: '🦢', date: '2026-11-25', requestedAt: new Date().toISOString() }
  ]
}

const routes = {
  '/tv-link/ping': { ok: true, ready: true, requirePin: true, serverTime: new Date().toISOString(), demo: true },
  '/tv-link/board': board,
  '/tv-link/growth': growthPayload('c1'),
  '/tv-link/gallery': galleryPayload(),
  '/tv-link/epic/pending': epic
}

// ============ 服务器 ============
const server = createServer((req, res) => {
  const url = new URL(req.url, 'http://localhost')

  const token = url.searchParams.get('token')
  if (token && token !== TOKEN) {
    res.writeHead(403, { 'Content-Type': 'application/json' })
    res.end(JSON.stringify({ error: 'invalid token' }))
    return
  }

  if (url.pathname === '/tv-link/epic/confirm') {
    let body = ''
    req.on('data', (chunk) => { body += chunk })
    req.on('end', () => {
      try {
        const payload = JSON.parse(body || '{}')
        res.writeHead(200, { 'Content-Type': 'application/json' })
        res.end(JSON.stringify({
          ok: true,
          recordId: payload.recordId,
          message: `[演示] 已确认 ${payload.recordId ?? 'demo'}，走电脑端正式逻辑会发勋章`
        }))
      } catch {
        res.writeHead(400, { 'Content-Type': 'application/json' })
        res.end(JSON.stringify({ ok: false, error: 'bad json' }))
      }
    })
    return
  }

  const withChild = (raw) => {
    const childId = url.searchParams.get('childId')
    if (!childId) return raw
    if (url.pathname.endsWith('/growth')) return growthPayload(childId)
    return raw
  }

  if (routes[url.pathname]) {
    res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' })
    res.end(JSON.stringify(withChild(routes[url.pathname])))
    return
  }

  res.writeHead(404, { 'Content-Type': 'application/json' })
  res.end(JSON.stringify({ error: 'not found', hint: 'demo 服务器只实现 /tv-link 路由' }))
})

server.listen(PORT, '127.0.0.1', () => {
  console.log(`🎬 GrowBuddy TV demo data server → http://127.0.0.1:${PORT}`)
  console.log(`  token=demo (或留空)`)
  console.log(`   endpoints: ping / board / growth / gallery / epic/pending / epic/confirm`)
})
