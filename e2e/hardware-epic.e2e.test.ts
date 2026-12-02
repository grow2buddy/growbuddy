import { readFile } from 'fs/promises'
import { join, resolve } from 'path'
import { describe, expect, it } from 'vitest'
import type { Page } from 'playwright-core'
import type { EpicStage, EpicStageRecord } from '@shared/epic'
import type { Recording } from '@shared/types'
import { hardwarePack } from '@renderer/lib/epics/packs/hardware'
import { hardwareMainStages } from '@renderer/lib/hardware/progress'
import {
  cleanup,
  closeApp,
  countTable,
  dismissCelebration,
  enterPin,
  launchOrSkip,
  loadFixture,
  makeUserDataDir,
  readDbRows,
  seedJson,
  settle,
  todayKey,
  waitForHome
} from './helpers'

const PHOTO = resolve(process.cwd(), 'e2e/fixtures/growth/health.jpg')

function stageOf(id: string): EpicStage {
  const stage = hardwarePack.stages.find((item) => item.id === id)
  if (!stage?.hardware) throw new Error(`硬件测试缺少关卡 ${id}`)
  return stage
}

function recordingOf(stage: EpicStage): Recording {
  return {
    id: `rec_${stage.id}`,
    childId: 'c1',
    kind: 'epic',
    epicId: hardwarePack.id,
    stageId: stage.id,
    title: `软件流程证据 · ${stage.title}`,
    path: `rec_${stage.id}.mp4`,
    thumb: `rec_${stage.id}.jpg`,
    durationSec: 8,
    size: 1024,
    mime: 'video/mp4',
    date: todayKey(),
    at: new Date().toISOString(),
    by: 'child',
    shared: false
  }
}

function confirmedRecord(stage: EpicStage, index: number): EpicStageRecord {
  const at = new Date(Date.now() - (index + 1) * 60_000).toISOString()
  return {
    id: `seed_${stage.id}`,
    childId: 'c1',
    epicId: hardwarePack.id,
    stageId: stage.id,
    stageTitle: stage.title,
    stageEmoji: stage.emoji,
    date: todayKey(),
    at,
    by: 'parent',
    play: {
      template: 'story',
      attempts: 1,
      durationMs: 1000,
      stats: { completedSteps: stage.hardware?.steps.length ?? 0 }
    },
    work: { note: 'E2E 预置的软件进度，不代表实机搭建、器件兼容或家庭验收。' },
    tell: { requestedAt: at, confirmedAt: at },
    assist: 'hint',
    hw: { noHardware: true }
  }
}

async function baseFixture(stagesWithVideo: EpicStage[] = []): Promise<Record<string, any>> {
  const data = await loadFixture()
  data.recordings = stagesWithVideo.map(recordingOf)
  data.epicEnrollments = []
  data.epicStageRecords = []
  data.hardwareDrafts = []
  data.hardwareEvents = []
  data.hardwareAiUsage = { date: '', count: 0 }
  data.hardwareAiAudit = []
  return data
}

async function openWorkshop(page: Page): Promise<void> {
  await page.getByTestId('tab-epics').click()
  await page.getByTestId(`epic-pack-${hardwarePack.id}`).click()
  await page.getByTestId('hardware-workshop').waitFor({ state: 'visible', timeout: 15_000 })
}

async function ensureStepsOpen(page: Page): Promise<void> {
  const list = page.locator('.hw-step-list')
  if (!(await list.isVisible().catch(() => false))) {
    await page.locator('summary').filter({ hasText: '步骤' }).first().click()
  }
  await list.waitFor({ state: 'visible', timeout: 10_000 })
}

async function openStage(page: Page, stage: EpicStage, noHardware = false): Promise<void> {
  await page.getByTestId(`stage-${stage.id}`).click()
  await page.getByTestId('hardware-stage-modal').waitFor({ state: 'visible', timeout: 10_000 })
  if (noHardware) {
    await page.getByRole('button', { name: /没有硬件，做学习演示/ }).click()
    await page.getByTestId('hardware-no-hardware').waitFor({ state: 'visible' })
  }
  const safety = page.getByTestId('hardware-safety-confirm')
  if (!(await safety.isChecked())) await safety.check()
  const parent = page.getByTestId('hardware-parent-confirm')
  if ((await parent.count()) > 0 && !(await parent.isChecked())) await parent.check()
  await page.getByTestId('hardware-start').click()
  await ensureStepsOpen(page)
}

