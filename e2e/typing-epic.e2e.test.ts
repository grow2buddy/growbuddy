import { describe, expect, it } from 'vitest'
import type { Page } from 'playwright-core'
import { join } from 'node:path'
import { typingPack } from '@renderer/lib/epics/packs/typing'
import {
  cleanup,
  closeApp,
  launchOrSkip,
  makeUserDataDir,
  pinDaytimeClock,
  settle
} from './helpers'

/** 想留证据图时设置 TYPING_SHOT_DIR，默认不留（临时目录会被清理） */
const SHOT_DIR = process.env.TYPING_SHOT_DIR

async function shot(page: Page, name: string): Promise<void> {
  if (!SHOT_DIR) return
  // 「获得称号」这类浮层会盖住键位图底部，截图前先把它隐藏——用注入样式的方式，
  // 不能 remove 节点：那个节点归 React 管，删掉之后下一次更新会直接把界面打崩。
  const marked = await page.evaluate(() => document.documentElement.dataset.shotStyle === '1')
  if (!marked) {
    await page.addStyleTag({ content: '.toast { display: none !important; }' })
    await page.evaluate(() => {
      document.documentElement.dataset.shotStyle = '1'
    })
  }
  await page.screenshot({ path: join(SHOT_DIR, name) })
}

function itemsOf(stageId: string): string[] {
  const stage = typingPack.stages.find((item) => item.id === stageId)
  if (!stage) throw new Error(`missing stage ${stageId}`)
  const items = stage.game.data.typing?.items ?? []
  return items.map((item) => item.text)
}

/** 工坊关：每题要拼的部件，按槽位顺序 */
function workshopItemsOf(stageId: string): { char: string; parts: string[] }[] {
  const stage = typingPack.stages.find((item) => item.id === stageId)
  if (!stage) throw new Error(`missing stage ${stageId}`)
  return (stage.game.data.workshop?.items ?? []).map((item) => ({
    char: item.char,
    parts: item.parts
  }))
}

/** 一封信：抄写关要照打的范文 */
function letterOf(stageId: string) {
  const stage = typingPack.stages.find((item) => item.id === stageId)
  if (!stage) throw new Error(`missing stage ${stageId}`)
  const letter = stage.game.data.letter
  if (!letter) throw new Error(`missing letter ${stageId}`)
  return letter
}

/** 点开一关、进入闯关态，并把焦点放到打字区（工坊关没有打字区，只看组件在不在） */
async function enterStage(page: Page, stageId: string, ready = 'typing-game'): Promise<void> {
  const card = page.getByTestId(`stage-${stageId}`)
  await card.scrollIntoViewIfNeeded()
  await card.click()
  await page.getByTestId('epic-intro').waitFor({ state: 'visible', timeout: 15_000 })
  await page.getByTestId('start-stage').click()
  await page.getByTestId(ready).waitFor({ state: 'visible', timeout: 15_000 })
  if (ready === 'typing-game') {
    await page.getByTestId('typing-game').click()
    await page.locator('.typing-board').click()
  }
}

/** 打完整关并收星（回到关卡列表） */
async function finishStage(page: Page, stageId: string, delay = 6): Promise<void> {
  await page.keyboard.type(itemsOf(stageId).join(''), { delay })
  await page.getByTestId('finish-stage').waitFor({ state: 'visible', timeout: 60_000 })
  await page.getByTestId('finish-stage').click()
  await page.getByTestId('epic-stage-modal').waitFor({ state: 'detached', timeout: 15_000 })
}

async function playTypingStage(page: Page, stageId: string, delay = 6): Promise<void> {
  await enterStage(page, stageId)
  await passWarmup(page)
  await finishStage(page, stageId, delay)
}

/**
 * 听口令找手指（1-2 开打前）：屏幕说「左手 · 小指」，孩子按对这根手指管的键才换下一个。
 * 测试里直接读 data-key 按下去，把这一段跳过去。
 */
