#!/usr/bin/env node
/**
 * 生成 README 演示素材：驱动真实应用界面逐帧截图，再用内置 ffmpeg 编码为 GIF / MP4。
 *
 * 前置条件：
 *   1. npm run build
 *   2. 在带图形会话的 Windows 桌面执行（Electron 需要可见窗口）
 *
 * 输出：docs/assets/demo/*.{gif,mp4}（16 个经典场景）
 * 另外支持 `--epic`、`--pets`、`--study` 单独采集史诗、养成小屋与作业学习演示；
 * 其中 `--epic --only=epic-hardware-*` 可只重录智能硬件工坊的六段演示。
 */
import { spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import { mkdir, mkdtemp, readFile, readdir, rm, stat, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { _electron } from 'playwright-core'

const ROOT = process.cwd()
const OUT_DIR = join(ROOT, 'docs', 'assets', 'demo')
const FRAME_INTERVAL = 125
const GIF_MAX_BYTES = 3 * 1024 * 1024
const MP4_MAX_BYTES = 2 * 1024 * 1024

const SCENES = [
  'board',
  'checkin',
  'children',
  'timers',
  'goals',
  'ledger',
  'works',
  'epics',
  'python',
  'badges',
  'rewards',
  'assistant',
  'growth',
  'review',
  'parent',
  'recorder'
]

/** 四部史诗各 6 段演示；使用 `npm run demo:epic` 单独生成 */
const EPIC_SCENES = [
  'epic-poetry-open',
  'epic-poetry-assemble',
  'epic-poetry-match',
  'epic-poetry-sort',
  'epic-poetry-find',
  'epic-poetry-sim',
  'epic-star-open',
  'epic-star-solar',
  'epic-star-bigdipper',
  'epic-star-moon',
  'epic-star-saturn',
  'epic-star-detector',
  'epic-python-open',
  'epic-python-print',
  'epic-python-vars',
  'epic-python-branch',
  'epic-python-loop',
  'epic-python-project',
  'epic-hardware-open',
  'epic-hardware-light',
  'epic-hardware-nohardware',
  'epic-hardware-ai',
  'epic-hardware-oshw',
  'epic-hardware-fusion'
]

/** 养成小屋 5 段演示；使用 `npm run demo:pets` 单独生成 */
const PETS_SCENES = [
  'pets-adopt',
  'pets-levelup',
  'pets-care',
  'pets-showcase',
  'pets-diary'
]

/** 作业与学习 5 段演示；使用 `npm run demo:study` 单独生成 */
const STUDY_SCENES = [
  'study-homework',
  'study-complete',
  'study-review',
  'study-score',
  'study-stats'
]

function resolveFfmpeg() {
  const bundled = join(ROOT, 'resources', 'ffmpeg', 'ffmpeg.exe')
  return existsSync(bundled) ? bundled : 'ffmpeg'
}

const FFMPEG = resolveFfmpeg()

function runFfmpeg(args) {
  return new Promise((resolvePromise, reject) => {
    const child = spawn(FFMPEG, args, { windowsHide: true })
    let stderr = ''
    child.stderr.on('data', (chunk) => {
      stderr += chunk.toString()
      if (stderr.length > 8000) stderr = stderr.slice(-8000)
    })
    child.on('error', (error) => {
      reject(new Error(`无法执行 ffmpeg：${error.message}\n请先运行 npm run fetch:ffmpeg`))
    })
    child.on('close', (code) => {
      if (code === 0) resolvePromise()
      else reject(new Error(`ffmpeg 退出码 ${code}\n${stderr}`))
    })
  })
}

async function frameCount(dir) {
  const files = await readdir(dir)
  return files.filter((name) => /^frame_\d{5}\.jpg$/.test(name)).length
}

/** 编码一组 PNG 帧为 MP4 与 GIF；按真实采集时长换算帧率，超限时降低宽度重试 */
async function encodeScene(framesDir, baseName, durationSec) {
  const count = await frameCount(framesDir)
  if (count < 4) throw new Error(`${baseName} 采集帧数过少（${count}），请确认窗口可见且应用已启动`)
  const fps = Math.min(8, Math.max(1, Math.round((count / durationSec) * 10) / 10))
  const input = join(framesDir, 'frame_%05d.jpg')
  const mp4 = join(OUT_DIR, `${baseName}.mp4`)
  const gif = join(OUT_DIR, `${baseName}.gif`)

  const encode = async (width) => {
    await runFfmpeg([
      '-y',
      '-framerate',
      String(fps),
      '-i',
      input,
      '-vf',
      `scale=${width}:-2:flags=lanczos`,
      '-r',
      String(fps),
      '-c:v',
      'libx264',
      '-preset',
      'veryfast',
      '-crf',
      '24',
      '-pix_fmt',
      'yuv420p',
      '-movflags',
      '+faststart',
      '-an',
      mp4
    ])
    await runFfmpeg([
      '-y',
      '-framerate',
      String(fps),
      '-i',
      input,
      '-vf',
      `scale=${width}:-2:flags=lanczos,split[a][b];[a]palettegen=max_colors=192[p];[b][p]paletteuse`,
      '-loop',
      '0',
      gif
    ])
  }

  await encode(780)
  let gifSize = (await stat(gif)).size
  let mp4Size = (await stat(mp4)).size
  if (gifSize > GIF_MAX_BYTES || mp4Size > MP4_MAX_BYTES) {
    await encode(620)
    gifSize = (await stat(gif)).size
    mp4Size = (await stat(mp4)).size
  }
  return { count, fps, gifSize, mp4Size }
}

/** 每隔 125ms 截一帧；截图未完成时跳过该 tick，避免堆积 */
function startCapture(page, dir) {
  let index = 0
  let stopped = false
  let inflight = null
  const startedAt = Date.now()
  const timer = setInterval(() => {
    if (stopped || inflight) return
    const file = join(dir, `frame_${String(++index).padStart(5, '0')}.jpg`)
    inflight = page
      .screenshot({ path: file, type: 'jpeg', quality: 82 })
      .catch(() => undefined)
      .finally(() => {
        inflight = null
      })
  }, FRAME_INTERVAL)

  return {
    async stop() {
      stopped = true
      clearInterval(timer)
      if (inflight) await inflight
      return (Date.now() - startedAt) / 1000
    }
  }
}

async function waitForHome(page) {
  const task = page.locator('.task-card').first()
  const deadline = Date.now() + 30_000
  while (Date.now() < deadline) {
    if (await task.isVisible().catch(() => false)) return
    await page.waitForTimeout(200)
  }
  throw new Error('等待首页超时：未出现任务卡。请确认 npm run build 已执行，且演示数据已写入。')
}

async function dismissCelebration(page) {
  const overlay = page.locator('.celebration')
  if ((await overlay.count()) === 0) return
  await overlay.click({ force: true }).catch(() => undefined)
  await overlay.waitFor({ state: 'detached', timeout: 5000 }).catch(() => undefined)
}

async function clickTab(page, key) {
  await page.getByTestId(`tab-${key}`).click()
  await page.waitForTimeout(600)
}

async function exitBoard(page) {
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const button = page.locator('.board-exit')
    await button.waitFor({ state: 'visible', timeout: 5000 }).catch(() => undefined)
    const box = await button.boundingBox()
    if (!box) {
      await page.waitForTimeout(600)
      continue
    }
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
    await page.mouse.down()
    await page.waitForTimeout(3200)
    await page.mouse.up()
    const exited = await page
      .locator('.board')
      .waitFor({ state: 'detached', timeout: 6000 })
      .then(() => true)
      .catch(() => false)
    if (exited) return true
  }
  return false
}

async function dragBox(page, box, targetX, targetY) {
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  await page.mouse.down()
  await page.mouse.move(targetX, targetY, { steps: 14 })
  await page.waitForTimeout(120)
  await page.mouse.up()
  await page.waitForTimeout(450)
}

/** 拖拽不可靠时，直接通过 React fiber 找到 Blockly workspace，拼出标准答案 */
async function injectBlocklyPrint(page, text) {
  return page.evaluate((value) => {
    const host = document.querySelector('[data-testid="code-workspace"]')
    if (!host) return false
    const key = Object.keys(host).find(
      (name) => name.startsWith('__reactFiber$') || name.startsWith('__reactInternalInstance$')
    )
    if (!key) return false
    let fiber = host[key]
    let workspace = null
    for (let depth = 0; fiber && depth < 80 && !workspace; depth += 1) {
      let hook = fiber.memoizedState
      let index = 0
      while (hook && index < 80) {
        const state = hook.memoizedState
        if (
          state &&
          typeof state === 'object' &&
          state.current &&
          typeof state.current.newBlock === 'function' &&
          typeof state.current.getAllBlocks === 'function'
        ) {
          workspace = state.current
          break
        }
        hook = hook.next
        index += 1
      }
      fiber = fiber.return
    }
    if (!workspace) return false
    workspace.clear()
    const print = workspace.newBlock('text_print')
    print.initSvg()
    print.render()
    print.moveBy(70, 70)
    const textBlock = workspace.newBlock('text')
    textBlock.initSvg()
    textBlock.render()
    textBlock.setFieldValue(value, 'TEXT')
    textBlock.moveBy(70, 130)
    textBlock.render()
    print.getInput('TEXT').connection.connect(textBlock.outputConnection)
    return true
  }, text)
}

const ART_FILTER = [
  'drawbox=x=0:y=0:w=960:h=300:color=0x8FD3FF:t=fill',
  'drawbox=x=0:y=300:w=960:h=340:color=0xBDEBD3:t=fill',
  'drawbox=x=110:y=90:w=150:h=150:color=0xFFD166:t=fill',
  'drawbox=x=620:y=330:w=250:h=210:color=0xFFFFFF:t=fill',
  'drawbox=x=660:y=370:w=170:h=130:color=0xFFB4A2:t=fill',
  'drawbox=x=300:y=360:w=210:h=280:color=0xFFE3B0:t=fill',
  'drawbox=x=300:y=300:w=210:h=70:color=0xFF8B73:t=fill',
  'drawbox=x=350:y=430:w=110:h=110:color=0x9AD5FF:t=fill',
  'drawbox=x=120:y=470:w=120:h=170:color=0x9BE3C8:t=fill',
  'drawbox=x=760:y=120:w=120:h=120:color=0xFFC2D1:t=fill'
].join(',')

/** 生成一张“儿童抽象画”作为作品配图，并基于它生成一段短视频与封面 */
async function prepareArtworkAssets(userDataDir) {
  const works = join(userDataDir, 'works')
  await mkdir(works, { recursive: true })
  const artPng = join(works, 'demo-art.png')
  await runFfmpeg([
    '-y',
    '-f',
    'lavfi',
    '-i',
    'color=c=0xFFF8ED:s=960x640',
    '-vf',
    ART_FILTER,
    '-frames:v',
    '1',
    artPng
  ])

  const recordings = join(userDataDir, 'recordings')
  await mkdir(recordings, { recursive: true })
  const mp4 = join(recordings, 'demo.mp4')
  const cover = join(recordings, 'demo.jpg')
  await runFfmpeg([
    '-y',
    '-loop',
    '1',
    '-i',
    artPng,
    '-t',
    '6',
    '-r',
    '8',
    '-vf',
    'scale=1280:854:force_original_aspect_ratio=decrease,pad=1280:854:(ow-iw)/2:(oh-ih)/2:color=0xFFF8ED,format=yuv420p',
    '-c:v',
    'libx264',
    '-preset',
    'veryfast',
    '-crf',
    '26',
    '-movflags',
    '+faststart',
    '-an',
    mp4
  ])
  await runFfmpeg(['-y', '-i', artPng, '-vf', 'scale=480:-1', '-q:v', '3', cover])
  return {
    artPng,
    artSize: (await stat(artPng)).size,
    mp4,
    cover,
    size: (await stat(mp4)).size
  }
}

function pad(value) {
  return String(value).padStart(2, '0')
}

function todayKey() {
  const now = new Date()
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`
}

async function buildSeedData(recordingSize, artSize) {
  const fixture = JSON.parse(await readFile(join(ROOT, 'e2e', 'fixtures', 'app-data.json'), 'utf8'))
  const today = todayKey()
  const now = new Date().toISOString()
  const yesterdayDate = new Date(Date.now() - 86_400_000)
  const yesterday = `${yesterdayDate.getFullYear()}-${pad(yesterdayDate.getMonth() + 1)}-${pad(yesterdayDate.getDate())}`
  fixture.children.push({
    id: 'c2',
    name: '小月',
    avatar: '🐰',
    color: 'sky',
    createdAt: '2026-01-01T00:00:00.000Z',
    stage: 'primary-low'
  })
  fixture.checkins.push({
    id: 'k_demo_c2',
    childId: 'c2',
    activityId: 'act_read',
    date: today,
    at: now,
    by: 'child',
    note: '自己读完一本绘本',
    images: [],
    shared: false
  })
  // 旧版样例缺少投屏字段；补上并开启成长看板，便于录制第一个场景
  fixture.settings = {
    ...fixture.settings,
    tvCast: {
      enabled: false,
      rendererId: '',
      rendererName: '',
      rendererControlUrl: '',
      refreshSeconds: 30
    },
    display: {
      ...fixture.settings.display,
      enabled: true,
      weekdayStart: '00:00',
      exitHoldSeconds: 2
    }
  }
  fixture.recordings = [
    {
      id: 'demo_recording_1',
      childId: 'c1',
      kind: 'work',
      activityId: 'act_draw',
      title: '画画 · 制作过程',
      path: 'demo.mp4',
      thumb: 'demo.jpg',
      durationSec: 6,
      size: recordingSize,
      mime: 'video/mp4',
      date: today,
      at: now,
      by: 'child',
      shared: false
    }
  ]
  // 带图作品 + AI 点评，用于「作品 AI 点评」场景
  fixture.checkins.push({
    id: 'k_demo_review',
    childId: 'c1',
    activityId: 'act_draw',
    date: yesterday,
    at: new Date(Date.now() - 86_400_000).toISOString(),
    by: 'child',
    note: '我画了一座彩虹房子',
    images: [{ path: 'demo-art.png', width: 960, height: 640, size: artSize, mime: 'image/png' }],
    shared: true
  })
  fixture.insights = [
    {
      id: 'ins_demo_summary',
      childId: 'c1',
      kind: 'habitSummary',
      audience: 'parent',
      title: '本周成长总结',
      content: '本周完成 12 次打卡，阅读和运动最稳定；画画作品开始出现完整的场景。',
      date: today,
      at: now,
      read: false,
      dismissed: false,
      model: '演示模型'
    },
    {
      id: 'ins_demo_review',
      childId: 'c1',
      kind: 'workReview',
      audience: 'parent',
      title: '作品点评：画画',
      content: '色彩大胆\n房子结构完整\n试试给草地加深浅层次\n下次可以画上家人',
      data: {
        score: 5,
        highlights: ['色彩大胆', '房子结构完整'],
        suggestions: ['试试给草地加深浅层次', '下次可以画上家人'],
        encouragement: '你的彩虹房子让全家都想去住！'
      },
      refId: 'k_demo_review',
      date: today,
      at: now,
      read: false,
      dismissed: false,
      model: '演示模型'
    }
  ]
  fixture.memories = [
    {
      id: 'mem_demo_1',
      childId: 'c1',
      kind: 'interest',
      content: '喜欢画彩虹和房子，最近迷上编程积木。',
      tags: ['画画', '编程'],
      confidence: 0.9,
      source: 'manual',
      evidence: ['11月20日 画画作品'],
      pinned: true,
      status: 'active',
      createdAt: now,
      updatedAt: now
    },
    {
      id: 'mem_demo_2',
      childId: 'c1',
      kind: 'habit',
      content: '每天睡前都想读一本绘本。',
      tags: ['阅读'],
      confidence: 0.85,
      source: 'manual',
      evidence: ['本周阅读打卡 5 次'],
      pinned: false,
      status: 'active',
      createdAt: now,
      updatedAt: now
    }
  ]
  fixture.settings.assistant = {
    ...(fixture.settings.assistant ?? {}),
    enabled: true,
    digestTime: '23:59',
    weeklyDigestDay: 0,
    lastDigestDate: today,
    lastWeeklyDigest: today,
    chatMessages: [],
    reminders: [
      {
        id: 'rem_demo_1',
        title: '睡前阅读提醒',
        emoji: '📚',
        childId: 'c1',
        times: ['19:30'],
        weekdays: null,
        channel: 'system',
        enabled: true,
        createdAt: now
      },
      {
        id: 'rem_demo_2',
        title: '整理书包',
        emoji: '🎒',
        childId: 'c1',
        times: ['20:30'],
        weekdays: [1, 2, 3, 4, 5],
        channel: 'both',
        enabled: true,
        createdAt: now
      }
    ]
  }
  // 演示对话页：仅开启 AI 状态展示入口，不配置真实厂商，避免采集时发起网络请求
  fixture.settings.ai = {
    ...(fixture.settings.ai ?? {}),
    enabled: true,
    activeProviderId: 'demo-provider',
    model: 'demo-model',
    visionModel: 'demo-vision',
    temperature: 0.4,
    maxTokens: 1200
  }
  // 成长档案演示数据：身体数据与成长瞬间
  fixture.growthMeasurements = [
    { daysAgo: 180, metricId: 'height', value: 128 },
    { daysAgo: 90, metricId: 'height', value: 131 },
    { daysAgo: 7, metricId: 'height', value: 133 },
    { daysAgo: 180, metricId: 'weight', value: 26 },
    { daysAgo: 7, metricId: 'weight', value: 28 }
  ].map((item) => {
    const date = `${new Date(Date.now() - item.daysAgo * 86_400_000).getFullYear()}-${pad(
      new Date(Date.now() - item.daysAgo * 86_400_000).getMonth() + 1
    )}-${pad(new Date(Date.now() - item.daysAgo * 86_400_000).getDate())}`
    return {
      id: `grow_demo_${item.metricId}_${item.daysAgo}`,
      childId: 'c1',
      metricId: item.metricId,
      value: item.value,
      date,
      at: new Date(`${date}T09:00:00`).toISOString(),
      by: 'parent'
    }
  })
  fixture.growthMoments = [
    { daysAgo: 12, kind: 'first', title: '第一次自己系鞋带', note: '出门前自己蹲下来系好啦', emoji: '👟' },
    { daysAgo: 20, kind: 'award', title: '阅读之星', note: '学校 · 阅读之星', emoji: '🏆' },
    {
      daysAgo: 40,
      kind: 'essay',
      title: '优秀作文：我的彩虹房子',
      note: '语文老师评语：想象丰富，句子有画面感',
      content: '我有一座彩虹房子，屋顶是红色的，窗户是蓝色的。每天放学，我都想快一点回家。',
      emoji: '✍️'
    },
    { daysAgo: 5, kind: 'quote', title: '云朵是天空的棉花糖', note: '睡前看着窗外说的', emoji: '💬' }
  ].map((item, index) => {
    const date = `${new Date(Date.now() - item.daysAgo * 86_400_000).getFullYear()}-${pad(
      new Date(Date.now() - item.daysAgo * 86_400_000).getMonth() + 1
    )}-${pad(new Date(Date.now() - item.daysAgo * 86_400_000).getDate())}`
    return {
      id: `grow_demo_moment_${index}`,
      childId: 'c1',
      kind: item.kind,
      title: item.title,
      note: item.note,
      ...(item.content ? { content: item.content } : {}),
      date,
      at: new Date(`${date}T20:00:00`).toISOString(),
      by: 'parent',
      emoji: item.emoji
    }
  })
  return fixture
}

function dateKey(offsetDays) {
  const date = new Date(Date.now() + offsetDays * 86_400_000)
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

/**
 * 作业与学习演示种子：一年级段的作业、成绩与知识点卡片，
 * 已内置一份 AI 点评与一份 AI 解读，采集时只查看不发起模型请求。
 */
function buildStudySeedData(base) {
  const today = todayKey()
  const now = new Date().toISOString()
  const at = (offsetDays, hour = 18) =>
    new Date(`${dateKey(offsetDays)}T${String(hour).padStart(2, '0')}:20:00`).toISOString()
  const stamp = (offsetDays, hour = 18) => ({
    at: at(offsetDays, hour),
    createdAt: at(offsetDays, hour),
    updatedAt: at(offsetDays, hour)
  })

  const child = base.children.find((item) => item.id === 'c1')
  if (child) {
    child.grade = 5
    child.stage = 'upper'
    child.birthday = '2015-04-12'
  }

  base.activities.push({
    id: 'act_homework',
    name: '写作业',
    emoji: '✍️',
    category: 'habit',
    type: 'behavior',
    weeklyGoal: 5
  })

  base.studyHomework = [
    {
      id: 'hw_demo_chinese',
      childId: 'c1',
      stage: 'upper',
      subject: '语文',
      title: '抄写第三单元生字',
      content: '每个生字写三遍，注意笔顺和田字格的位置。',
      date: today,
      dueDate: today,
      status: 'assigned',
      knowledgePoints: ['生字书写'],
      by: 'child',
      ...stamp(0, 17)
    },
    {
      id: 'hw_demo_math_done',
      childId: 'c1',
      stage: 'upper',
      subject: '数学',
      title: '口算练习第 12 页',
      content: '20 道两位数加减法，做完自己检查一遍。',
      date: dateKey(-1),
      dueDate: dateKey(-1),
      status: 'done',
      completedNote: '口算全对，最后一题检查了两遍。',
      completedAt: at(-1, 18),
      knowledgePoints: ['两位数进位加法', '退位减法'],
      by: 'child',
      ...stamp(-1, 16)
    },
    {
      id: 'hw_demo_english',
      childId: 'c1',
      stage: 'upper',
      subject: '英语',
      title: 'Unit 3 单词默写',
      content: '默写本单元 12 个单词，注意大小写。',
      date: dateKey(-3),
      status: 'reviewed',
      completedNote: '单词都会读，默写时把 apple 写成了 aple。',
      completedAt: at(-3, 19),
      teacherNote: '书写工整，个别单词拼写要再注意。',
      teacherGrade: 'good',
      knowledgePoints: ['单词拼写', '字母大小写'],
      by: 'child',
      ...stamp(-3, 16)
    },
    {
      id: 'hw_demo_science',
      childId: 'c1',
      stage: 'upper',
      subject: '科学',
      title: '观察绿豆发芽并记录',
      content: '每天量一次芽的长度，记录在观察表上。',
      date: dateKey(-2),
      dueDate: dateKey(1),
      status: 'assigned',
      knowledgePoints: ['观察记录'],
      by: 'child',
      ...stamp(-2, 17)
    }
  ]

  base.studyScores = [
    {
      id: 'score_demo_math_unit3',
      childId: 'c1',
      stage: 'upper',
      subject: '数学',
      examName: '第三单元测验',
      date: dateKey(-9),
      score: 96,
      fullScore: 100,
      rank: 3,
      classSize: 42,
      knowledgePoints: ['两位数乘法', '进位加法'],
      note: '计算题全对，应用题少写单位。',
      by: 'parent',
      ...stamp(-9, 20)
    },
    {
      id: 'score_demo_chinese_mid',
      childId: 'c1',
      stage: 'upper',
      subject: '语文',
      examName: '期中测验',
      date: dateKey(-16),
      score: 88,
      fullScore: 100,
      rank: 8,
      classSize: 42,
      knowledgePoints: ['阅读理解', '古诗默写'],
      note: '作文扣分在结构上。',
      by: 'parent',
      ...stamp(-16, 20)
    },
    {
      id: 'score_demo_english_unit2',
      childId: 'c1',
      stage: 'upper',
      subject: '英语',
      examName: 'Unit 2 单元测验',
      date: dateKey(-5),
      score: 92,
      fullScore: 100,
      rank: 2,
      classSize: 42,
      knowledgePoints: ['单词拼写'],
      by: 'parent',
      ...stamp(-5, 20)
    }
  ]

  const card = (id, subject, name, stability, dueOffset, reps) => ({
    id,
    childId: 'c1',
    subject,
    name,
    due: new Date(`${dateKey(dueOffset)}T07:00:00`).toISOString(),
    stability,
    difficulty: 5,
    elapsedDays: 2,
    scheduledDays: 3,
    reps,
    lapses: 0,
    state: 2,
    lastReview: at(-2, 20),
    createdAt: at(-12, 20),
    updatedAt: at(-2, 20)
  })

  base.studyKnowledge = [
    card('kn_demo_math_carry', '数学', '两位数进位加法', 21, 0, 4),
    card('kn_demo_math_multi', '数学', '两位数乘法', 15, 3, 3),
    card('kn_demo_math_borrow', '数学', '退位减法', 9, 0, 1),
    card('kn_demo_chinese_poem', '语文', '古诗背诵', 12, 0, 2),
    card('kn_demo_english_spell', '英语', '单词拼写', 18, 3, 3),
    card('kn_demo_english_case', '英语', '字母大小写', 5, -1, 1)
  ]

  base.insights.push(
    {
      id: 'ins_demo_study_review_math',
      childId: 'c1',
      kind: 'studyReview',
      audience: 'parent',
      title: '作业点评：口算练习第 12 页',
      content:
        '口算速度明显变快\n最后一题主动检查了两遍\n竖式进位时偶尔漏加 1\n做完挑三道进位题再核对一遍',
      data: {
        score: 4,
        strengths: ['口算速度明显变快', '最后一题主动检查了两遍'],
        mistakes: ['竖式进位时偶尔漏加 1'],
        tips: ['做完挑三道进位题再核对一遍'],
        encouragement: '口算越来越稳，继续保持！',
        knowledgePoints: [
          { name: '两位数进位加法', mastery: 'strong' },
          { name: '退位减法', mastery: 'weak' }
        ]
      },
      refId: 'hw_demo_math_done',
      date: today,
      at: now,
      read: true,
      dismissed: false,
      model: '演示模型'
    },
    {
      id: 'ins_demo_study_brief_chinese',
      childId: 'c1',
      kind: 'studyBrief',
      audience: 'parent',
      title: '作业解读：抄写第三单元生字',
      content: '按笔顺抄写，注意田字格的位置和字的重心。',
      data: {
        summary: '抄写第三单元生字，重点是笔顺和每个字在田字格里的大小、位置。',
        difficulty: 'easy',
        focus: ['生字笔顺', '田字格位置'],
        tips: ['先看清笔顺再下笔', '写完挑两个字和课本比一比'],
        encouragement: '慢慢写，字会越来越工整。'
      },
      refId: 'hw_demo_chinese',
      date: today,
      at: now,
      read: true,
      dismissed: false,
      model: '演示模型'
    },
    {
      id: 'ins_demo_study_review_english',
      childId: 'c1',
      kind: 'studyReview',
      audience: 'parent',
      title: '作业点评：Unit 3 单词默写',
      content: '大部分单词拼写正确\n书写工整\napple 漏写了一个 p\n默写后把易错单词再抄两遍',
      data: {
        score: 5,
        strengths: ['大部分单词拼写正确', '书写工整'],
        mistakes: ['apple 漏写了一个 p'],
        tips: ['默写后把易错单词再抄两遍'],
        encouragement: '单词记得很牢，继续保持！',
        knowledgePoints: [
          { name: '单词拼写', mastery: 'strong' },
          { name: '字母大小写', mastery: 'weak' }
        ]
      },
      refId: 'hw_demo_english',
      date: today,
      at: now,
      read: true,
      dismissed: false,
      model: '演示模型'
    }
  )

  // 演示只查看已存点评与解读，关闭 AI 以免采集时发起真实模型请求
  base.settings.ai = { ...(base.settings.ai ?? {}), enabled: false }
  base.settings.display = { ...(base.settings.display ?? {}), enabled: false }
  return base
}

/**
 * 养成小屋演示种子：结球期卷心菜、成熟小麦，以及一只差 1 点经验进入青年期的小猫。
 * 勋章使用独立的大额演示调整，避免旧夹具奖励被运行时规则重算后余额不足。
 */
function buildPetsSeedData(base) {
  const today = todayKey()
  const now = new Date().toISOString()
  base.schemaVersion = 29
  base.checkins = (base.checkins ?? []).filter(
    (checkin) => !(checkin.childId === 'c1' && checkin.date === today)
  )

  const companion = (id, speciesId, name, cost) => ({
    id,
    childId: 'c1',
    reward: `领养${name}`,
    cost,
    date: today,
    at: now,
    type: 'companion',
    speciesId,
    used: true,
    usedAt: now
  })
  base.redemptions = [
    ...base.redemptions,
    companion('redeem_demo_cabbage', 'cabbage', '卷心菜', 3),
    companion('redeem_demo_wheat', 'wheat', '小麦', 3),
    companion('redeem_demo_cat', 'cat', '小猫', 5)
  ]
  base.medalAdjustments = [
    ...base.medalAdjustments,
    {
      id: 'ma_demo_pets',
      childId: 'c1',
      amount: 100,
      reason: '养成演示勋章储备',
      at: now,
      by: 'parent'
    }
  ]
  // 预置今天的「阅读达人」，避免打卡时弹出新勋章盖住养成物升级提示
  base.awards = [
    ...base.awards,
    {
      id: 'w_demo_pets_today',
      childId: 'c1',
      ruleId: 'rule_read',
      date: today,
      at: now,
      level: 1,
      medals: 0
    }
  ]
  base.pets = [
    {
      id: 'pet_demo_cabbage',
      childId: 'c1',
      speciesId: 'cabbage',
      name: '小卷',
      stageIndex: 2,
      exp: 130,
      mood: 72,
      lastCareDate: today,
      careToday: 0,
      createdAt: now,
      redemptionId: 'redeem_demo_cabbage',
      celebratedStage: 2
    },
    {
      id: 'pet_demo_wheat',
      childId: 'c1',
      speciesId: 'wheat',
      name: '麦穗',
      stageIndex: 3,
      exp: 260,
      mood: 88,
      lastCareDate: today,
      careToday: 2,
      createdAt: now,
      redemptionId: 'redeem_demo_wheat',
      celebratedStage: 3
    },
    {
      id: 'pet_demo_cat',
      childId: 'c1',
      speciesId: 'cat',
      name: '黑豆',
      // 宠物阈值 [0,45,130,...]：129 经验时仍是少年，一次打卡 +1 后进入青年期。
      stageIndex: 1,
      exp: 129,
      mood: 65,
      lastCareDate: today,
      careToday: 0,
      createdAt: now,
      redemptionId: 'redeem_demo_cat',
      celebratedStage: 1
    }
  ]
  base.petDex = [
    { childId: 'c1', speciesId: 'cabbage', maxStage: 2 },
    { childId: 'c1', speciesId: 'wheat', maxStage: 3 },
    { childId: 'c1', speciesId: 'cat', maxStage: 1 }
  ]
  base.petMemories = [
    {
      id: 'memory_demo_cat_stage1',
      childId: 'c1',
      petId: 'pet_demo_cat',
      speciesId: 'cat',
      type: 'evolve',
      at: now,
      title: '黑豆 · 少年',
      text: '黑豆慢慢长大，开始对窗外的世界更好奇了。',
      stageIndex: 1,
      source: 'system'
    }
  ]
  // 打卡前没有新增打卡里程，避免领养/照料场景被明信片提示打断。
  base.petAdventures = [
    {
      childId: 'c1',
      settledDate: today,
      settledCheckins: 0,
      progress: 0,
      totalPostcards: 0,
      updatedAt: now
    }
  ]
  // 直接进入孩子端首页，不放大屏轮播
  base.settings = { ...base.settings, display: { ...base.settings.display, enabled: false } }
  base.activeChildId = 'c1'
  return base
}

/** 从内容包源码中按顺序读取关卡 id / 标题 / emoji，避免脚本里再维护一份关卡表 */
async function readPackStages(file, prefix) {
  const text = await readFile(join(ROOT, file), 'utf8')
  const stages = []
  const pattern =
    /id: '([^']+)',\n\s*chapterId: '([^']+)',\n\s*title: '([^']+)',\n\s*emoji: '([^']+)'/g
  let match
  while ((match = pattern.exec(text))) {
    if (match[1].startsWith(prefix)) {
      stages.push({ id: match[1], title: match[3], emoji: match[4] })
    }
  }
  return stages
}

/** 读取内容包中的称号 id 列表 */
async function readTitleIds(file, prefix) {
  const text = await readFile(join(ROOT, file), 'utf8')
  return [...text.matchAll(new RegExp(`id: '(${prefix}_title_\\d+)'`, 'g'))].map((item) => item[1])
}

/** 读取星图收集册 id 列表 */
async function readStarCollectibles() {
  const text = await readFile(join(ROOT, 'src/renderer/src/lib/epics/packs/star.ts'), 'utf8')
  const block = text.match(/collectibles: \[([\s\S]*?)\n  \],/)
  if (!block) return []
  return [...block[1].matchAll(/id: '([^']+)'/g)].map((item) => item[1])
}

/** 演示数据：三部史诗全部通关，方便直接打开任意经典关卡 */
async function buildEpicSeedData(base) {
  const now = new Date().toISOString()
  const date = todayKey()
  const packs = [
    {
      epicId: 'poetry',
      band: 'upper',
      file: 'src/renderer/src/lib/epics/packs/poetry.ts',
      prefix: 'poem',
      titlePrefix: 'poem'
    },
    {
      epicId: 'star',
      band: 'upper',
      file: 'src/renderer/src/lib/epics/packs/star.ts',
      prefix: 'star_',
      titlePrefix: 'star'
    },
    {
      epicId: 'python',
      band: 'upper',
      file: 'src/renderer/src/lib/epics/packs/python.ts',
      prefix: 'py_',
      titlePrefix: 'py'
    }
  ]
  const enrollments = []
  const records = []
  for (const pack of packs) {
    const stages = await readPackStages(pack.file, pack.prefix)
    if (stages.length === 0) throw new Error(`未读取到 ${pack.epicId} 的关卡`)
    const titles = await readTitleIds(pack.file, pack.titlePrefix)
    const collectibles =
      pack.epicId === 'star' ? await readStarCollectibles() : []
    enrollments.push({
      id: `epic-demo-${pack.epicId}`,
      childId: 'c1',
      epicId: pack.epicId,
      stageBand: pack.band,
      startedAt: now,
      completedAt: now,
      titles,
      collectibles
    })
    for (const stage of stages) {
      records.push({
        id: `epicrec-demo-${stage.id}`,
        childId: 'c1',
        epicId: pack.epicId,
        stageId: stage.id,
        stageTitle: stage.title,
        stageEmoji: stage.emoji,
        date,
        at: now,
        by: 'child',
        play: { template: 'story', attempts: 1, durationMs: 1000, stats: {} }
      })
    }
  }
  return { ...base, epicEnrollments: enrollments, epicStageRecords: records }
}

/** 从硬件内容包的八个分册读取关卡 id / 标题 / emoji（源码为单行 seed 结构） */
async function readHardwareStages() {
  const files = ['light', 'sense', 'talk', 'net', 'ai', 'make', 'optional', 'oshw']
  const stages = []
  for (const file of files) {
    const text = await readFile(
      join(ROOT, `src/renderer/src/lib/epics/packs/hardware/${file}.ts`),
      'utf8'
    )
    const pattern =
      /id: '(hw_[^']+)',\s*chapterId: '[^']+',\s*title: '([^']+)',\s*emoji: '([^']+)'/g
    for (const match of text.matchAll(pattern)) {
      stages.push({ id: match[1], title: match[2], emoji: match[3] })
    }
  }
  return stages
}

/** 读取硬件史诗称号 id */
async function readHardwareTitleIds() {
  const text = await readFile(
    join(ROOT, 'src/renderer/src/lib/epics/packs/hardware/index.ts'),
    'utf8'
  )
  const block = text.match(/titles: \[([\s\S]*?)\n  \],/)
  if (!block) return []
  return [...block[1].matchAll(/id: '(hw_[a-z_]+)',/g)].map((item) => item[1])
}

/**
 * 演示数据：硬件史诗全部关卡置为已完成（与另外三部史诗一致，方便直接打开任意关卡），
 * 不写入任何作品照片、传感器读数或设备在线状态，采集时看到的都是真实界面。
 */
async function buildHardwareSeed(base) {
  const now = new Date().toISOString()
  const date = todayKey()
  const stages = await readHardwareStages()
  if (stages.length === 0) throw new Error('未读取到硬件史诗关卡')
  const titles = await readHardwareTitleIds()
  const noHardware = false
  const enrollment = {
    id: 'epic-demo-hardware',
    childId: 'c1',
    epicId: 'hardware',
    stageBand: 'upper',
    startedAt: now,
    completedAt: now,
    titles,
    collectibles: stages.map((stage) => `card_${stage.id}`)
  }
  const records = stages.map((stage) => ({
    id: `hwrec-demo-${stage.id}`,
    childId: 'c1',
    epicId: 'hardware',
    stageId: stage.id,
    stageTitle: stage.title,
    stageEmoji: stage.emoji,
    date,
    at: now,
    by: 'child',
    play: { template: 'story', attempts: 1, durationMs: 1000, stats: {} },
    assist: 'hint',
    hw: { noHardware }
  }))
  return {
    ...base,
    epicEnrollments: [...(base.epicEnrollments ?? []), enrollment],
    epicStageRecords: [...(base.epicStageRecords ?? []), ...records],
    hardwareDrafts: base.hardwareDrafts ?? [],
    hardwareEvents: base.hardwareEvents ?? [],
    hardwareAiUsage: base.hardwareAiUsage ?? { date: '', count: 0 },
    hardwareAiAudit: base.hardwareAiAudit ?? []
  }
}

async function openEpicPack(page, packId) {
  await page.getByTestId('tab-epics').click()
  await page.getByTestId(`epic-pack-${packId}`).click()
  await page.waitForTimeout(700)
}

async function openDemoStage(page, stageId, { start = true } = {}) {
  const node = page.getByTestId(`stage-${stageId}`)
  await node.scrollIntoViewIfNeeded()
  await node.click()
  await page.getByTestId('epic-intro').waitFor({ state: 'visible', timeout: 10_000 })
  await page.waitForTimeout(900)
  if (!start) return
  await page.getByTestId('start-stage').click()
  await page.locator('.epic-play .game').first().waitFor({ state: 'visible', timeout: 15_000 })
  await page.waitForTimeout(700)
}

async function closeDemoStage(page) {
  const exit = page.getByRole('button', { name: '退出关卡' })
  if (await exit.isVisible().catch(() => false)) {
    await exit.click().catch(() => undefined)
  } else {
    await page.keyboard.press('Escape').catch(() => undefined)
  }
  await page
    .getByTestId('epic-stage-modal')
    .waitFor({ state: 'detached', timeout: 10_000 })
    .catch(() => undefined)
  await page.waitForTimeout(500)
}

/** 设置 range 值，走原生 setter 触发 React 的 onChange */
async function setDemoRange(page, testId, value) {
  await page.getByTestId(testId).evaluate((element, next) => {
    const input = element
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set
    setter?.call(input, String(next))
    input.dispatchEvent(new Event('input', { bubbles: true }))
    input.dispatchEvent(new Event('change', { bubbles: true }))
  }, value)
}

async function dragFirstToolboxBlock(page) {
  const category = page.locator('.blocklyToolboxCategory').first()
  if (!(await category.isVisible().catch(() => false))) return false
  await category.click()
  await page.waitForTimeout(450)
  const block = page.locator('.blocklyFlyout .blocklyDraggable').first()
  if (!(await block.isVisible().catch(() => false))) return false
  const source = await block.boundingBox()
  const target = await page.getByTestId('code-workspace').boundingBox()
  if (!source || !target) return false
  await dragBox(page, source, target.x + target.width * 0.35, target.y + target.height * 0.3)
  return true
}

async function playDemoStage(page, stageId, actions) {
  await openDemoStage(page, stageId)
  await actions()
  await page.waitForTimeout(1600)
  await closeDemoStage(page)
}

async function openHardwareWorkshop(page) {
  await page.getByTestId('tab-epics').click()
  await page.getByTestId('epic-pack-hardware').click()
  await page.getByTestId('hardware-workshop').waitFor({ state: 'visible', timeout: 15_000 })
  await page.waitForTimeout(700)
}

/** 进入硬件教程：可选中「没有硬件」路线，自动勾选安全确认与家长在场确认 */
async function openHardwareStage(page, stageId, { noHardware = false } = {}) {
  const node = page.getByTestId(`stage-${stageId}`)
  await node.scrollIntoViewIfNeeded()
  await page.waitForTimeout(400)
  await node.click()
  await page.getByTestId('hardware-stage-modal').waitFor({ state: 'visible', timeout: 15_000 })
  await page.waitForTimeout(900)
  if (noHardware) {
    await page.getByRole('button', { name: /没有硬件，做学习演示/ }).click()
    await page.waitForTimeout(600)
  }
  const safety = page.getByTestId('hardware-safety-confirm')
  if (!(await safety.isChecked())) await safety.check()
  const parent = page.getByTestId('hardware-parent-confirm')
  if ((await parent.count()) > 0 && !(await parent.isChecked())) await parent.check()
  await page.waitForTimeout(500)
  await page.getByTestId('hardware-start').click()
  await page.locator('.hw-tutorial-blocks').waitFor({ state: 'visible', timeout: 15_000 })
  await page.waitForTimeout(900)
}

/** 教程弹窗自身是滚动容器；直接改 scrollTop，避免平滑滚动在截图节流下不动 */
async function scrollHardwarePanel(page, delta, wait = 900) {
  await page
    .locator('.hw-stage-panel')
    .evaluate((element, value) => {
      element.scrollTop = element.scrollTop + value
    }, delta)
  await page.waitForTimeout(wait)
}

async function openHardwareFold(page, text) {
  const summary = page
    .locator('.hw-tutorial-blocks details summary')
    .filter({ hasText: text })
    .first()
  await summary.scrollIntoViewIfNeeded()
  await page.waitForTimeout(400)
  await summary.click()
  await page.waitForTimeout(800)
}

async function closeHardwareStage(page) {
  await page.getByLabel('退出硬件教程').click().catch(() => undefined)
  await page
    .getByTestId('hardware-stage-modal')
    .waitFor({ state: 'detached', timeout: 10_000 })
    .catch(() => undefined)
  await page.waitForTimeout(600)
}

async function mainEpic() {
  if (!existsSync(join(ROOT, 'out', 'main', 'index.js'))) {
    throw new Error('缺少 out/main/index.js，请先执行 npm run build')
  }
  await mkdir(OUT_DIR, { recursive: true })
  const onlyArg = process.argv.find((item) => item.startsWith('--only='))
  const only = onlyArg ? onlyArg.slice('--only='.length).split(',') : null
  const recorded = new Set()

  const userDataDir = await mkdtemp(join(tmpdir(), 'gb-epic-demo-'))
  const framesRoot = join(userDataDir, 'frames')
  const scenes = {}
  for (const name of EPIC_SCENES) {
    scenes[name] = join(framesRoot, name)
    await mkdir(scenes[name], { recursive: true })
  }

  const durations = {}
  let app = null
  try {
    const art = await prepareArtworkAssets(userDataDir)
    const seed = await buildHardwareSeed(
      await buildEpicSeedData(await buildSeedData(art.size, art.artSize))
    )
    await writeFile(join(userDataDir, 'data.json'), JSON.stringify(seed), 'utf8')

    app = await _electron.launch({
      args: [join(ROOT, 'out', 'main', 'index.js')],
      env: {
        ...process.env,
        BKHZD_USER_DATA: userDataDir,
        BKHZD_DEMO_CAPTURE: '1',
        ELECTRON_DISABLE_SECURITY_WARNINGS: '1'
      }
    })
    const page = await app.firstWindow()
    await page.waitForLoadState('domcontentloaded')
    await page.bringToFront().catch(() => undefined)
    page.on('pageerror', (error) => console.log('[demo] 页面错误：', error.message))
    page.on('console', (message) => {
      if (message.type() === 'error') console.log('[demo] 控制台错误：', message.text())
    })

    const recordScene = async (name, actions) => {
      if (only && !only.includes(name)) return
      console.log(`[demo] 录制 ${name}`)
      const capture = startCapture(page, scenes[name])
      try {
        await actions()
      } finally {
        durations[name] = await capture.stop()
        recorded.add(name)
      }
    }

    const board = page.locator('.board')
    if (await board.waitFor({ state: 'visible', timeout: 20_000 }).then(() => true).catch(() => false)) {
      await exitBoard(page)
    }
    await page.setViewportSize({ width: 1280, height: 800 })
    await waitForHome(page)

    // 古诗词：地图 → 拼诗 → 配画 → 排序 → 找景物 → 月相
    await recordScene('epic-poetry-open', async () => {
      await openEpicPack(page, 'poetry')
      await page.getByTestId('stage-poem_open_1').waitFor({ state: 'visible', timeout: 15_000 })
      await page.waitForTimeout(800)
      await page.getByTestId('stage-poem_open_1').scrollIntoViewIfNeeded()
      await page.getByTestId('stage-poem_open_1').click()
      await page.getByTestId('epic-intro').waitFor({ state: 'visible', timeout: 10_000 })
      await page.waitForTimeout(1600)
      await closeDemoStage(page)
    })

    await recordScene('epic-poetry-assemble', async () => {
      await openEpicPack(page, 'poetry')
      await playDemoStage(page, 'poem_open_1', async () => {
        for (const index of [1, 2, 3, 4]) {
          await page.getByTestId(`piece-p${index}`).click()
          await page.waitForTimeout(280)
          await page.getByTestId(`slot-s${index}`).click()
          await page.waitForTimeout(520)
        }
      })
    })

    await recordScene('epic-poetry-match', async () => {
      await openEpicPack(page, 'poetry')
      await playDemoStage(page, 'poem_open_2', async () => {
        for (const index of [1, 2, 3, 4]) {
          await page.getByTestId(`left-l${index}`).click()
          await page.waitForTimeout(280)
          await page.getByTestId(`right-r${index}`).click()
          await page.waitForTimeout(520)
        }
      })
    })

    await recordScene('epic-poetry-sort', async () => {
      await openEpicPack(page, 'poetry')
      await playDemoStage(page, 'poem_land_3', async () => {
        for (let index = 0; index < 4; index += 1) {
          await page.getByTestId(`sort-card-l${index + 1}`).click()
          await page.waitForTimeout(280)
          await page.getByTestId(`sort-slot-${index}`).click()
          await page.waitForTimeout(520)
        }
      })
    })

    await recordScene('epic-poetry-find', async () => {
      await openEpicPack(page, 'poetry')
      await playDemoStage(page, 'poem_home_4', async () => {
        for (const id of ['h1', 'h2', 'h3', 'h4', 'h5']) {
          await page.getByTestId(`hotspot-${id}`).click()
          await page.waitForTimeout(650)
        }
      })
    })

    await recordScene('epic-poetry-sim', async () => {
      await openEpicPack(page, 'poetry')
      await playDemoStage(page, 'poem_song_2', async () => {
        await setDemoRange(page, 'sim-day', 15)
        await page.waitForTimeout(2200)
      })
    })

    // 星空探索：地图 → 太阳系 → 北斗 → 月相 → 土星环 → 探测器发射
    await recordScene('epic-star-open', async () => {
      await openEpicPack(page, 'star')
      await page.getByTestId('stage-star_solar_1').waitFor({ state: 'visible', timeout: 15_000 })
      await page.waitForTimeout(800)
      const collection = page.getByTestId('epic-collection')
      if (await collection.isVisible().catch(() => false)) {
        await collection.scrollIntoViewIfNeeded()
        await page.waitForTimeout(1400)
      }
      await page.getByTestId('stage-star_solar_1').scrollIntoViewIfNeeded()
      await page.getByTestId('stage-star_solar_1').click()
      await page.getByTestId('epic-intro').waitFor({ state: 'visible', timeout: 10_000 })
      await page.waitForTimeout(1300)
      await closeDemoStage(page)
    })

    await recordScene('epic-star-solar', async () => {
      await openEpicPack(page, 'star')
      await playDemoStage(page, 'star_solar_1', async () => {
        for (const [card, slot] of [
          ['mercury', 0],
          ['venus', 1],
          ['earth', 2],
          ['mars', 3]
        ]) {
          await page.getByTestId(`sort-card-${card}`).click()
          await page.waitForTimeout(280)
          await page.getByTestId(`sort-slot-${slot}`).click()
          await page.waitForTimeout(520)
        }
      })
    })

    await recordScene('epic-star-bigdipper', async () => {
      await openEpicPack(page, 'star')
      await playDemoStage(page, 'star_const_1', async () => {
        for (const id of [
          'tianshu',
          'tianxuan',
          'tianji',
          'tianquan',
          'yuheng',
          'kaiyang',
          'yaoguang'
        ]) {
          await page.getByTestId(`star-point-${id}`).click()
          await page.waitForTimeout(520)
        }
      })
    })

    await recordScene('epic-star-moon', async () => {
      await openEpicPack(page, 'star')
      await playDemoStage(page, 'star_moon_1', async () => {
        await setDemoRange(page, 'sim-day', 15)
        await page.waitForTimeout(2200)
      })
    })

    await recordScene('epic-star-saturn', async () => {
      await openEpicPack(page, 'star')
      await playDemoStage(page, 'star_planet_2', async () => {
        for (const index of [1, 2, 3, 4]) {
          await page.getByTestId(`piece-p${index}`).click()
          await page.waitForTimeout(280)
          await page.getByTestId(`slot-s${index}`).click()
          await page.waitForTimeout(520)
        }
      })
    })

    await recordScene('epic-star-detector', async () => {
      await openEpicPack(page, 'star')
      await playDemoStage(page, 'star_fusion_1', async () => {
        for (const index of [1, 2, 3, 4]) {
          await page.getByTestId(`piece-p${index}`).click()
          await page.waitForTimeout(280)
          await page.getByTestId(`slot-s${index}`).click()
          await page.waitForTimeout(520)
        }
        await page.getByTestId('launch-window').waitFor({ state: 'visible', timeout: 10_000 })
        await page.waitForTimeout(700)
        await setDemoRange(page, 'launch-window', 8)
        await page.waitForTimeout(2200)
      })
    })

    // Python：地图 → 打招呼 → 变量 → 判断 → 循环 → 项目港
    await recordScene('epic-python-open', async () => {
      await openEpicPack(page, 'python')
      await page.getByTestId('stage-py_print_1').waitFor({ state: 'visible', timeout: 15_000 })
      await page.waitForTimeout(900)
      await page.getByTestId('stage-py_print_1').scrollIntoViewIfNeeded()
      await page.getByTestId('stage-py_print_1').click()
      await page.getByTestId('epic-intro').waitFor({ state: 'visible', timeout: 10_000 })
      await page.waitForTimeout(1500)
      await closeDemoStage(page)
    })

    await recordScene('epic-python-print', async () => {
      await openEpicPack(page, 'python')
      await playDemoStage(page, 'py_print_1', async () => {
        await page
          .locator('[data-testid="code-workspace"] .blocklySvg')
          .waitFor({ state: 'visible', timeout: 30_000 })
        await page.waitForTimeout(700)
        await dragFirstToolboxBlock(page)
        await injectBlocklyPrint(page, '你好，代码岛')
        await page.waitForTimeout(700)
        await page.getByRole('button', { name: /运行/ }).first().click()
        await page
          .locator('[data-testid="epic-done"]')
          .waitFor({ state: 'visible', timeout: 25_000 })
          .catch(() => undefined)
        await page.waitForTimeout(2200)
      })
    })

    const pythonStageDemo = async (stageId) => {
      await openEpicPack(page, 'python')
      await playDemoStage(page, stageId, async () => {
        await page
          .locator('[data-testid="code-workspace"] .blocklySvg')
          .waitFor({ state: 'visible', timeout: 30_000 })
        await page.waitForTimeout(900)
        await dragFirstToolboxBlock(page)
        const help = page.getByTestId('epic-assistant-help')
        if (await help.isVisible().catch(() => false)) {
          await help.click().catch(() => undefined)
          await page.waitForTimeout(1100)
        }
      })
    }

    await recordScene('epic-python-vars', async () => {
      await pythonStageDemo('py_var_1')
    })
    await recordScene('epic-python-branch', async () => {
      await openEpicPack(page, 'python')
      await playDemoStage(page, 'py_if_1', async () => {
        await page.getByTestId('flow-port-cond-yes').waitFor({ state: 'visible', timeout: 15_000 })
        await page.getByTestId('flow-port-cond-yes').click()
        await page.waitForTimeout(400)
        await page.getByTestId('flow-target-yes').click()
        await page.waitForTimeout(700)
        await page.getByTestId('flow-port-cond-no').click()
        await page.waitForTimeout(400)
        await page.getByTestId('flow-target-no').click()
        await page.waitForTimeout(1400)
      })
    })
    await recordScene('epic-python-loop', async () => {
      await pythonStageDemo('py_for_1')
    })
    await recordScene('epic-python-project', async () => {
      await pythonStageDemo('py_project_1')
    })

    // 智能硬件：工坊地图 → 小夜灯接线与固件 → 无硬件图纸路线 → AI 白名单 → B 轨道 → 融合章
    const prepareHardware = async () => {
      await openHardwareWorkshop(page)
      await page.evaluate(() => window.scrollTo({ top: 0 }))
      await page.waitForTimeout(600)
    }

    await prepareHardware()
    await recordScene('epic-hardware-open', async () => {
      await page.waitForTimeout(1400)
      await page.evaluate(() => window.scrollBy({ top: 560, behavior: 'smooth' }))
      await page.waitForTimeout(1500)
      await page.evaluate(() => window.scrollBy({ top: 520, behavior: 'smooth' }))
      await page.waitForTimeout(1500)
      await page.evaluate(() => window.scrollBy({ top: 560, behavior: 'smooth' }))
      await page.waitForTimeout(1700)
    })

    await prepareHardware()
    await recordScene('epic-hardware-light', async () => {
      await page.waitForTimeout(1000)
      await openHardwareStage(page, 'hw_light_1')
      await openHardwareFold(page, '接线')
      await page.waitForTimeout(500)
      for (let index = 0; index < 2; index += 1) {
        await page.getByRole('button', { name: '放大接线图' }).click()
        await page.waitForTimeout(350)
      }
      await page
        .locator('.hw-stage-panel')
        .evaluate((element) => {
          element.scrollTop = element.scrollTop + 320
        })
      await page.waitForTimeout(1600)
      for (const index of [1, 2, 3]) {
        const step = page.getByTestId(`hardware-step-${index}`)
        await step.scrollIntoViewIfNeeded()
        await page.waitForTimeout(200)
        await step.check()
        await page.waitForTimeout(500)
      }
      await openHardwareFold(page, '完整代码')
      await page.getByTestId('hardware-code').scrollIntoViewIfNeeded()
      await page.waitForTimeout(1500)
      await closeHardwareStage(page)
    })

    await prepareHardware()
    await recordScene('epic-hardware-nohardware', async () => {
      await openHardwareStage(page, 'hw_sense_3', { noHardware: true })
      await page.getByTestId('hardware-no-hardware').scrollIntoViewIfNeeded()
      await page.waitForTimeout(1400)
      await openHardwareFold(page, '现象与排查')
      const hint = page.getByRole('button', { name: /看一条提示/ })
      await hint.scrollIntoViewIfNeeded()
      await page.waitForTimeout(300)
      await hint.click()
      await page.waitForTimeout(1400)
      await page.locator('.hw-evidence').scrollIntoViewIfNeeded()
      await page.waitForTimeout(1200)
      await page.locator('.hw-submit-bar').scrollIntoViewIfNeeded()
      await page.waitForTimeout(1800)
      await closeHardwareStage(page)
    })

    await prepareHardware()
    await recordScene('epic-hardware-ai', async () => {
      await openHardwareStage(page, 'hw_ai_1')
      const card = page.locator('.hw-ai-card')
      await card.scrollIntoViewIfNeeded()
      await page.waitForTimeout(1200)
      await card.locator('textarea').fill('把床头台灯调成暖光，亮度调到一半，不要刺眼')
      await page.waitForTimeout(900)
      await card.getByRole('button', { name: '生成建议卡' }).click()
      await page.waitForTimeout(2600)
      await scrollHardwarePanel(page, 300, 1800)
      await closeHardwareStage(page)
    })

    await prepareHardware()
    await recordScene('epic-hardware-oshw', async () => {
      await openHardwareStage(page, 'hw_oshw_1')
      await openHardwareFold(page, '开源工程')
      await page.locator('.hw-oshw-panel').scrollIntoViewIfNeeded()
      await page.waitForTimeout(1400)
      const checklist = page.locator('.hw-publish-checklist input')
      for (let index = 0; index < 4; index += 1) {
        const box = checklist.nth(index)
        await box.scrollIntoViewIfNeeded()
        await page.waitForTimeout(300)
        await box.check()
        await page.waitForTimeout(450)
      }
      await page.waitForTimeout(1500)
      await closeHardwareStage(page)
    })

    await prepareHardware()
    await recordScene('epic-hardware-fusion', async () => {
      await openHardwareStage(page, 'hw_fusion_1')
      await openHardwareFold(page, '要做的东西')
      await page.waitForTimeout(1300)
      for (const index of [1, 3]) {
        const step = page.getByTestId(`hardware-step-${index}`)
        await step.scrollIntoViewIfNeeded()
        await page.waitForTimeout(300)
        await step.check()
        await page.waitForTimeout(700)
      }
      await openHardwareFold(page, '代码解释')
      await page.locator('.hw-code-explain').scrollIntoViewIfNeeded()
      await page.waitForTimeout(2000)
      await closeHardwareStage(page)
    })
  } finally {
    if (app) await app.close().catch(() => undefined)
  }

  for (const name of EPIC_SCENES) {
    if (!recorded.has(name)) continue
    const result = await encodeScene(scenes[name], name, durations[name] ?? 1)
    console.log(
      `[demo] ${name}.gif ${(result.gifSize / 1024).toFixed(0)} KB · ${name}.mp4 ${(
        result.mp4Size / 1024
      ).toFixed(0)} KB（${result.count} 帧 / ${result.fps}fps）`
    )
  }
  await rm(userDataDir, { recursive: true, force: true }).catch(() => undefined)
  console.log(`[demo] 史诗演示已输出到 ${OUT_DIR}`)
}

async function mainPets() {
  if (!existsSync(join(ROOT, 'out', 'main', 'index.js'))) {
    throw new Error('缺少 out/main/index.js，请先执行 npm run build')
  }
  await mkdir(OUT_DIR, { recursive: true })
  const onlyArg = process.argv.find((item) => item.startsWith('--only='))
  const only = onlyArg ? onlyArg.slice('--only='.length).split(',') : null
  const recorded = new Set()

  const userDataDir = await mkdtemp(join(tmpdir(), 'gb-pets-demo-'))
  const framesRoot = join(userDataDir, 'frames')
  const scenes = {}
  for (const name of PETS_SCENES) {
    scenes[name] = join(framesRoot, name)
    await mkdir(scenes[name], { recursive: true })
  }

  const durations = {}
  let app = null
  try {
    const seed = buildPetsSeedData(await buildSeedData(0, 0))
    await writeFile(join(userDataDir, 'data.json'), JSON.stringify(seed), 'utf8')

    app = await _electron.launch({
      args: [join(ROOT, 'out', 'main', 'index.js')],
      env: {
        ...process.env,
        BKHZD_USER_DATA: userDataDir,
        BKHZD_DEMO_CAPTURE: '1',
        ELECTRON_DISABLE_SECURITY_WARNINGS: '1'
      }
    })
    const page = await app.firstWindow()
    await page.waitForLoadState('domcontentloaded')
    await page.bringToFront().catch(() => undefined)
    page.on('pageerror', (error) => console.log('[demo] 页面错误：', error.message))

    const recordScene = async (name, actions) => {
      if (only && !only.includes(name)) return
      console.log(`[demo] 录制 ${name}`)
      const capture = startCapture(page, scenes[name])
      try {
        await actions()
      } finally {
        durations[name] = await capture.stop()
        recorded.add(name)
      }
    }

    await page.setViewportSize({ width: 1280, height: 800 })
    await waitForHome(page)
    await page.waitForTimeout(800)

    // 场景一：商店 → 养成小屋 → 二次确认后用勋章领养小狗
    await clickTab(page, 'rewards')
    await recordScene('pets-adopt', async () => {
      await page.waitForTimeout(600)
      await page.locator('.companion-shelf').scrollIntoViewIfNeeded().catch(() => undefined)
      await page.waitForTimeout(900)
      const adopt = page.getByTestId('adopt-dog')
      await adopt.scrollIntoViewIfNeeded().catch(() => undefined)
      await page.waitForTimeout(500)
      await adopt.click()

      const confirmAdopt = page.getByRole('button', { name: '确认领养' })
      await confirmAdopt.waitFor({ state: 'visible', timeout: 5000 })
      await page.waitForTimeout(900)
      await confirmAdopt.click()

      // 按钮出现“已养 1”才说明确认框和领养 action 都完成，避免录到假成功。
      await page
        .getByTestId('adopt-dog')
        .filter({ hasText: '已养 1' })
        .waitFor({ state: 'visible', timeout: 5000 })
      await page.waitForTimeout(1200)

      const historyLink = page.getByTestId('shop-records')
      if (await historyLink.isVisible().catch(() => false)) {
        await historyLink.click()
        await page.waitForTimeout(800)
        await page
          .locator('[data-testid="redemption-list"]')
          .scrollIntoViewIfNeeded()
          .catch(() => undefined)
      }
      await page.waitForTimeout(1400)
    })

    // 场景二：打卡 → 进入养成页 → 进化仪式 → 小猫从少年长成青年
    await clickTab(page, 'home')
    await recordScene('pets-levelup', async () => {
      await page.waitForTimeout(600)
      await page.getByTestId('task-act_read').click()
      await page.waitForTimeout(1500)
      await dismissCelebration(page)
      await page.waitForTimeout(500)
      await page.getByTestId('tab-pets').click()

      const evolveDialog = page.getByRole('dialog', { name: /进化仪式/ })
      await evolveDialog.waitFor({ state: 'visible', timeout: 8000 })
      await page.waitForTimeout(1800)
      await evolveDialog.getByRole('button', { name: '太棒了' }).click()
      await evolveDialog.waitFor({ state: 'detached', timeout: 5000 })

      const catCard = page.locator('.pd2-pet').filter({ hasText: '黑豆' }).first()
      await catCard.waitFor({ state: 'visible', timeout: 5000 })
      await catCard.click()
      await page
        .locator('.pd2-stage-label')
        .filter({ hasText: '青年' })
        .waitFor({ state: 'visible', timeout: 5000 })
      await page.waitForTimeout(1800)
    })

    // 场景三：照顾卷心菜，展示浇水/喂食反馈与心情增长
    await recordScene('pets-care', async () => {
      const cabbageCard = page.locator('.pd2-pet').filter({ hasText: '小卷' }).first()
      await cabbageCard.waitFor({ state: 'visible', timeout: 5000 })
      await cabbageCard.click()
      await page.waitForTimeout(800)

      const water = page.getByRole('button', { name: '浇水' }).first()
      await water.waitFor({ state: 'visible', timeout: 5000 })
      await water.click()
      await page.waitForTimeout(1400)

      const feed = page.getByRole('button', { name: '喂食' }).first()
      if (await feed.isEnabled().catch(() => false)) {
        await feed.click()
        await page.waitForTimeout(1400)
      }
    })

    // 场景四：逐个切换养成物，检查位图阶段、舞台与轻动效
    await recordScene('pets-showcase', async () => {
      for (const label of ['小卷', '麦穗', '黑豆', '小狗']) {
        const card = page.locator('.pd2-pet').filter({ hasText: label }).first()
        if (!(await card.isVisible().catch(() => false))) continue
        await card.click()
        await page.waitForTimeout(2200)
      }
      await page.waitForTimeout(700)
    })

    // 场景五：展示成长图鉴与纪念册入口内容
    await recordScene('pets-diary', async () => {
      await page.getByRole('tab', { name: /成长图鉴/ }).click()
      await page.waitForTimeout(1800)
      await page.getByRole('tab', { name: /纪念册/ }).click()
      await page.waitForTimeout(2200)
    })
  } finally {
    if (app) await app.close().catch(() => undefined)
  }

  for (const name of PETS_SCENES) {
    if (!recorded.has(name)) continue
    const result = await encodeScene(scenes[name], name, durations[name] ?? 1)
    console.log(
      `[demo] ${name}.gif ${(result.gifSize / 1024).toFixed(0)} KB · ${name}.mp4 ${(
        result.mp4Size / 1024
      ).toFixed(0)} KB（${result.count} 帧 / ${result.fps}fps）`
    )
  }
  await rm(userDataDir, { recursive: true, force: true }).catch(() => undefined)
  console.log(`[demo] 养成小屋演示已输出到 ${OUT_DIR}`)
}

/** 习惯提醒 3 段演示；使用 `npm run demo:habits` 单独生成 */
const HABIT_SCENES = ['habits-repair', 'habits-record', 'habits-rules']

/** 6 条预设公约 + 当日待修复/文明瞬间 + 一条昨日已结算记录，供孩子端与家长端演示 */
function buildHabitsSeedData(base) {
  const now = Date.now()
  const today = todayKey()
  const iso = (ms) => new Date(ms).toISOString()
  const presets = [
    ['habit_rule_socks', 'socks', '🧦', '袜子乱丢', '把袜子放进脏衣篮', 1],
    ['habit_rule_shoes', 'shoes', '👟', '鞋子乱放', '把鞋摆回鞋架', 1],
    ['habit_rule_trash', 'trash', '🗑️', '垃圾没进桶', '捡起来丢进垃圾桶', 2],
    ['habit_rule_toys', 'toys', '🧸', '玩具没收', '收进玩具箱', 1],
    ['habit_rule_desk', 'desk', '📚', '桌面凌乱', '清空桌面，只留学习用品', 2],
    ['habit_rule_dishes', 'dishes', '🍚', '碗筷不收', '把碗放进水槽', 1]
  ]
  base.settings = {
    ...base.settings,
    display: { ...(base.settings.display ?? {}), enabled: false },
    habit: {
      enabled: true,
      dailyLimit: 3,
      civilDailyLimit: 9,
      autoApproveProof: true,
      photoRetentionDays: 7,
      showPhotoToChild: true,
      rooms: ['玄关', '客厅', '卧室', '书桌', '卫生间', '厨房']
    }
  }
  base.habitRules = presets.map(([id, sceneId, icon, title, expectedAction, weight], index) => ({
    id,
    sceneId,
    icon,
    title,
    expectedAction,
    weight,
    deductMedals: weight,
    repeatThreshold: 3,
    repairWindowHours: 12,
    enabled: true,
    sort: index,
    createdAt: iso(now - 30 * 86_400_000),
    updatedAt: iso(now - 30 * 86_400_000)
  }))
  const observation = (fields) => ({
    kind: 'reminder',
    weight: 1,
    childVisible: true,
    source: 'desktop',
    createdAt: iso(now - 3_600_000),
    updatedAt: iso(now - 3_600_000),
    ...fields
  })
  base.habitObservations = [
    observation({
      id: 'h_demo_socks',
      childId: 'c1',
      ruleId: 'habit_rule_socks',
      sceneId: 'socks',
      title: '袜子乱丢',
      expectedAction: '把袜子放进脏衣篮',
      at: iso(now - 25 * 60_000),
      date: today,
      location: '客厅',
      note: '沙发下面一双',
      status: 'pending_repair',
      repairDeadline: iso(now + 11 * 3_600_000)
    }),
    observation({
      id: 'h_demo_toys',
      childId: 'c1',
      ruleId: 'habit_rule_toys',
      sceneId: 'toys',
      title: '玩具没收',
      expectedAction: '收进玩具箱',
      at: iso(now - 15 * 60_000),
      date: today,
      location: '客厅',
      status: 'pending_repair',
      repairDeadline: iso(now + 11 * 3_600_000)
    }),
    observation({
      id: 'h_demo_civil',
      childId: 'c1',
      kind: 'civil',
      sceneId: 'custom',
      title: '主动把鞋摆整齐',
      expectedAction: '摆回鞋架',
      at: iso(now - 50 * 60_000),
      date: today,
      location: '玄关',
      status: 'logged',
      repairDeadline: iso(now - 50 * 60_000)
    }),
    observation({
      id: 'h_demo_history',
      childId: 'c1',
      ruleId: 'habit_rule_desk',
      sceneId: 'desk',
      title: '桌面凌乱',
      expectedAction: '清空桌面，只留学习用品',
      weight: 2,
      at: iso(now - 86_400_000),
      date: dateKey(-1),
      location: '书桌',
      status: 'expired_deducted',
      actualDeducted: 2,
      repairDeadline: iso(now - 86_400_000 + 12 * 3_600_000)
    })
  ]
  return base
}

async function mainHabits() {
  if (!existsSync(join(ROOT, 'out', 'main', 'index.js'))) {
    throw new Error('缺少 out/main/index.js，请先执行 npm run build')
  }
  await mkdir(OUT_DIR, { recursive: true })
  const onlyArg = process.argv.find((item) => item.startsWith('--only='))
  const only = onlyArg ? onlyArg.slice('--only='.length).split(',') : null
  const recorded = new Set()

  const userDataDir = await mkdtemp(join(tmpdir(), 'gb-habits-demo-'))
  const framesRoot = join(userDataDir, 'frames')
  const scenes = {}
  for (const name of HABIT_SCENES) {
    scenes[name] = join(framesRoot, name)
    await mkdir(scenes[name], { recursive: true })
  }

  const durations = {}
  let app = null
  try {
    const seed = buildHabitsSeedData(await buildSeedData(0, 0))
    await writeFile(join(userDataDir, 'data.json'), JSON.stringify(seed), 'utf8')

    app = await _electron.launch({
      args: [join(ROOT, 'out', 'main', 'index.js')],
      env: {
        ...process.env,
        BKHZD_USER_DATA: userDataDir,
        BKHZD_DEMO_CAPTURE: '1',
        ELECTRON_DISABLE_SECURITY_WARNINGS: '1'
      }
    })
    const page = await app.firstWindow()
    await page.waitForLoadState('domcontentloaded')
    await page.bringToFront().catch(() => undefined)
    page.on('pageerror', (error) => console.log('[demo] 页面错误：', error.message))

    const recordScene = async (name, actions) => {
      if (only && !only.includes(name)) return
      console.log(`[demo] 录制 ${name}`)
      const capture = startCapture(page, scenes[name])
      try {
        await actions()
      } finally {
        durations[name] = await capture.stop()
        recorded.add(name)
      }
    }

    await page.setViewportSize({ width: 1280, height: 800 })
    await waitForHome(page)
    await page.waitForTimeout(900)

    // 场景一：孩子端「需要我收拾一下」，两个出口各演示一次
    await recordScene('habits-repair', async () => {
      const section = page.locator('.habit-kid-section').first()
      await section.waitFor({ state: 'visible', timeout: 15_000 })
      await section.scrollIntoViewIfNeeded()
      await page.waitForTimeout(1400)
      const socks = page.locator('.habit-kid-card').filter({ hasText: '袜子乱丢' }).first()
      await socks.getByRole('button', { name: '我修好了' }).click()
      await page.waitForTimeout(1500)
      await dismissCelebration(page)
      const toys = page.locator('.habit-kid-card').filter({ hasText: '玩具没收' }).first()
      await toys.scrollIntoViewIfNeeded().catch(() => undefined)
      await toys.getByRole('button', { name: '这个我弄不了' }).click()
      await page.waitForTimeout(1600)
      await section.scrollIntoViewIfNeeded().catch(() => undefined)
      await page.waitForTimeout(1200)
    })

    // 进入家长中心 → 习惯提醒
    const entry = page.locator('.parent-entry')
    const entryBox = await entry.boundingBox()
    if (entryBox) {
      await page.mouse.move(entryBox.x + entryBox.width / 2, entryBox.y + entryBox.height / 2)
      await page.mouse.down()
      await page.waitForTimeout(1200)
      await page.mouse.up()
    }
    await page.locator('.pin-panel').waitFor({ state: 'visible', timeout: 8000 })
    for (const digit of ['1', '2', '3', '4']) await page.getByTestId(`pin-key-${digit}`).click()
    await page.getByTestId('parent-panel').waitFor({ state: 'visible', timeout: 10_000 })
    await page.waitForTimeout(600)
    await page.locator('.sidebar-tab').filter({ hasText: '习惯提醒' }).first().click()
    await page.locator('.habits-page').waitFor({ state: 'visible', timeout: 10_000 })
    await page.waitForTimeout(900)

    // 场景二：记一条（场景宫格 + 多选孩子 + 家庭空间位置 + 备注），提交后回到今日时间线
    await recordScene('habits-record', async () => {
      await page.waitForTimeout(700)
      await page.locator('.habits-head-actions .btn-primary').first().click()
      await page.locator('.habit-form').waitFor({ state: 'visible', timeout: 10_000 })
      await page.waitForTimeout(700)
      await page.locator('.habit-scene-grid button').filter({ hasText: '桌面凌乱' }).first().click()
      await page.waitForTimeout(500)
      const kidChip = page.locator('.habit-kid-chips .habit-kid').filter({ hasText: '小月' }).first()
      await kidChip.scrollIntoViewIfNeeded()
      await kidChip.click()
      await page.waitForTimeout(700)
      const loc = page.locator('.habit-loc-chips .habit-loc').filter({ hasText: '书桌' }).first()
      await loc.scrollIntoViewIfNeeded()
      await loc.click()
      await page.waitForTimeout(500)
      await page.locator('.modal-backdrop input[placeholder="不写也可以"]').fill('数学书摊了一桌')
      await page.waitForTimeout(600)
      const submit = page.locator('.habit-form-foot .btn-primary').first()
      await submit.scrollIntoViewIfNeeded()
      await page.waitForTimeout(400)
      await submit.click()
      await page.locator('.modal-backdrop').waitFor({ state: 'detached', timeout: 15_000 }).catch(() => undefined)
      await page.waitForTimeout(1200)
      const deskItem = page.locator('.habit-item').filter({ hasText: '桌面凌乱' }).first()
      await deskItem.scrollIntoViewIfNeeded().catch(() => undefined)
      await page.waitForTimeout(1500)
    })

    // 场景三：公约 → 周报 → 设置
    await recordScene('habits-rules', async () => {
      await page.locator('.habits-page').scrollIntoViewIfNeeded().catch(() => undefined)
      await page.locator('.habits-tab').filter({ hasText: '公约' }).first().click()
      await page.waitForTimeout(1400)
      await page.locator('.habit-rule-list').scrollIntoViewIfNeeded().catch(() => undefined)
      await page.waitForTimeout(1200)
      await page.locator('.habits-tab').filter({ hasText: '周报' }).first().click()
      await page.waitForTimeout(1600)
      await page.locator('.habits-weekly').scrollIntoViewIfNeeded().catch(() => undefined)
      await page.waitForTimeout(1200)
      await page.locator('.habits-tab').filter({ hasText: '设置' }).first().click()
      await page.waitForTimeout(1400)
      await page.locator('.habits-settings').scrollIntoViewIfNeeded().catch(() => undefined)
      await page.waitForTimeout(1400)
    })
  } finally {
    if (app) await app.close().catch(() => undefined)
  }

  for (const name of HABIT_SCENES) {
    if (only && !recorded.has(name)) continue
    const result = await encodeScene(scenes[name], name, durations[name] ?? 1)
    console.log(
      `[demo] ${name}.gif ${(result.gifSize / 1024).toFixed(0)} KB · ${name}.mp4 ${(
        result.mp4Size / 1024
      ).toFixed(0)} KB（${result.count} 帧 / ${result.fps}fps）`
    )
  }
  await rm(userDataDir, { recursive: true, force: true }).catch(() => undefined)
  console.log(`[demo] 习惯提醒演示已输出到 ${OUT_DIR}`)
}

async function mainStudy() {
  if (!existsSync(join(ROOT, 'out', 'main', 'index.js'))) {
    throw new Error('缺少 out/main/index.js，请先执行 npm run build')
  }
  await mkdir(OUT_DIR, { recursive: true })
  const onlyArg = process.argv.find((item) => item.startsWith('--only='))
  const only = onlyArg ? onlyArg.slice('--only='.length).split(',') : null
  const recorded = new Set()

  const userDataDir = await mkdtemp(join(tmpdir(), 'gb-study-demo-'))
  const framesRoot = join(userDataDir, 'frames')
  const scenes = {}
  for (const name of STUDY_SCENES) {
    scenes[name] = join(framesRoot, name)
    await mkdir(scenes[name], { recursive: true })
  }

  const durations = {}
  let app = null
  try {
    const seed = buildStudySeedData(await buildSeedData(0, 0))
    await writeFile(join(userDataDir, 'data.json'), JSON.stringify(seed), 'utf8')

    app = await _electron.launch({
      args: [join(ROOT, 'out', 'main', 'index.js')],
      env: {
        ...process.env,
        BKHZD_USER_DATA: userDataDir,
        BKHZD_DEMO_CAPTURE: '1',
        ELECTRON_DISABLE_SECURITY_WARNINGS: '1'
      }
    })
    const page = await app.firstWindow()
    await page.waitForLoadState('domcontentloaded')
    await page.bringToFront().catch(() => undefined)
    page.on('pageerror', (error) => console.log('[demo] 页面错误：', error.message))

    const recordScene = async (name, actions) => {
      if (only && !only.includes(name)) return
      console.log(`[demo] 录制 ${name}`)
      const capture = startCapture(page, scenes[name])
      try {
        await actions()
      } finally {
        durations[name] = await capture.stop()
        recorded.add(name)
      }
    }

    const saveModal = async () => {
      await page.locator('.modal-foot button').filter({ hasText: '保存' }).first().click()
      await page.locator('.modal-backdrop').waitFor({ state: 'detached', timeout: 15_000 }).catch(() => undefined)
      await page.waitForTimeout(900)
    }

    await page.setViewportSize({ width: 1280, height: 800 })
    await waitForHome(page)
    await page.waitForTimeout(800)

    await clickTab(page, 'study')

    // 场景一：记作业（选学科、填标题与要求、选截止日期）
    await recordScene('study-homework', async () => {
      await page.waitForTimeout(700)
      await page.locator('.study-head-actions .btn-primary').first().click()
      await page.locator('.study-modal').waitFor({ state: 'visible', timeout: 10_000 })
      await page.waitForTimeout(600)
      await page.locator('.study-modal .study-chip').filter({ hasText: '语文' }).first().click()
      await page.waitForTimeout(350)
      await page.locator('.study-modal input[placeholder*="数学口算"]').fill('背诵《静夜思》并默写')
      await page.waitForTimeout(350)
      await page
        .locator('.study-modal textarea')
        .first()
        .fill('背诵全诗，再默写一遍，注意“疑是地上霜”的“疑”和“霜”。')
      await page.waitForTimeout(300)
      await page.locator('.study-modal input[type="date"]').nth(1).fill(todayKey())
      await page.waitForTimeout(700)
      await saveModal()
      await page.waitForTimeout(900)
    })

    // 场景二：完成作业（完成说明、知识点、写作业打卡）
    await recordScene('study-complete', async () => {
      await page.waitForTimeout(600)
      const firstCard = page.locator('.study-hw-card').first()
      await firstCard.getByRole('button', { name: '完成', exact: true }).click()
      await page.locator('.study-modal').waitFor({ state: 'visible', timeout: 10_000 })
      await page.waitForTimeout(600)
      await page
        .locator('.study-modal textarea')
        .first()
        .fill('背得很熟，默写只错了一个字，自己检查出来了。')
      await page.waitForTimeout(400)
      await page.locator('.study-point-add input').fill('古诗背诵')
      await page.waitForTimeout(250)
      await page.locator('.study-point-add button').click()
      await page.waitForTimeout(300)
      await page.locator('.study-point-add input').fill('默写')
      await page.waitForTimeout(250)
      await page.locator('.study-point-add button').click()
      await page.waitForTimeout(600)
      await saveModal()
      for (let step = 0; step < 3; step += 1) {
        if ((await page.locator('.celebration').count()) === 0) break
        await dismissCelebration(page)
        await page.waitForTimeout(700)
      }
      await page.waitForTimeout(1500)
    })

    // 场景三：查看作业详情与已保存的 AI 点评
    await recordScene('study-review', async () => {
      await page.waitForTimeout(600)
      const mathCard = page.locator('.study-hw-card').filter({ hasText: '口算练习' }).first()
      await mathCard.click()
      await page.locator('.study-detail').waitFor({ state: 'visible', timeout: 10_000 })
      await page.waitForTimeout(900)
      const body = page.locator('.modal-body')
      const steps = 4
      for (let step = 1; step <= steps; step += 1) {
        await body.evaluate((el, ratio) => {
          el.scrollTop = (el.scrollHeight - el.clientHeight) * ratio
        }, step / steps)
        await page.waitForTimeout(900)
      }
    })
    await page.keyboard.press('Escape')
    await page.locator('.modal-backdrop').waitFor({ state: 'detached', timeout: 8000 }).catch(() => undefined)
    await page.waitForTimeout(400)

    // 进入家长中心：学习管理 → 成绩 → 手动录入
    await clickTab(page, 'home')
    const entry = page.locator('.parent-entry')
    const entryBox = await entry.boundingBox()
    if (entryBox) {
      await page.mouse.move(entryBox.x + entryBox.width / 2, entryBox.y + entryBox.height / 2)
      await page.mouse.down()
      await page.waitForTimeout(1200)
      await page.mouse.up()
    }
    await page.locator('.pin-panel').waitFor({ state: 'visible', timeout: 8000 })
    for (const digit of ['1', '2', '3', '4']) {
      await page.getByTestId(`pin-key-${digit}`).click()
    }
    await page.getByTestId('parent-panel').waitFor({ state: 'visible', timeout: 10_000 })
    await page.waitForTimeout(600)
    await page.locator('.sidebar-tab').filter({ hasText: '学习管理' }).first().click()
    await page.waitForTimeout(900)

    await recordScene('study-score', async () => {
      await page.locator('.study-segmented button').filter({ hasText: '成绩' }).first().click()
      await page.waitForTimeout(1100)
      await page.locator('.study-score-actions button').filter({ hasText: '手动录入' }).click()
      await page.locator('.modal-backdrop').waitFor({ state: 'visible', timeout: 10_000 })
      await page.waitForTimeout(700)
      await page.locator('.modal-body .study-chip').filter({ hasText: '数学' }).first().click()
      await page.waitForTimeout(300)
      await page.locator('.modal-body input[placeholder*="期中考试"]').fill('第四单元测验')
      await page.waitForTimeout(300)
      await page.locator('.modal-body input[placeholder*="如 95"]').fill('98')
      await page.locator('.modal-body input[placeholder="100"]').fill('100')
      await page.waitForTimeout(300)
      await page.locator('.modal-body input[placeholder*="如 3"]').fill('5')
      await page.locator('.modal-body input[placeholder*="如 42"]').fill('42')
      await page.waitForTimeout(300)
      await page.locator('.modal-body input[placeholder*="分数加减"]').fill('四则混合运算')
      await page.waitForTimeout(250)
      await page.locator('.modal-body button').filter({ hasText: '添加' }).first().click()
      await page.waitForTimeout(300)
      await page.locator('.modal-body input[placeholder*="作文扣分"]').fill('计算全对，应用题单位漏写。')
      await page.waitForTimeout(800)
      await saveModal()
      await page.waitForTimeout(1200)
    })

    await recordScene('study-stats', async () => {
      await page.locator('.study-segmented button').filter({ hasText: '学情' }).first().click()
      await page.waitForTimeout(1200)
      const mathCard = page.locator('.study-stat-card').filter({ hasText: '数学' }).first()
      await mathCard.scrollIntoViewIfNeeded().catch(() => undefined)
      await page.waitForTimeout(700)
      await mathCard.locator('.study-review-entry').first().click()
      await page.locator('.study-rating-btn').first().waitFor({ state: 'visible', timeout: 8000 })
      await page.waitForTimeout(1200)
      await page.locator('.study-rating-btn.rating-easy').click()
      await page.waitForTimeout(2400)
    })
  } finally {
    if (app) await app.close().catch(() => undefined)
  }

  for (const name of STUDY_SCENES) {
    if (!recorded.has(name)) continue
    const result = await encodeScene(scenes[name], name, durations[name] ?? 1)
    console.log(
      `[demo] ${name}.gif ${(result.gifSize / 1024).toFixed(0)} KB · ${name}.mp4 ${(
        result.mp4Size / 1024
      ).toFixed(0)} KB（${result.count} 帧 / ${result.fps}fps）`
    )
  }
  await rm(userDataDir, { recursive: true, force: true }).catch(() => undefined)
  console.log(`[demo] 作业与学习演示已输出到 ${OUT_DIR}`)
}

async function main() {
  if (process.argv.includes('--epic')) return mainEpic()
  if (process.argv.includes('--pets')) return mainPets()
  if (process.argv.includes('--study')) return mainStudy()
  if (process.argv.includes('--habits')) return mainHabits()
  return mainFeatures()
}

async function mainFeatures() {
  if (!existsSync(join(ROOT, 'out', 'main', 'index.js'))) {
    throw new Error('缺少 out/main/index.js，请先执行 npm run build')
  }
  await mkdir(OUT_DIR, { recursive: true })

  const userDataDir = await mkdtemp(join(tmpdir(), 'gb-demo-'))
  const framesRoot = join(userDataDir, 'frames')
  const scenes = {}
  for (const name of SCENES) {
    scenes[name] = join(framesRoot, name)
    await mkdir(scenes[name], { recursive: true })
  }

  const durations = {}
  let app = null
  try {
    const art = await prepareArtworkAssets(userDataDir)
    const seed = await buildSeedData(art.size, art.artSize)
    await writeFile(join(userDataDir, 'data.json'), JSON.stringify(seed), 'utf8')

    app = await _electron.launch({
      args: [join(ROOT, 'out', 'main', 'index.js')],
      env: {
        ...process.env,
        BKHZD_USER_DATA: userDataDir,
        BKHZD_DEMO_CAPTURE: '1',
        ELECTRON_DISABLE_SECURITY_WARNINGS: '1'
      }
    })
    const page = await app.firstWindow()
    await page.waitForLoadState('domcontentloaded')
    await page.bringToFront().catch(() => undefined)

    const recordScene = async (name, actions) => {
      const capture = startCapture(page, scenes[name])
      try {
        await actions()
      } finally {
        durations[name] = await capture.stop()
      }
    }

    // 场景一：成长看板（应用启动即进入，大屏轮播）
    const board = page.locator('.board')
    if (await board.waitFor({ state: 'visible', timeout: 20_000 }).then(() => true).catch(() => false)) {
      await recordScene('board', async () => {
        await page.waitForTimeout(1800)
        const nextChild = page.getByRole('button', { name: '下一个孩子' })
        if (await nextChild.isVisible().catch(() => false)) {
          await nextChild.click()
          await page.waitForTimeout(2600)
        }
        await page.waitForTimeout(1400)
      })
      await exitBoard(page)
    }
    await page.setViewportSize({ width: 1280, height: 800 })
    await waitForHome(page)
    await page.waitForTimeout(800)

    // 场景二：打卡 + 庆祝
    await recordScene('checkin', async () => {
      await page.waitForTimeout(600)
      await page.getByTestId('task-act_read').click()
      await page.waitForTimeout(2200)
      await dismissCelebration(page)
      await page.waitForTimeout(1200)
    })

    // 场景三：多孩子切换
    await clickTab(page, 'home')
    await recordScene('children', async () => {
      await page.waitForTimeout(600)
      const chips = page.locator('.child-chip')
      if ((await chips.count()) > 1) {
        await chips.nth(1).click()
        await page.waitForTimeout(2600)
        await chips.nth(0).click()
        await page.waitForTimeout(1600)
      }
    })

    // 场景四：计时器
    await clickTab(page, 'timers')
    await recordScene('timers', async () => {
      await page.waitForTimeout(600)
      await page.locator('.timer-preset-card').first().click()
      await page.waitForTimeout(2800)
    })
    const endTimer = page.locator('.timer-dock button').filter({ hasText: '结束' }).first()
    if (await endTimer.isVisible().catch(() => false)) await endTimer.click()

    // 场景五：目标推进
    await clickTab(page, 'goals')
    await recordScene('goals', async () => {
      await page.waitForTimeout(700)
      await page.getByRole('button', { name: '推进一格' }).first().click()
      await page.locator('#goal-note').waitFor({ state: 'visible', timeout: 8000 })
      await page.waitForTimeout(500)
      await page.locator('#goal-note').fill('今天又前进了一小步')
      await page.waitForTimeout(600)
      await page.getByRole('button', { name: '推进 +1' }).click()
      await page.waitForTimeout(2000)
    })

    // 场景六：记账本
    await clickTab(page, 'ledger')
    await recordScene('ledger', async () => {
      await page.waitForTimeout(600)
      await page.getByTestId('ledger-add').click()
      await page.waitForTimeout(600)
      await page.getByTestId('ledger-dir-expense').click().catch(() => undefined)
      await page.getByTestId('ledger-amount').fill('6')
      await page.getByTestId('ledger-note').fill('帮妈妈买酱油')
      await page.waitForTimeout(600)
      await page.getByTestId('ledger-save').click()
      await page.waitForTimeout(1800)
    })

    // 进入家长中心：一次长按 + PIN，连续录小芽助手、成长档案、作品 AI 点评与家长中心
    await clickTab(page, 'home')
    const entry = page.locator('.parent-entry')
    const entryBox = await entry.boundingBox()
    if (entryBox) {
      await page.mouse.move(entryBox.x + entryBox.width / 2, entryBox.y + entryBox.height / 2)
      await page.mouse.down()
      await page.waitForTimeout(1200)
      await page.mouse.up()
    }
    await page.locator('.pin-panel').waitFor({ state: 'visible', timeout: 8000 })
    for (const digit of ['1', '2', '3', '4']) {
      await page.getByTestId(`pin-key-${digit}`).click()
    }
    await page.getByTestId('parent-panel').waitFor({ state: 'visible', timeout: 10_000 })
    await page.waitForTimeout(700)

    // 场景七：小芽助手（对话 → 今日建议 → 记忆）
    await recordScene('assistant', async () => {
      await page.waitForTimeout(500)
      await page.locator('.sidebar-tab').filter({ hasText: '小芽助手' }).first().click()
      await page.waitForTimeout(1300)
      const chatInput = page.locator('.assistant-chat-input textarea')
      if (await chatInput.isVisible().catch(() => false)) {
        await chatInput.fill('帮我建一个每天 19:00 阅读的提醒')
        await page.waitForTimeout(1600)
        await chatInput.fill('')
        await page.waitForTimeout(400)
      }
      await page.locator('.assistant-subtab').filter({ hasText: '概览' }).first().click()
      await page.waitForTimeout(1800)
      await page.locator('.assistant-subtab').filter({ hasText: '记忆' }).first().click()
      await page.waitForTimeout(1400)
      await page.locator('.assistant-subtab').filter({ hasText: '对话' }).first().click()
      await page.waitForTimeout(1100)
    })

    // 场景八：成长档案（身体数据 → 时间线筛选 → 详情）
    await recordScene('growth', async () => {
      await page.waitForTimeout(500)
      await page.locator('.sidebar-tab').filter({ hasText: '成长档案' }).first().click()
      await page.waitForTimeout(1800)
      const metricPills = page.locator('.growth-metric-switch .filter-pill')
      if ((await metricPills.count()) > 1) {
        await metricPills.nth(1).click()
        await page.waitForTimeout(1200)
        await metricPills.nth(0).click()
        await page.waitForTimeout(900)
      }
      const firstFilter = page
        .locator('.growth-filter-row .filter-pill')
        .filter({ hasText: '第一次' })
        .first()
      if (await firstFilter.isVisible().catch(() => false)) {
        await firstFilter.click()
        await page.waitForTimeout(1300)
      }
      const detailLink = page
        .locator('.growth-item .growth-link')
        .filter({ hasText: '查看详情' })
        .first()
      if (await detailLink.isVisible().catch(() => false)) {
        await detailLink.click()
        await page
          .locator('.modal-body')
          .waitFor({ state: 'visible', timeout: 5000 })
          .catch(() => undefined)
        await page.waitForTimeout(1500)
        await page.keyboard.press('Escape')
        await page
          .locator('.modal-backdrop')
          .waitFor({ state: 'detached', timeout: 5000 })
          .catch(() => undefined)
        await page.waitForTimeout(400)
      }
      await page
        .locator('.growth-filter-row .filter-pill')
        .filter({ hasText: '全部' })
        .first()
        .click()
        .catch(() => undefined)
      await page.waitForTimeout(1200)
    })

    // 场景九：作品 AI 点评
    await recordScene('review', async () => {
      await page.waitForTimeout(500)
      await page.locator('.sidebar-tab').filter({ hasText: '作品集' }).first().click()
      await page.waitForTimeout(1200)
      await page.locator('.work-card').first().click()
      await page.locator('.work-detail').waitFor({ state: 'visible', timeout: 8000 })
      await page.waitForTimeout(600)
      await page.locator('.modal-body').evaluate((el) => {
        el.scrollTop = el.scrollHeight
      })
      await page.waitForTimeout(2400)
      await page.keyboard.press('Escape')
      await page.locator('.modal-backdrop').waitFor({ state: 'detached', timeout: 5000 }).catch(() => undefined)
      await page.waitForTimeout(500)
    })

    // 场景十：家长中心（打卡管理 + 今日动态）
    await recordScene('parent', async () => {
      await page.waitForTimeout(600)
      await page.locator('.sidebar-tab').filter({ hasText: '打卡管理' }).first().click()
      await page.waitForTimeout(1900)
      await page.locator('.sidebar-tab').filter({ hasText: '今日动态' }).first().click()
      await page.waitForTimeout(1300)
    })
    await page.getByRole('button', { name: '返回孩子界面' }).click().catch(() => undefined)
    await page.waitForTimeout(600)

    // 场景十一：盖章作品 → 作品集 → 视频回看
    await clickTab(page, 'home')
    await recordScene('works', async () => {
      await page.waitForTimeout(400)
      await page.getByTestId('task-act_draw').click()
      await page.locator('.work-modal').waitFor({ state: 'visible', timeout: 10_000 })
      await page.waitForTimeout(500)
      await page.locator('#work-note').fill('我画了一座彩虹房子')
      await page.waitForTimeout(500)
      await page.locator('.work-modal input[type="file"]').setInputFiles(art.artPng)
      await page.waitForTimeout(900)
      // 滚到底部展示「录制制作过程」入口，再回到顶部提交
      await page.locator('.modal-body').evaluate((el) => {
        el.scrollTop = el.scrollHeight
      })
      await page.waitForTimeout(900)
      await page.locator('.modal-body').evaluate((el) => {
        el.scrollTop = 0
      })
      await page.waitForTimeout(400)
      const saveWork = page.getByRole('button', { name: '保存作品' })
      for (let attempt = 0; attempt < 2; attempt += 1) {
        // 直接触发 click，避免采集截图期间指针事件偶发丢失
        await saveWork.evaluate((el) => el.click()).catch(() => undefined)
        const closed = await page
          .locator('.work-modal')
          .waitFor({ state: 'detached', timeout: 10_000 })
          .then(() => true)
          .catch(() => false)
        if (closed) break
        await page.waitForTimeout(800)
      }
      if (await page.locator('.work-modal').isVisible().catch(() => false)) {
        await page.locator('.modal-head .icon-btn').first().click({ force: true }).catch(() => undefined)
        await page
          .locator('.modal-backdrop')
          .waitFor({ state: 'detached', timeout: 5000 })
          .catch(() => undefined)
      }
      await page.waitForTimeout(700)
      await page.getByTestId('tab-works').click()
      await page.waitForTimeout(900)
      await page.locator('.work-card').first().click()
      await page.waitForTimeout(1200)
      await page.keyboard.press('Escape')
      await page.locator('.modal-backdrop').waitFor({ state: 'detached', timeout: 5000 }).catch(() => undefined)
      await page.waitForTimeout(400)
      await page.locator('.works-view-switch button').nth(1).click()
      await page.waitForTimeout(1100)
      await page.locator('.video-card').first().click()
      await page.waitForTimeout(1500)
      await page.locator('.video-player').click().catch(() => undefined)
      await page.waitForTimeout(1100)
      await page.keyboard.press('Escape')
      await page.locator('.modal-backdrop').waitFor({ state: 'detached', timeout: 5000 }).catch(() => undefined)
      await page.waitForTimeout(500)
    })

    // 场景十二：史诗开营 → 第一关
    await clickTab(page, 'epics')
    await recordScene('epics', async () => {
      await page.waitForTimeout(500)
      const startEpic = page.getByTestId('start-epic')
      if (await startEpic.isVisible().catch(() => false)) {
        await startEpic.click()
        await page.waitForTimeout(900)
      }
      await page.locator('.epic-node:not([disabled])').first().click()
      await page
        .locator('[data-testid="epic-stage-modal"]')
        .waitFor({ state: 'visible', timeout: 10_000 })
      await page.waitForTimeout(800)
      const startStage = page.getByTestId('start-stage')
      if (await startStage.isVisible().catch(() => false)) {
        await startStage.click()
        await page.waitForTimeout(800)
      }
      // 《咏鹅》拾句关：依次点诗句再点对应空位
      const poemPieces = ['鹅，鹅，鹅', '曲项向天歌', '白毛浮绿水', '红掌拨清波']
      for (let index = 0; index < poemPieces.length; index += 1) {
        const chip = page.getByRole('button', { name: poemPieces[index], exact: true })
        if (!(await chip.isVisible().catch(() => false))) break
        await chip.click()
        await page.waitForTimeout(300)
        const slot = page.locator('.assemble-slot').nth(index)
        if (await slot.isVisible().catch(() => false)) await slot.click()
        await page.waitForTimeout(600)
      }
      for (let step = 0; step < 3; step += 1) {
        const next = page.getByTestId('story-next')
        if (!(await next.isVisible().catch(() => false))) break
        await next.click()
        await page.waitForTimeout(800)
      }
      await page.waitForTimeout(900)
    })
    await page.getByRole('button', { name: '退出关卡' }).click().catch(() => undefined)

    // 场景十三：Python 史诗闯关（拼积木 → 生成 Python → 运行）
    await recordScene('python', async () => {
      await page.waitForTimeout(500)
      await page.getByTestId('epic-pack-python').click()
      await page.waitForTimeout(900)
      const startPython = page.getByTestId('start-epic')
      if (await startPython.isVisible().catch(() => false)) {
        await page.getByTestId('band-upper').click().catch(() => undefined)
        await page.waitForTimeout(400)
        await startPython.click()
        await page.waitForTimeout(900)
      }
      await page.locator('.epic-node').filter({ hasText: '和 Python 打招呼' }).first().click()
      await page.locator('[data-testid="epic-stage-modal"]').waitFor({ state: 'visible', timeout: 10_000 })
      await page.waitForTimeout(700)
      await page.getByTestId('start-stage').click()
      await page.locator('[data-testid="code-workspace"] .blocklySvg').waitFor({ state: 'visible', timeout: 20_000 })
      await page.waitForTimeout(900)

      const workspace = page.locator('[data-testid="code-workspace"]')
      const wsBox = await workspace.boundingBox()
      const target = '你好，代码岛'
      if (wsBox) {
        const category = page.locator('.blocklyToolboxCategory').filter({ hasText: '说话' }).first()
        await category.click()
        await page.locator('.blocklyFlyout').waitFor({ state: 'visible', timeout: 5000 }).catch(() => undefined)
        await page.waitForTimeout(400)
        const printBox = await page.locator('.blocklyFlyout .blocklyDraggable').nth(0).boundingBox()
        if (printBox) {
          await dragBox(page, printBox, wsBox.x + wsBox.width * 0.36, wsBox.y + wsBox.height * 0.28)
        }
        await page.waitForTimeout(500)

        await category.click().catch(() => undefined)
        await page.locator('.blocklyFlyout').waitFor({ state: 'visible', timeout: 5000 }).catch(() => undefined)
        await page.waitForTimeout(400)
        const printBlockBox = await page.locator('.blocklyBlockCanvas .blocklyDraggable').last().boundingBox()
        if (printBlockBox) {
          const textBox = await page.locator('.blocklyFlyout .blocklyDraggable').nth(1).boundingBox()
          if (textBox) {
            await dragBox(
              page,
              textBox,
              printBlockBox.x + printBlockBox.width - 8,
              printBlockBox.y + printBlockBox.height / 2
            )
          }
        }
        await page.waitForTimeout(700)
      }

      let codeText = await page.getByTestId('code-preview').innerText().catch(() => '')
      if (!codeText.includes(target)) {
        await injectBlocklyPrint(page, target)
        await page.waitForTimeout(700)
        codeText = await page.getByTestId('code-preview').innerText().catch(() => '')
      }
      if (codeText.includes(target)) {
        await page.getByRole('button', { name: /运行/ }).first().click()
        await page
          .locator('[data-testid="epic-done"]')
          .waitFor({ state: 'visible', timeout: 25_000 })
          .catch(() => undefined)
        await page.waitForTimeout(2400)
      } else {
        await page.waitForTimeout(1400)
      }
    })
    await page.getByRole('button', { name: '退出关卡' }).click().catch(() => undefined)

    // 场景十四：勋章墙筛选
    await clickTab(page, 'badges')
    await recordScene('badges', async () => {
      await page.waitForTimeout(800)
      const earned = page.locator('.filter-chip').filter({ hasText: '已获得' }).first()
      if (await earned.isVisible().catch(() => false)) {
        await earned.click()
        await page.waitForTimeout(1800)
      }
      await page
        .locator('.filter-chip')
        .filter({ hasText: '全部' })
        .first()
        .click()
        .catch(() => undefined)
      await page.waitForTimeout(1300)
    })

    // 场景十五：勋章兑换
    await clickTab(page, 'rewards')
    await recordScene('rewards', async () => {
      await page.waitForTimeout(800)
      const redeem = page.getByTestId('redeem-rw_screen')
      if (await redeem.isVisible().catch(() => false)) {
        await redeem.click()
        await page.waitForTimeout(500)
        const pin = page.locator('.pin-panel')
        if (await pin.isVisible().catch(() => false)) {
          for (const digit of ['1', '2', '3', '4']) {
            await page.getByTestId(`pin-key-${digit}`).click()
          }
          await page.waitForTimeout(500)
        }
        const confirm = page.getByTestId('redeem-confirm')
        if (await confirm.isVisible().catch(() => false)) {
          await confirm.click()
          await page.waitForTimeout(2000)
        } else {
          await page.keyboard.press('Escape')
        }
      }
      await page.waitForTimeout(700)
    })
    const endScreenTime = page.locator('.timer-dock button').filter({ hasText: '结束' }).first()
    if (await endScreenTime.isVisible().catch(() => false)) await endScreenTime.click()
    await page.waitForTimeout(400)

    // 场景十六：录屏 → 保存 → 视频列表
    await recordScene('recorder', async () => {
      await page.waitForTimeout(400)
      await page.locator('.recorder-trigger').click()
      await page.locator('.recorder-source-card').first().waitFor({ state: 'visible', timeout: 20_000 })
      await page.waitForTimeout(600)
      await page.locator('.recorder-source-card').first().click()
      await page.locator('#recording-title').fill('打卡录屏演示')
      await page.waitForTimeout(500)
      await page.getByRole('button', { name: '开始录制' }).click()
      await page.waitForTimeout(3200)
      await page.getByRole('button', { name: '停止并保存' }).click()
      await page.locator('.recorder-trigger').waitFor({ state: 'visible', timeout: 30_000 })
      await page.waitForTimeout(1400)
    })
  } finally {
    if (app) await app.close().catch(() => undefined)
  }

  for (const name of SCENES) {
    const result = await encodeScene(scenes[name], name, durations[name] ?? 1)
    console.log(
      `[demo] ${name}.gif ${(result.gifSize / 1024).toFixed(0)} KB · ${name}.mp4 ${(
        result.mp4Size / 1024
      ).toFixed(0)} KB（${result.count} 帧 / ${result.fps}fps）`
    )
  }
  await rm(userDataDir, { recursive: true, force: true }).catch(() => undefined)
  console.log(`[demo] 已输出到 ${OUT_DIR}`)
}

main().catch((error) => {
  console.error(`[demo] 生成失败：${error.message}`)
  console.error('[demo] 请确认已 npm run build，并在有图形会话的 Windows 桌面运行 npm run demo:assets。')
  process.exitCode = 1
})