async function fillEvidence(page: Page, stage: EpicStage, note: string): Promise<void> {
  const tutorial = stage.hardware!
  await ensureStepsOpen(page)
  for (let index = 0; index < tutorial.steps.length; index += 1) {
    const checkbox = page.getByTestId(`hardware-step-${index + 1}`)
    if (!(await checkbox.isChecked())) await checkbox.check()
  }

  for (let index = 0; index < tutorial.evidence.photos; index += 1) {
    await page.getByTestId('hardware-evidence-upload').setInputFiles(PHOTO)
    await page.locator('.hw-evidence-images figure').nth(index).waitFor({ state: 'visible', timeout: 15_000 })
  }

  if (tutorial.evidence.video) {
    const video = page.locator(`input[name="hw-video-${stage.id}"]`).first()
    await video.waitFor({ state: 'visible', timeout: 10_000 })
    if (!(await video.isChecked())) await video.check()
  }

  await page.getByRole('button', { name: '＋ 添加读数' }).click()
  await page.getByLabel('数值 1 名称').fill('软件流程读数')
  await page.getByLabel('数值 1 读数').fill('42')
  await page.getByLabel('数值 1 单位').fill('unit')
  await page.getByTestId('hardware-note').fill(note)
}

async function submitStage(page: Page): Promise<void> {
  const submit = page.getByTestId('hardware-submit')
  expect(await submit.isEnabled()).toBe(true)
  await submit.click()
  await page.getByTestId('hardware-submitted').waitFor({ state: 'visible', timeout: 10_000 })
  await page.getByRole('button', { name: '回到工坊' }).click()
  await page.getByTestId('hardware-stage-modal').waitFor({ state: 'detached' })
}

async function confirmNextInParentPanel(page: Page): Promise<void> {
  await page.keyboard.press('Control+Shift+P')
  await page.locator('.pin-panel').waitFor({ state: 'visible', timeout: 15_000 })
  await enterPin(page, '1234')
  await page.getByTestId('parent-panel').waitFor({ state: 'visible', timeout: 15_000 })
  const task = page.getByTestId('epic-tell')
  await task.waitFor({ state: 'visible', timeout: 15_000 })
  await task.getByTestId('tell-confirm').first().click()
  await settle(page, 400)
  await dismissCelebration(page)
  await page.getByRole('button', { name: '返回孩子界面' }).click()
  await page.getByTestId('parent-panel').waitFor({ state: 'detached', timeout: 15_000 })
}

function titleChip(page: Page, name: string) {
  return page.locator('.hw-title-row [data-testid^="title-"]').filter({ hasText: name })
}

