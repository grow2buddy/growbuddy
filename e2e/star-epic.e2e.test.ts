import { resolve } from 'path'
import { describe, expect, it } from 'vitest'
import type { Page } from 'playwright-core'
import type { EpicStage } from '@shared/epic'
import { starPack } from '@renderer/lib/epics/packs/star'
import {
  cleanup,
  closeApp,
  dismissCelebration,
  launchOrSkip,
  loadFixture,
  makeUserDataDir,
  seedJson,
  settle,
  todayKey,
  waitForHome
} from './helpers'

const WORK_IMAGE = resolve(process.cwd(), 'e2e', 'fixtures', 'growth', 'award.jpg')

/** 预置星空史诗：全部关卡已完成，这样才能逐关打开 UI 检查 */
function seedStarEpic(base: Record<string, any>): Record<string, any> {
  const now = new Date().toISOString()
  return {
    ...base,
    epicEnrollments: [
      {
        id: 'epic-e2e-star',
        childId: 'c1',
        epicId: 'star',
        stageBand: 'upper',
        startedAt: now,
        completedAt: now,
        titles: starPack.titles.map((title) => title.id),
        collectibles: (starPack.collectibles ?? []).map((item) => item.id)
      }
    ],
    epicStageRecords: starPack.stages.map((stage) => ({
      id: `epicrec-e2e-${stage.id}`,
      childId: 'c1',
      epicId: 'star',
      stageId: stage.id,
      stageTitle: stage.title,
      stageEmoji: stage.emoji,
      date: todayKey(),
      at: now,
      by: 'child',
      play: {
        template: stage.game.template,
        attempts: 1,
        durationMs: 1000,
        stats: {}
      }
    }))
  }
}

async function openStarEpic(page: Page): Promise<void> {
  await page.getByTestId('tab-epics').click()
  // 史诗页首屏要拉整套关卡与插图，25 个 e2e 文件并发时会被挤到 40 秒以上；
  // 除了放宽等待，还补一次重试：卡包没点进去（页面还在包列表）时再点一次。
  const stage = page.getByTestId('stage-star_solar_1')
  let lastError: unknown = null
  for (let attempt = 0; attempt < 3; attempt += 1) {
    await page.getByTestId('epic-pack-star').click({ timeout: 120_000 })
    try {
      await stage.waitFor({ state: 'visible', timeout: 90_000 })
      return
    } catch (error) {
      lastError = error
    }
  }
  throw lastError instanceof Error ? lastError : new Error('星空史诗首屏没有加载出来')
}

/** 设置 range 值，走原生 setter 触发 React 的 onChange */
async function setRange(page: Page, testId: string, value: number): Promise<void> {
  await page.getByTestId(testId).evaluate((element, next) => {
    const input = element as HTMLInputElement
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set
    setter?.call(input, String(next))
    input.dispatchEvent(new Event('input', { bubbles: true }))
    input.dispatchEvent(new Event('change', { bubbles: true }))
  }, value)
}

function middle(target: [number, number]): number {
  return Math.round((target[0] + target[1]) / 2)
}

async function drawOnCanvas(page: Page, strokes: number): Promise<void> {
  const canvas = page.getByTestId('art-canvas')
  await canvas.scrollIntoViewIfNeeded()
  const box = await canvas.boundingBox()
  if (!box) throw new Error('画布不可见')
  const usableWidth = Math.max(40, box.width - 80)
  const usableHeight = Math.max(40, box.height - 80)
  for (let index = 0; index < strokes; index += 1) {
    const x = box.x + 40 + ((index * 43) % usableWidth)
    const y = box.y + 40 + ((index * 59) % usableHeight)
    await page.mouse.move(x, y)
    await page.mouse.down()
    await page.mouse.move(x + 14, y + 9, { steps: 2 })
    await page.mouse.up()
  }
  await page.waitForFunction(() => {
    const button = document.querySelector('[data-testid="art-save"]') as HTMLButtonElement | null
    return Boolean(button && !button.disabled)
  })
  await page.getByTestId('art-save').click()
}