async function passWarmup(page: Page): Promise<void> {
  const warmup = page.getByTestId('typing-warmup')
  if ((await warmup.count()) === 0) return
  for (let guard = 0; guard < 24; guard += 1) {
    if ((await warmup.count()) === 0) return
    const key = await warmup.getAttribute('data-key')
    if (!key) return
    await page.keyboard.press(key)
    await page.waitForTimeout(80)
  }
}

async function openTypingEpic(page: Page): Promise<void> {
  await page.getByTestId('tab-epics').waitFor({ state: 'visible', timeout: 30_000 })
  await page.getByTestId('tab-epics').click()
  await page.getByTestId('epic-hero').waitFor({ state: 'visible', timeout: 15_000 })
  await page.getByTestId('epic-pack-typing').click()
  await page.getByTestId('band-lower').waitFor({ state: 'visible', timeout: 10_000 })
  await page.getByTestId('band-lower').click()
  await page.getByTestId('start-epic').click()
  await page.getByTestId('stage-type_keys_1').waitFor({ state: 'visible', timeout: 15_000 })
}

describe('史诗 06 · 指尖星球（打字）', () => {
  it(
    '八个主线呈现器 + 支线六块浮岛：刻碑、声韵、词流、听音、成语、拼部件、速度环、一封信、盲打、出题、零错、长信、回访',
    async () => {
      const dir = await makeUserDataDir()
      const launched = await launchOrSkip(dir, '打字史诗')

      try {
        const { app, page } = launched
        // 默认策略里工作日 18:00 之后才放行「刷史诗」，夜里零点到 18:00 点「开启之旅」会被静默拦掉。
        // 时钟固定到 19:00 只是让测试能跑到业务逻辑，产品的时间限制保持原样。
        await pinDaytimeClock(page, 19)
        // 不灌 fixture：空目录走默认种子（小星 / 小月），避开种子数据迁移
        await openTypingEpic(page)

        // ── 第 1 章 刻碑关（stack）──
        const first = page.getByTestId('stage-type_keys_1')
        expect(await first.isEnabled()).toBe(true)
        expect(await page.getByTestId('stage-type_keys_2').isDisabled()).toBe(true)

        await enterStage(page, 'type_keys_1')

        // 打字区必须是可聚焦的 div，不是 input：拼音关不能被输入法接管
        expect(await page.locator('[data-testid="typing-game"] input').count()).toBe(0)
        expect(await page.locator('[data-testid="typing-game"] textarea').count()).toBe(0)
        expect(
          await page.locator('.typing-board').evaluate((node) => node.getAttribute('tabindex'))
        ).toBe('0')

        const count = page.getByTestId('typing-count')
        expect(await count.innerText()).toContain('已刻 0 / 12 个')

        // 点一下就能开始打：焦点落在打字区，键才收得到
        const activeClass = await page.evaluate(
          () => (document.activeElement as HTMLElement | null)?.className ?? ''
        )
        expect(activeClass).toContain('typing-board')

        // 打错一个键：记一次错，但站位不动、不判死
        await page.keyboard.press('k')
        await page.waitForTimeout(120)
        expect(await page.locator('.typing-mistake').innerText()).toContain('打错 1 次')
        expect(await count.innerText()).toContain('已刻 0 / 12 个')

        // 指法手在第一章常显：进关就在，不用等卡住
        await page.getByTestId('typing-hand').waitFor({ state: 'visible', timeout: 3_000 })

        await page.keyboard.type(itemsOf('type_keys_1').join('').slice(0, 2), { delay: 20 })
        await page.waitForTimeout(200)
        await shot(page, '01-real-keys.png')

        await page.keyboard.type(itemsOf('type_keys_1').join('').slice(2), { delay: 12 })

        // 打完最后一个字符，直接进收星页——中间的「都打完了」标记属于游戏内的瞬时态
        await page.getByTestId('finish-stage').waitFor({ state: 'visible', timeout: 20_000 })
        // 收星页只报「打对几个字、打错几次」，不给孩子看速度
        const summary = await page.getByTestId('typing-summary').innerText()
        expect(summary).toContain('打对 12 个字')
        expect(summary).toContain('打错 1 次')
        await shot(page, '02-real-done.png')

        // 打字关由电脑判分：收星页不该再要求「讲给家人听」
        expect(await page.getByTestId('epic-tell-hint').innerText()).toContain('自动计入完成')

        await page.getByTestId('finish-stage').click()
        await page.getByTestId('epic-stage-modal').waitFor({ state: 'detached', timeout: 15_000 })

        // 打完就确认，第二关立刻解锁
        await page.getByTestId('stage-type_keys_2').waitFor({ state: 'visible', timeout: 10_000 })
        expect(await page.getByTestId('stage-type_keys_2').isEnabled()).toBe(true)

        // 1-2 一进关先是「听口令找手指」：只报手指名，指法手要先藏起来
        await enterStage(page, 'type_keys_2')
        await page.getByTestId('typing-warmup').waitFor({ state: 'visible', timeout: 8_000 })
        expect(await page.getByTestId('typing-warmup-say').innerText()).toContain('右手')
        expect(await page.getByTestId('typing-hand').count()).toBe(0)
        await shot(page, '13-real-warmup.png')
        // 想不起来可以点「看一眼手指」，指法手才出来
        await page.getByTestId('typing-warmup-peek').click()
        await page.getByTestId('typing-hand').waitFor({ state: 'visible', timeout: 5_000 })
        // 点一下打字区把焦点收回键盘，再按口令
        await page.locator('.typing-board').click()
        await passWarmup(page)

        // 口令过完回到正常打字：第一章每一关都常显指法手
        await page.getByTestId('typing-hand').waitFor({ state: 'visible', timeout: 8_000 })
        await shot(page, '12-real-keys2.png')
        await finishStage(page, 'type_keys_2', 8)
        for (const stageId of ['type_keys_3', 'type_keys_4', 'type_keys_5']) {
          await enterStage(page, stageId)
          await page.getByTestId('typing-hand').waitFor({ state: 'visible', timeout: 8_000 })
          await finishStage(page, stageId, 8)
        }

        // ── 第 2 章 词流关（stream）──
        await enterStage(page, 'type_letters_1')
        expect(await page.locator('.typing-stream').count()).toBe(1)
        const drops = await page.locator('.typing-drop').count()
        expect(drops).toBeGreaterThan(0)
        expect(drops).toBeLessThanOrEqual(5)
        expect(await page.locator('.typing-drop.is-current').count()).toBe(1)
        const shoreWord = (
          (await page.locator('.typing-shore-word').textContent()) ?? ''
        ).replace(/\s+/g, '')
        expect(shoreWord).toBe(itemsOf('type_letters_1')[0])
        // 词与词之间要靠空格断句，键位图上必须有那一条长键
        const spaceKey = page.locator('[data-testid="typing-key-space"]')
        expect(await spaceKey.count()).toBe(1)
        expect(await spaceKey.isVisible()).toBe(true)
        expect(await spaceKey.getAttribute('data-tone')).toBe('thumb')
        // 它得真的落在键位图里，不能被裁在弹窗外
        const spaceBox = await spaceKey.boundingBox()
        const keyboardBox = await page.locator('.typing-keyboard').boundingBox()
        expect(spaceBox && keyboardBox && spaceBox.y + spaceBox.height <= keyboardBox.y + keyboardBox.height + 1).toBe(
          true
        )
        await shot(page, '04-real-stream.png')
        await finishStage(page, 'type_letters_1', 10)

        for (const stageId of [
          'type_letters_2',
          'type_letters_3',
          'type_letters_4',
          'type_letters_5'
        ]) {
          await playTypingStage(page, stageId, 8)
        }

        // ── 第 3 章 声韵双栏（stack + pinyin）──
        for (const stageId of ['type_pinyin_1', 'type_pinyin_2']) {
          await playTypingStage(page, stageId, 8)
        }

        await enterStage(page, 'type_pinyin_3')
        expect(await page.locator('.typing-column.is-initial').innerText()).toContain('声母')
        expect(await page.locator('.typing-column.is-final').innerText()).toContain('韵母')
        expect(await page.locator('.typing-face-char').innerText()).toBe('金')
        expect(await page.locator('.typing-contrast').innerText()).toContain('京')

        // 声母打完，右栏才激活
        await page.keyboard.press('j')
        await page.waitForTimeout(150)
        expect(await page.locator('.typing-column.is-final.is-active').count()).toBe(1)

        await settle(page, 300)
        await shot(page, '03-real-pinyin.png')
        await finishStage(page, 'type_pinyin_3', 6)

        for (const stageId of ['type_pinyin_4', 'type_pinyin_5', 'type_pinyin_6']) {
          await playTypingStage(page, stageId, 8)
        }

        // ── 第 4 章 听音关（call）──
        await enterStage(page, 'type_words_1')
        const firstWord = itemsOf('type_words_1')[0]!
        expect(await page.locator('.typing-slot').count()).toBe(firstWord.length)
        expect(await page.locator('.typing-slot.is-typed').count()).toBe(0)
        expect(await page.getByTestId('typing-speak').count()).toBe(1)
        // 三级提示阶梯常驻可见，到点自己亮
        expect(await page.locator('.typing-ladder-step').count()).toBe(3)
        expect(await page.locator('.typing-ladder-step.is-next').count()).toBe(1)
        expect(await page.locator('.typing-ladder-step.is-on').count()).toBe(0)
        await shot(page, '05-real-call.png')
        await finishStage(page, 'type_words_1', 10)

        for (const stageId of [
          'type_words_2',
          'type_words_3',
          'type_words_4',
          'type_words_5',
          'type_words_6'
        ]) {
          await playTypingStage(page, stageId, 8)
        }

        // ── 第 5 章 成语关（puzzle）──
        await enterStage(page, 'type_idiom_1')
        expect(await page.locator('.typing-idiom').count()).toBe(1)
        expect(await page.locator('.typing-brick').count()).toBe(4)
        expect(await page.locator('.typing-brick.is-lit').count()).toBe(0)
        const firstIdiom = itemsOf('type_idiom_1')[0]!
        await page.keyboard.press(firstIdiom[0]!)
        await page.waitForTimeout(150)
        expect(await page.locator('.typing-brick.is-lit').count()).toBe(1)
        expect(await page.locator('.typing-slot.is-typed').count()).toBe(1)
        await shot(page, '06-real-idiom.png')
        await page.keyboard.type(firstIdiom.slice(1), { delay: 8 })
        await page.keyboard.type(itemsOf('type_idiom_1').slice(1).join(''), { delay: 8 })
        await page.getByTestId('finish-stage').waitFor({ state: 'visible', timeout: 40_000 })
        await page.getByTestId('finish-stage').click()
        await page.getByTestId('epic-stage-modal').waitFor({ state: 'detached', timeout: 15_000 })

        for (const stageId of [
          'type_idiom_2',
          'type_idiom_3',
          'type_idiom_4',
          'type_idiom_5',
          'type_idiom_6'
        ]) {
          await playTypingStage(page, stageId, 6)
        }

        // ── 第 6 章 疑难字工坊（charWorkshop + 拼音打字）──
        await enterStage(page, 'type_chars_1', 'char-workshop')
        expect(await page.locator('.game-workshop').count()).toBe(1)
        expect(await page.getByTestId('ws-count').innerText()).toContain('第 1 / 6 个字')
        expect(await page.getByTestId('ws-cue').innerText()).toContain('jǐ')
        // 放错一块：只记一次错、不换题，也不清零
        const pieceTexts = (await page.locator('.workshop-piece').allInnerTexts()).map((text) =>
          text.trim()
        )
        const wrong = pieceTexts.find((text) => text && text !== '己')
        if (wrong) {
          await page.locator('.workshop-piece', { hasText: wrong }).first().click()
          await page.getByTestId('ws-slot-0').click()
          await page.waitForTimeout(120)
          expect(await page.locator('.workshop-mistake').innerText()).toContain('拼错 1 次')
          expect(await page.getByTestId('ws-count').innerText()).toContain('第 1 / 6 个字')
        }
        await page.locator('.workshop-piece', { hasText: '己' }).first().click()
        await page.getByTestId('ws-slot-0').click()
        await page.getByTestId('ws-result').waitFor({ state: 'visible', timeout: 8_000 })
        expect(await page.getByTestId('ws-char').innerText()).toBe('己')
        expect(await page.getByTestId('ws-pinyin').innerText()).toContain('jǐ')
        await page.waitForTimeout(420)
        await shot(page, '07-real-workshop.png')
        await page.getByTestId('ws-next').click()
        await page.waitForTimeout(250)

        // 剩下的题按答案逐格拼：先选部件，再点空位
        for (const stageId of ['type_chars_1', 'type_chars_2', 'type_chars_3']) {
          const items = workshopItemsOf(stageId)
          if (stageId !== 'type_chars_1') await enterStage(page, stageId, 'char-workshop')
          // 等入场动画走完再点：部件盘刚出来时位置还在动
          await settle(page, 320)
          const startAt = stageId === 'type_chars_1' ? 1 : 0
          for (let itemIndex = startAt; itemIndex < items.length; itemIndex += 1) {
            const parts = items[itemIndex]!.parts
            for (let slot = 0; slot < parts.length; slot += 1) {
              await page.getByTestId(`ws-piece-p${slot}`).click()
              await page.getByTestId(`ws-slot-${slot}`).click()
            }
            await page.getByTestId('ws-result').waitFor({ state: 'visible', timeout: 8_000 })
            await page.getByTestId('ws-next').click()
            await page.waitForTimeout(320)
          }
          const finish = page.getByTestId('finish-stage')
          await finish.waitFor({ state: 'visible', timeout: 20_000 })
          await finish.click()
          await page.getByTestId('epic-stage-modal').waitFor({ state: 'detached', timeout: 15_000 })
        }

        // 工坊关由电脑判分：收星页只报拼了几个字
        for (const stageId of ['type_chars_4', 'type_chars_5']) {
          await playTypingStage(page, stageId, 6)
        }

        // ── 第 7 章 速度环（duet）──
        // 7-1 六十秒：先点「开始跑」计时才走，打够 15 个词就亮
        await enterStage(page, 'type_speed_1', 'duet-game')
        expect(await page.getByTestId('duet-game').getAttribute('data-mode')).toBe('clock')
        expect(await page.getByTestId('duet-count').innerText()).toContain('打对 0 / 15 个词')
        expect(await page.locator('.duet-ring').count()).toBe(1)
        expect(await page.getByTestId('duet-clock').innerText()).toContain('60s')
        await page.getByTestId('duet-start').click()
        await page.waitForTimeout(200)
        await page.keyboard.type(itemsOf('type_speed_1').slice(0, 2).join(''), { delay: 20 })
        await page.waitForTimeout(200)
        await shot(page, '08-real-duet.png')
        await page.keyboard.type(itemsOf('type_speed_1').slice(2, 15).join(''), { delay: 8 })
        await page.getByTestId('finish-stage').waitFor({ state: 'visible', timeout: 30_000 })
        expect(await page.getByTestId('duet-summary').innerText()).toContain('打对 15 个词')
        await page.getByTestId('finish-stage').click()
        await page.getByTestId('epic-stage-modal').waitFor({ state: 'detached', timeout: 15_000 })

        // 7-2 连击二十：不限时，一口气连对 20 个
        await enterStage(page, 'type_speed_2', 'duet-game')
        await page.getByTestId('duet-start').click()
        await page.waitForTimeout(200)
        expect(await page.getByTestId('duet-combo').innerText()).toContain('连击 0 / 20')
        await page.keyboard.type(itemsOf('type_speed_2').join(''), { delay: 6 })
        await page.getByTestId('finish-stage').waitFor({ state: 'visible', timeout: 30_000 })
        const comboSummary = await page.getByTestId('duet-summary').innerText()
        expect(comboSummary).toContain('打对 20 个词')
        expect(comboSummary).toContain('最长连击 20')
        await page.getByTestId('finish-stage').click()
        await page.getByTestId('epic-stage-modal').waitFor({ state: 'detached', timeout: 15_000 })

        // 7-3 一圈无错：30 个词，零错也要能过
        await enterStage(page, 'type_speed_3', 'duet-game')
        await page.getByTestId('duet-start').click()
        await page.waitForTimeout(200)
        await page.keyboard.type(itemsOf('type_speed_3').join(''), { delay: 6 })
        await page.getByTestId('finish-stage').waitFor({ state: 'visible', timeout: 30_000 })
        expect(await page.getByTestId('duet-summary').innerText()).toContain('打对 30 个词')
        await page.getByTestId('finish-stage').click()
        await page.getByTestId('epic-stage-modal').waitFor({ state: 'detached', timeout: 15_000 })

        // 7-4 双人接力：跑到 30 秒会停下来喊换手，等点击才继续
        await enterStage(page, 'type_speed_4', 'duet-game')
        expect(await page.getByTestId('duet-game').getAttribute('data-mode')).toBe('relay')
        await page.getByTestId('duet-start').click()
        await page.waitForTimeout(200)
        await page.keyboard.type(itemsOf('type_speed_4').slice(0, 20).join(''), { delay: 6 })
        await page.getByTestId('duet-swap').waitFor({ state: 'visible', timeout: 45_000 })
        expect(await page.locator('.duet-player').innerText()).toContain('第 2 棒')
        await page.getByTestId('duet-swap').click()
        await page.waitForTimeout(200)
        await page.keyboard.type(itemsOf('type_speed_4').slice(20, 40).join(''), { delay: 6 })
        await page.getByTestId('finish-stage').waitFor({ state: 'visible', timeout: 45_000 })
        const relaySummary = await page.getByTestId('duet-summary').innerText()
        expect(relaySummary).toContain('打对 40 个词')
        expect(relaySummary).toContain('两个人一起跑的')
        await page.getByTestId('finish-stage').click()
        await page.getByTestId('epic-stage-modal').waitFor({ state: 'detached', timeout: 15_000 })

        // ── 第 8 章 一封信（letterWrite）──
        // 8-1 抄短笺：一字不差就自动判过，不点按钮
        const letterCopy = letterOf('type_letter_1').copy ?? ''
        await enterStage(page, 'type_letter_1', 'letter-game')
        expect(await page.getByTestId('letter-count').innerText()).toContain('对上 0 /')
        await page.getByTestId('letter-input').fill(letterCopy)
        await page.getByTestId('finish-stage').waitFor({ state: 'visible', timeout: 20_000 })
        expect(await page.getByTestId('letter-summary').innerText()).toContain('一字不差抄完')
        await page.getByTestId('finish-stage').click()
        await page.getByTestId('epic-stage-modal').waitFor({ state: 'detached', timeout: 15_000 })

        // 8-2 写一句心里话：够 8 个字就能交，不判分
        await enterStage(page, 'type_letter_2', 'letter-game')
        await page.getByTestId('letter-input').fill('今天我最想说的一句话是：我想和你一起去海边。')
        await page.waitForTimeout(150)
        expect(await page.getByTestId('letter-submit').isEnabled()).toBe(true)
        await page.getByTestId('letter-submit').click()
        await page.getByTestId('finish-stage').waitFor({ state: 'visible', timeout: 20_000 })
        await page.getByTestId('finish-stage').click()
        await page.getByTestId('epic-stage-modal').waitFor({ state: 'detached', timeout: 15_000 })

        // 8-3 装信封：换纸、盖邮票、存成作品
        await enterStage(page, 'type_letter_3', 'letter-game')
        await page.getByTestId('letter-paper-night').click()
        await page.locator('.letter-stamp').first().click()
        expect(await page.getByTestId('letter-save').isEnabled()).toBe(true)
        await page.waitForTimeout(2400)
        await shot(page, '09-real-letter.png')
        await page.getByTestId('letter-save').click()
        await page.getByTestId('finish-stage').waitFor({ state: 'visible', timeout: 40_000 })
        expect(await page.getByTestId('letter-summary').innerText()).toContain('我的作品')
        await page.getByTestId('finish-stage').click()
        await page.getByTestId('epic-stage-modal').waitFor({ state: 'detached', timeout: 15_000 })

        // ── 支线 星球漫游（主线打满 39 关后浮现，五关都是选做）──
        // 支-1 键盘考古：读一句小史，把里面的词打出来
        await enterStage(page, 'type_side_1', 'typing-game')
        await page.keyboard.type(itemsOf('type_side_1').join(''), { delay: 6 })
        await page.getByTestId('finish-stage').waitFor({ state: 'visible', timeout: 20_000 })
        await page.getByTestId('finish-stage').click()
        await page.getByTestId('epic-stage-modal').waitFor({ state: 'detached', timeout: 15_000 })

        // 支-2 闭眼挑战：键位图和指法手都不在
        await enterStage(page, 'type_side_2', 'typing-game')
        expect(await page.locator('.typing-keyboard').count()).toBe(0)
        expect(await page.getByTestId('typing-hand').count()).toBe(0)
        await page.keyboard.type(itemsOf('type_side_2').join(''), { delay: 6 })
        await page.getByTestId('finish-stage').waitFor({ state: 'visible', timeout: 20_000 })
        await page.getByTestId('finish-stage').click()
        await page.getByTestId('epic-stage-modal').waitFor({ state: 'detached', timeout: 15_000 })

        // 支-3 给爸妈出题：勾六个词，再把键盘交出去
        await enterStage(page, 'type_side_3', 'pass-game')
        const pool = itemsOf('type_side_3')
        for (let index = 0; index < 6; index += 1) {
          await page.getByTestId(`pass-chip-${index}`).click()
        }
        expect(await page.getByTestId('pass-need').innerText()).toContain('6 / 6')
        await page.getByTestId('pass-go').click()
        await page.getByTestId('pass-run').waitFor({ state: 'visible', timeout: 15_000 })
        await page.locator('.pass-run').click()
        await page.waitForTimeout(200)
        expect(await page.getByTestId('pass-count').innerText()).toContain('1 / 6')
        await page.waitForTimeout(2200)
        await shot(page, '10-real-pass.png')
        await page.keyboard.type(pool.slice(0, 6).join(''), { delay: 18 })
        await page.getByTestId('finish-stage').waitFor({ state: 'visible', timeout: 20_000 })
        await page.getByTestId('finish-stage').click()
        await page.getByTestId('epic-stage-modal').waitFor({ state: 'detached', timeout: 15_000 })

        // 支-4 慢就是快：先故意按错一个键，整关退回开头，再一把过
        await enterStage(page, 'type_side_4', 'typing-game')
        const strictItems = itemsOf('type_side_4')
        await page.keyboard.type(strictItems[0]!.slice(0, 1), { delay: 6 })
        await page.keyboard.press('z')
        await page.waitForTimeout(200)
        expect(await page.getByTestId('typing-restarts').innerText()).toContain('重来 1 次')
        expect(await page.getByTestId('typing-count').innerText()).toContain('0 /')
        await page.keyboard.type(strictItems.join(''), { delay: 6 })
        await page.getByTestId('finish-stage').waitFor({ state: 'visible', timeout: 20_000 })
        await page.getByTestId('finish-stage').click()
        await page.getByTestId('epic-stage-modal').waitFor({ state: 'detached', timeout: 15_000 })

        // 支-5 一封长信：一百来字，一字不差自动交卷
        await enterStage(page, 'type_side_5', 'letter-game')
        await page.getByTestId('letter-input').fill(letterOf('type_side_5').copy ?? '')
        await page.getByTestId('finish-stage').waitFor({ state: 'visible', timeout: 30_000 })
        await page.getByTestId('finish-stage').click()
        await page.getByTestId('epic-stage-modal').waitFor({ state: 'detached', timeout: 15_000 })

        // 支-6 错字回访：题是刚才真按错过的键，每个键打两遍
        await enterStage(page, 'type_side_6', 'revisit-game')
        await page.locator('.revisit-board').click()
        expect(await page.getByTestId('revisit-note').innerText()).toContain('按错过')
        await page.waitForTimeout(2400)
        await shot(page, '11-real-revisit.png')
        for (let step = 0; step < 16; step += 1) {
          const key = (await page.getByTestId('revisit-key').innerText()).trim()
          await page.keyboard.press(key)
          await page.waitForTimeout(40)
        }
        await page.getByTestId('finish-stage').waitFor({ state: 'visible', timeout: 20_000 })
        await page.getByTestId('finish-stage').click()
        await page.getByTestId('epic-stage-modal').waitFor({ state: 'detached', timeout: 15_000 })

        // 回到关卡列表：只有「装信封」停在待家人确认（要看成品），其余全亮
        const played = [
          'type_keys_1',
          'type_keys_2',
          'type_keys_3',
          'type_keys_4',
          'type_keys_5',
          'type_letters_1',
          'type_letters_2',
          'type_letters_3',
          'type_letters_4',
          'type_letters_5',
          'type_pinyin_1',
          'type_pinyin_2',
          'type_pinyin_3',
          'type_pinyin_4',
          'type_pinyin_5',
          'type_pinyin_6',
          'type_words_1',
          'type_words_2',
          'type_words_3',
          'type_words_4',
          'type_words_5',
          'type_words_6',
          'type_idiom_1',
          'type_idiom_2',
          'type_idiom_3',
          'type_idiom_4',
          'type_idiom_5',
          'type_idiom_6',
          'type_chars_1',
          'type_chars_2',
          'type_chars_3',
          'type_chars_4',
          'type_chars_5',
          'type_speed_1',
          'type_speed_2',
          'type_speed_3',
          'type_speed_4',
          'type_letter_1',
          'type_letter_2',
          'type_side_1',
          'type_side_2',
          'type_side_3',
          'type_side_4',
          'type_side_5',
          'type_side_6'
        ]
        for (const stageId of played) {
          const card = page.getByTestId(`stage-${stageId}`)
          expect(await card.getAttribute('class')).toContain('is-done')
        }
        // 装信封交了作品，但成品要家长看一眼：只允许这一关停在待确认
        expect(await page.getByText('待家人确认').count()).toBe(1)
        expect(await page.getByTestId('stage-type_letter_3').getAttribute('class')).not.toContain(
          'is-done'
        )

        await settle(page, 500)
        await closeApp(app)
      } finally {
        await cleanup(dir)
      }
    },
    // 一条用例串完 19 个关卡：本机单跑约 6.5 分钟，机器忙时会到 8 分钟以上
    720_000
  )
})