describe('史诗 07 · 智能硬件', () => {
  it('无学段开营，L01 草稿续做、离线固件、证据与家人点亮形成闭环', async () => {
    const dir = await makeUserDataDir()
    const first = stageOf('hw_light_1')
    const data = await baseFixture([first])
    await seedJson(dir, data)
    const launched = await launchOrSkip(dir, '智能硬件 L01')

    try {
      const { app, page } = launched
      await waitForHome(page)
      await openWorkshop(page)
      expect(await page.locator('[data-testid^="band-"]').count()).toBe(0)
      await page.getByTestId('start-epic').click()
      expect(await page.getByTestId(`stage-${first.id}`).isEnabled()).toBe(true)
      expect(await page.getByTestId('stage-hw_light_2').isDisabled()).toBe(true)

      await openStage(page, first)
      await page.getByTestId('hardware-step-1').check()
      await page.getByTestId('hardware-note').fill('这是尚未提交的续做草稿')
      await settle(page, 400)
      await page.getByRole('button', { name: '退出硬件教程' }).click()

      await openStage(page, first)
      expect(await page.getByTestId('hardware-step-1').isChecked()).toBe(true)
      expect(await page.getByTestId('hardware-note').inputValue()).toBe('这是尚未提交的续做草稿')

      await page.locator('summary').filter({ hasText: '完整代码' }).click()
      await page.getByTestId('hardware-code').waitFor({ state: 'visible', timeout: 10_000 })
      expect(await page.getByTestId('hardware-code').innerText()).toContain('from machine import')

      await fillEvidence(page, first, '我核对了断电接线、限流电阻和旋钮读数。')
      await submitStage(page)
      expect(await page.getByTestId(`stage-${first.id}`).getAttribute('class')).toContain('is-pending')
      expect(await page.getByTestId(`stage-${first.id}`).getAttribute('class')).not.toContain('is-done')
      expect(await page.getByTestId('stage-hw_light_2').isDisabled()).toBe(true)

      await confirmNextInParentPanel(page)
      expect(await page.getByTestId(`stage-${first.id}`).getAttribute('class')).toContain('is-done')
      expect(await page.getByTestId('stage-hw_light_2').isEnabled()).toBe(true)
      expect(await titleChip(page, '点灯人').getAttribute('class')).toContain('is-unlocked')

      await settle(page)
      await closeApp(app)

      expect(countTable(dir, 'epic_stage_records')).toBe(1)
      expect(countTable(dir, 'hw_drafts')).toBe(0)
      const record = readDbRows<{ play: string; work: string }>(
        dir,
        'SELECT "play", "work" FROM "epic_stage_records" WHERE "stageId" = ?',
        [first.id]
      )[0]
      expect(JSON.parse(record.play)).toMatchObject({ __assist: 'hint', __hw: { noHardware: false } })
      expect(JSON.parse(record.work)).toMatchObject({
        note: '我核对了断电接线、限流电阻和旋钮读数。',
        videoId: `rec_${first.id}`,
        data: [{ label: '软件流程读数', value: 42, unit: 'unit' }]
      })
      const awards = readDbRows<{ total: number }>(
        dir,
        'SELECT COUNT(*) AS total FROM "awards" WHERE "ruleId" LIKE ?',
        [`epic:${hardwarePack.id}:%`]
      )[0]
      expect(awards.total).toBe(1)
      const enrollment = readDbRows<{ titles: string }>(
        dir,
        'SELECT "titles" FROM "epic_enrollments" WHERE "epicId" = ?',
        [hardwarePack.id]
      )[0]
      const lightTitle = hardwarePack.titles.find((item) => item.name === '点灯人')
      expect(lightTitle).toBeTruthy()
      expect(enrollment.titles).toContain(lightTitle!.id)
    } finally {
      await cleanup(dir)
    }
  })

  it('无硬件路线明确标为图纸作品，且不计入独立发明家', async () => {
    const dir = await makeUserDataDir()
    const first = stageOf('hw_light_1')
    const data = await baseFixture([first])
    await seedJson(dir, data)
    const launched = await launchOrSkip(dir, '智能硬件无硬件路线')

    try {
      const { app, page } = launched
      await waitForHome(page)
      await openWorkshop(page)
      await page.getByTestId('start-epic').click()
      await page.getByTestId(`stage-${first.id}`).click()
      await page.getByTestId('hardware-stage-modal').waitFor({ state: 'visible' })
      await page.getByRole('button', { name: /没有硬件，做学习演示/ }).click()
      await page.getByRole('radio', { name: /独立/ }).check()
      await page.getByTestId('hardware-safety-confirm').check()
      await page.getByTestId('hardware-start').click()
      expect(await page.getByTestId('hardware-no-hardware').innerText()).toContain('不会伪造')

      await fillEvidence(page, first, '这是手绘接线图与学习演示，没有宣称真实装置运行。')
      await submitStage(page)
      await confirmNextInParentPanel(page)
      expect(await titleChip(page, '独立发明家').innerText()).toContain('0/10')
      expect(await page.getByTestId('hardware-work-wall').innerText()).toContain('学习演示 / 图纸作品')

      await settle(page)
      await closeApp(app)
      const record = readDbRows<{ play: string }>(
        dir,
        'SELECT "play" FROM "epic_stage_records" WHERE "stageId" = ?',
        [first.id]
      )[0]
      expect(JSON.parse(record.play)).toMatchObject({ __assist: 'independent', __hw: { noHardware: true } })
    } finally {
      await cleanup(dir)
    }
  })

  it('预置确认进度后覆盖 AI 离线降级、B 轨道导出与最终发布会', async () => {
    const dir = await makeUserDataDir()
    const ai = stageOf('hw_ai_1')
    const oshw = stageOf('hw_oshw_1')
    const finale = stageOf('hw_fusion_2')
    const seeded = hardwareMainStages(hardwarePack).filter((stage) => ![ai.id, finale.id].includes(stage.id))
    const data = await baseFixture([ai, oshw, finale])
    data.epicEnrollments = [{
      id: 'enroll_hardware_e2e',
      childId: 'c1',
      epicId: hardwarePack.id,
      stageBand: 'lower',
      startedAt: new Date().toISOString(),
      titles: [],
      collectibles: []
    }]
    data.epicStageRecords = seeded.map(confirmedRecord)
    await seedJson(dir, data)
    const launched = await launchOrSkip(dir, '智能硬件 AI 与发布会')

    try {
      const { app, page } = launched
      await waitForHome(page)
      await openWorkshop(page)
      expect(await page.getByTestId(`stage-${ai.id}`).isEnabled()).toBe(true)
      expect(await page.getByTestId(`stage-${finale.id}`).isDisabled()).toBe(true)

      await openStage(page, ai)
      const card = page.locator('.hw-ai-card')
      await card.locator('textarea').fill('把灯光调成暖色，只生成建议，不执行设备动作')
      await card.getByRole('button', { name: '生成建议卡' }).click()
      await card.locator('.hw-ai-result').waitFor({ state: 'visible', timeout: 20_000 })
      expect(await card.locator('.hw-ai-result').innerText()).toContain('离线')
      expect(await card.locator('.hw-action-success').count()).toBe(0)
      await fillEvidence(page, ai, '我检查了 AI 离线建议，没有自动执行任何真实设备动作。')
      await submitStage(page)
      await confirmNextInParentPanel(page)
      expect(await page.getByTestId(`stage-${finale.id}`).isEnabled()).toBe(true)

      await openStage(page, oshw)
      await page.locator('summary').filter({ hasText: '开源工程' }).click()
      expect(await page.locator('.hw-publish-checklist input').count()).toBe(10)
      const bomPath = join(dir, 'BOM.csv')
      // Playwright Electron 不转发 Page.download；在主进程观察真实 Electron 下载并落盘。
      const downloadEvent = app.evaluate(({ session }, savePath) => new Promise<void>((resolveDownload, rejectDownload) => {
        const timer = setTimeout(() => rejectDownload(new Error('等待 Electron will-download 超时')), 15_000)
        session.defaultSession.once('will-download', (_event, item) => {
          item.setSavePath(savePath)
          item.once('done', (_doneEvent, state) => {
            clearTimeout(timer)
            if (state === 'completed') resolveDownload()
            else rejectDownload(new Error(`Electron 下载未完成：${state}`))
          })
        })
      }), bomPath)
      await page.getByRole('button', { name: '导出 BOM CSV' }).click()
      await downloadEvent
      const bom = await readFile(bomPath, 'utf8')
      expect(bom).toContain('器件ID')
      expect(bom).toContain('ESP32')
      await page.getByRole('button', { name: '退出硬件教程' }).click()

      await openStage(page, finale)
      await fillEvidence(page, finale, '发布会讲解包含软件流程证据；预置记录不冒充 23 次实机搭建。')
      await submitStage(page)
      await confirmNextInParentPanel(page)
      expect(await page.getByTestId('hardware-main-progress').innerText()).toContain('24 / 24')
      expect(await titleChip(page, '工坊主理人').getAttribute('class')).toContain('is-unlocked')

      await settle(page)
      await closeApp(app)
      const enrollment = readDbRows<{ completedAt: string | null; titles: string }>(
        dir,
        'SELECT "completedAt", "titles" FROM "epic_enrollments" WHERE "epicId" = ?',
        [hardwarePack.id]
      )[0]
      expect(enrollment.completedAt).toBeTruthy()
      const ownerTitle = hardwarePack.titles.find((item) => item.name === '工坊主理人')
      expect(ownerTitle).toBeTruthy()
      expect(enrollment.titles).toContain(ownerTitle!.id)
    } finally {
      await cleanup(dir)
    }
  })
})