/** 按关卡配置真正把这一关玩到结算页 */
async function playStage(page: Page, stage: EpicStage): Promise<void> {
  const data = stage.game.data
  switch (stage.game.template) {
    case 'sortLine': {
      const cards = data.cards ?? []
      for (let index = 0; index < cards.length; index += 1) {
        await page.getByTestId(`sort-card-${cards[index].id}`).click()
        await page.getByTestId(`sort-slot-${index}`).click()
      }
      break
    }
    case 'matchScene': {
      for (const pair of data.pairs ?? []) {
        await page.getByTestId(`left-${pair.left}`).click()
        await page.getByTestId(`right-${pair.right}`).click()
      }
      break
    }
    case 'simulate': {
      for (const control of data.controls ?? []) {
        const range = data.target?.[control.id]
        if (range) await setRange(page, `sim-${control.id}`, middle(range))
      }
      break
    }
    case 'flowWire': {
      for (const starId of data.starMap?.order ?? []) {
        await page.getByTestId(`star-point-${starId}`).click()
      }
      break
    }
    case 'findHidden': {
      for (const spot of data.hotspots ?? []) {
        await page.getByTestId(`hotspot-${spot.id}`).click()
      }
      break
    }
    case 'assemble':
    case 'buildMap': {
      const prefix = stage.game.template === 'assemble' ? '' : 'build-'
      for (const slot of data.slots ?? []) {
        if (!slot.accept) continue
        await page.getByTestId(`${prefix}piece-${slot.accept}`).click()
        await page.getByTestId(`${prefix}${stage.game.template === 'assemble' ? 'slot' : 'cell'}-${slot.id}`).click()
      }
      if (data.launchWindow) {
        await page.getByTestId('launch-window').waitFor({ state: 'visible', timeout: 10_000 })
        await setRange(page, 'launch-window', middle(data.launchWindow.target))
      }
      break
    }
    case 'puzzleArt': {
      await drawOnCanvas(page, Number(data.minStrokes ?? 8) + 1)
      break
    }
    case 'story': {
      const total = (data.scenes ?? []).reduce((sum, scene) => sum + scene.lines.length, 0)
      for (let index = 0; index < total; index += 1) {
        await page.getByTestId('story-next').click()
      }
      break
    }
    default:
      break
  }

  await page.getByTestId('epic-done').waitFor({ state: 'visible', timeout: 25_000 })

  // 作品关必须真的有一张作品：拼贴关已自动保存，其他关补传一张照片
  if (stage.verify === 'gameWork' && stage.game.template !== 'puzzleArt') {
    expect(await page.getByTestId('finish-stage').isEnabled()).toBe(false)
    await page.getByTestId('epic-work-upload').setInputFiles(WORK_IMAGE)
  }
  if (stage.verify === 'gameWork') {
    await page.locator('.epic-work-preview img').waitFor({ state: 'visible', timeout: 30_000 })
  }

  expect(await page.getByTestId('finish-stage').isEnabled()).toBe(true)
  await page.getByTestId('finish-stage').click()
  await page.getByTestId('epic-stage-modal').waitFor({ state: 'detached', timeout: 15_000 })
  await settle(page, 250)
  await dismissCelebration(page)
}

async function openAndPlay(page: Page, stageId: string): Promise<void> {
  const stage = starPack.stages.find((item) => item.id === stageId)
  if (!stage) throw new Error(`找不到关卡 ${stageId}`)
  await page.getByTestId(`stage-${stage.id}`).click()
  await page.getByTestId('epic-intro').waitFor({ state: 'visible', timeout: 10_000 })

  // 弹层必须完整落在视口内，且不能出现横向滚动
  const viewport = page.viewportSize() ?? { width: 1280, height: 800 }
  const panel = page.locator('.epic-stage-panel')
  const box = await panel.boundingBox()
  expect(box).toBeTruthy()
  expect(box!.x).toBeGreaterThanOrEqual(-1)
  expect(box!.y).toBeGreaterThanOrEqual(-1)
  expect(box!.x + box!.width).toBeLessThanOrEqual(viewport.width + 2)
  expect(box!.y + box!.height).toBeLessThanOrEqual(viewport.height + 2)
  expect(await panel.evaluate((element) => element.scrollWidth - element.clientWidth)).toBeLessThanOrEqual(2)

  await page.getByTestId('start-stage').click()
  await page.locator('.epic-play .game').first().waitFor({ state: 'visible', timeout: 10_000 })
  expect(await page.locator('.game-unsupported').count()).toBe(0)
  await playStage(page, stage)
}

const CHAPTER_NAMES = new Map(starPack.chapters.map((chapter) => [chapter.id, chapter.title]))

describe('史诗 02 · 星空探索逐关 UI', () => {
  for (const stage of starPack.stages) {
    const chapter = CHAPTER_NAMES.get(stage.chapterId) ?? stage.chapterId
    it(`逐关可玩且布局合理 · ${chapter} · ${stage.title}`, async () => {
      const dir = await makeUserDataDir()
      await seedJson(dir, seedStarEpic(await loadFixture()))
      const { app, page } = await launchOrSkip(dir, `星空探索-${stage.id}`)

      try {
        await waitForHome(page)
        await openStarEpic(page)
        await openAndPlay(page, stage.id)
        // 关掉后回到地图，关卡卡片仍在
        await page.getByTestId(`stage-${stage.id}`).waitFor({ state: 'visible', timeout: 10_000 })
      } finally {
        await closeApp(app)
        await cleanup(dir)
      }
    })
  }
})
