import { describe, expect, it } from 'vitest'
import {
  cleanup,
  closeApp,
  countTable,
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
import type { Page } from 'playwright-core'

async function startWithAssistantFixture(label: string) {
  const dir = await makeUserDataDir()
  const data = await loadFixture()
  data.schemaVersion = 15
  data.memories = []
  data.assistantTasks = []
  data.taskRuns = []
  data.insights = []
  data.settings.assistant = {
    enabled: true,
    reminders: [
      {
        id: 'rem_d',
        title: '吃维生素 D',
        emoji: '💊',
        childId: null,
        times: ['19:00'],
        weekdays: null,
        channel: 'system',
        enabled: true,
        createdAt: '2026-11-01T00:00:00.000Z'
      },
      {
        id: 'rem_e',
        title: '护眼休息',
        emoji: '👀',
        childId: 'c1',
        times: ['20:30'],
        weekdays: null,
        channel: 'both',
        enabled: true,
        createdAt: '2026-11-01T00:00:00.000Z'
      }
    ],
    digestTime: '20:30',
    weeklyDigestDay: 0,
    autoWorkReview: false,
    allowImageToCloud: false,
    reminderFires: {},
    lastDigestDate: '',
    lastWeeklyDigest: '',
    chatMessages: []
  }
  data.settings.ai = {
    enabled: false,
    activeProviderId: '',
    model: '',
    visionModel: '',
    temperature: 0.4,
    maxTokens: 1200
  }
  await seedJson(dir, data)
  const launched = await launchOrSkip(dir, label)
  return { dir, launched }
}

async function openParentPanel(page: Page): Promise<void> {
  await page.keyboard.press('Control+Shift+P')
  await page.locator('.pin-panel').waitFor({ state: 'visible', timeout: 15_000 })
  await enterPin(page, '1234')
  await page.getByTestId('parent-panel').waitFor({ state: 'visible', timeout: 15_000 })
}

async function gotoAssistant(page: Page): Promise<void> {
  const panel = page.getByTestId('parent-panel')
  await panel.waitFor({ state: 'visible', timeout: 15_000 })
  // parent-panel 内 panel-tabs 下的「小芽助手」tab
  await panel.locator('.panel-tabs .panel-tab').filter({ hasText: /小芽助手/ }).click()
  await panel.locator('.assistant-panel').waitFor({ state: 'visible', timeout: 15_000 })
}

/** 只在小芽助手面板内匹配子标签按钮，避开首页的同名 task 按钮 */
async function gotoSubtab(page: Page, label: string): Promise<void> {
  const subtab = page
    .locator('.assistant-panel .assistant-subtabs button')
    .filter({ hasText: label })
    .first()
  await subtab.click()
  await page.waitForTimeout(300)
}

describe('小芽助手端到端', () => {
  it('页面骨架：八个子标签可切换，预置提醒与记忆空态可见', async () => {
    const { dir, launched } = await startWithAssistantFixture('骨架')
    try {
      const { app, page } = launched
      await waitForHome(page)
      await openParentPanel(page)
      await gotoAssistant(page)

      expect(await page.locator('.assistant-panel .panel-section-head h3').innerText()).toBe(
        '小芽助手'
      )
      // 默认进入对话页；AI 未配置时给出引导
      await page.getByText('和小芽聊聊').waitFor({ state: 'visible', timeout: 15_000 })
      await page.getByText('小芽还没启用或还没配置模型。').waitFor({ state: 'visible', timeout: 15_000 })

      await gotoSubtab(page, '概览')
      await page.getByText('AI 状态').waitFor({ state: 'visible', timeout: 15_000 })
      await page.getByText('吃维生素 D').waitFor({ state: 'visible', timeout: 15_000 })
      await page.getByText('护眼休息').waitFor({ state: 'visible', timeout: 15_000 })

      const subtabs = ['对话', '概览', '模型', '提醒', '任务', '记忆', '洞察', '摄像头']
      for (const label of subtabs) {
        await gotoSubtab(page, label)
        await page.locator('.assistant-panel').waitFor({ state: 'visible', timeout: 10_000 })
      }

      await closeApp(app)
    } finally {
      await cleanup(dir)
    }
  })

  it('记忆：手动新增 → 置顶 → 编辑 → 归档，全部落库', async () => {
    const { dir, launched } = await startWithAssistantFixture('记忆')
    try {
      const { app, page } = launched
      await waitForHome(page)
      await openParentPanel(page)
      await gotoAssistant(page)
      await gotoSubtab(page, '记忆')

      // 打开添加弹窗
      await page.locator('.assistant-actions button').filter({ hasText: '添加记忆' }).click()
      await page
        .locator('.assistant-panel .assistant-card h4')
        .filter({ hasText: /添加记忆|编辑记忆/ })
        .waitFor({ state: 'visible', timeout: 10_000 })
      await page.waitForTimeout(200)

      // 类型：兴趣
      let form = page.locator('.assistant-panel .assistant-card').filter({ hasText: '添加记忆' })
      await form.locator('.assistant-grid select').selectOption('interest')

      // 标签
      await form.locator('.assistant-grid input').fill('恐龙 阅读')

      // 内容
      await form.locator('.assistant-field textarea').fill('小满喜欢研究恐龙，尤其是肉食恐龙')

      // 保存（最后一个 Save 按钮）
      await page.getByRole('button', { name: '保存' }).last().click()
      await settle(page)

      await page.getByText('小满喜欢研究恐龙').waitFor({ state: 'visible', timeout: 15_000 })
      await page.getByText('#恐龙').waitFor({ state: 'visible', timeout: 5_000 })

      // 置顶
      await page
        .locator('.assistant-memory-card')
        .first()
        .getByRole('button', { name: '置顶' })
        .click()
      await settle(page)
      await page.getByText('置顶').waitFor({ state: 'visible', timeout: 5_000 })

      // 编辑
      await page
        .locator('.assistant-memory-card')
        .first()
        .getByRole('button', { name: '编辑' })
        .click()
      await page.waitForTimeout(200)
      // 重新定位编辑表单（标题为「编辑记忆」）
      form = page.locator('.assistant-panel .assistant-card').filter({ hasText: '编辑记忆' })
      await form.locator('.assistant-field textarea').fill('小满最喜欢霸王龙')
      await page.getByRole('button', { name: '保存' }).last().click()
      await settle(page)
      await page.getByText('小满最喜欢霸王龙').waitFor({ state: 'visible', timeout: 15_000 })

      // 归档
      await page
        .locator('.assistant-memory-card')
        .first()
        .getByRole('button', { name: '归档' })
        .click()
      await settle(page)

      // 切到归档视图
      await page.getByLabel('显示已归档').check()
      await settle(page)
      await page.getByText('小满最喜欢霸王龙').waitFor({ state: 'visible', timeout: 15_000 })

      await closeApp(app)

      const rows = readDbRows<{ status: string }>(
        dir,
        `SELECT status FROM memories WHERE content LIKE '%霸王龙%'`
      )
      expect(rows.length).toBeGreaterThanOrEqual(1)
      expect(rows[0].status).toBe('archived')
      expect(countTable(dir, 'memories')).toBe(1)
    } finally {
      await cleanup(dir)
    }
  })

  it('提醒：模板快速新建 → 停用 → 删除', async () => {
    const { dir, launched } = await startWithAssistantFixture('提醒')
    try {
      const { app, page } = launched
      await waitForHome(page)
      await openParentPanel(page)
      await gotoAssistant(page)
      await gotoSubtab(page, '提醒')

      // 使用「护眼休息」模板按钮（带 emoji 图标的 ghost 按钮）
      const templateButton = page
        .locator('.assistant-panel .assistant-actions button')
        .filter({ hasText: /护眼休息/ })
        .last()
      await templateButton.click()
      await page.waitForTimeout(200)
      await page.getByRole('button', { name: '保存' }).last().click()
      await settle(page)

      // 预置 2 条 + 模板 1 条 = 3 条
      await expect.poll(() => page.locator('.assistant-list > li').count()).toBe(3)

      // 停用维生素 D
      const vitDToggle = page
        .locator('.assistant-list > li')
        .filter({ hasText: /吃维生素 D/ })
        .getByRole('button', { name: '关闭' })
      await vitDToggle.click()
      await settle(page)

      // 删除最后一条（模板护眼休息）
      const deleteBtn = page
        .locator('.assistant-list > li')
        .filter({ hasText: /护眼休息/ })
        .last()
        .getByRole('button', { name: '删除' })
      await deleteBtn.click()
      await settle(page)
      await expect.poll(() => page.locator('.assistant-list > li').count()).toBe(2)

      await closeApp(app)
      expect(countTable(dir, 'memories')).toBe(0)
    } finally {
      await cleanup(dir)
    }
  })

  it('任务：新建家庭任务 → 勾选步骤 → 跳过 → 删除', async () => {
    const { dir, launched } = await startWithAssistantFixture('任务')
    try {
      const { app, page } = launched
      await waitForHome(page)
      await openParentPanel(page)
      await gotoAssistant(page)
      await gotoSubtab(page, '任务')

      await page.getByRole('button', { name: '新建家庭任务' }).click()
      await page.waitForTimeout(200)

      const taskForm = page.locator('.assistant-panel .settings-card').filter({ hasText: '新建家庭任务' })
      await taskForm.locator('.assistant-grid input').first().fill('睡前整理书桌')
      await taskForm
        .locator('.assistant-field textarea')
        .fill('把本子和铅笔放回原位\n关灯前检查一次')
      await page.getByRole('button', { name: '保存' }).last().click()
      await settle(page)

      // 卡片出现（任务列表项里的 strong 包含 emoji）
      await page
        .locator('.assistant-task-item strong')
        .filter({ hasText: '睡前整理书桌' })
        .first()
        .waitFor({ state: 'visible', timeout: 15_000 })

      // 勾选第一步
      await page.locator('.assistant-steps label').first().locator('input[type="checkbox"]').check()
      await settle(page)

      // 跳过今天
      await page.getByRole('button', { name: '今天跳过' }).first().click()
      await settle(page)

      // 删除
      await page.getByRole('button', { name: '删除' }).first().click()
      await settle(page)

      await closeApp(app)

      // 删除后 assistant_tasks 清零，证明整个 CRUD 链路落库成功
      expect(countTable(dir, 'assistant_tasks')).toBe(0)
    } finally {
      await cleanup(dir)
    }
  })

  it('模型：自定义厂商 Base URL 出现；空 key 保存被拒绝', async () => {
    const { dir, launched } = await startWithAssistantFixture('模型')
    try {
      const { app, page } = launched
      await waitForHome(page)
      await openParentPanel(page)
      await gotoAssistant(page)
      await gotoSubtab(page, '模型')

      // 启用 AI 开关（settings-row 里第一个 checkbox）
      const enableToggle = page.locator('.settings-row input[type="checkbox"]').first()
      await enableToggle.check()
      await settle(page)

      // 切到「自定义」厂商（value=custom）
      const presetSelect = page
        .locator('.assistant-panel .settings-card')
        .filter({ hasText: /添加模型配置|编辑模型配置/ })
        .locator('.assistant-grid select')
        .first()
      await presetSelect.waitFor({ state: 'visible', timeout: 10_000 })
      await presetSelect.selectOption('custom')
      await settle(page)

      // Base URL input 出现并可编辑
      const urlInput = page.locator('.assistant-panel .settings-card').filter({ hasText: '添加模型配置' }).locator('.assistant-field input')
      await urlInput.waitFor({ state: 'visible', timeout: 10_000 })
      await urlInput.fill('https://mock.local/v1')

      // 不填 API Key 直接保存 → 主进程拒绝
      await page
        .locator('.assistant-panel .settings-card')
        .filter({ hasText: /添加模型配置|编辑模型配置/ })
        .getByRole('button', { name: '保存配置' })
        .click()
      await settle(page)

      // 期望出现错误提示
      const bodyText = await page.locator('body').innerText()
      expect(/缺少|无效|API.?Key|密钥/i.test(bodyText)).toBe(true)

      await closeApp(app)
    } finally {
      await cleanup(dir)
    }
  })

  it('孩子端：任务卡片出现，勾完步骤生成 taskRun 并更新步骤状态', async () => {
    const dir = await makeUserDataDir()
    const data = await loadFixture()
    const nowISO = new Date().toISOString()
    data.schemaVersion = 15
    data.assistantTasks = [
      {
        id: 'tk_kid',
        childId: data.activeChildId ?? data.children[0].id,
        title: '睡前整理书桌',
        description: '把本子和铅笔放回原位',
        kind: 'family',
        status: 'active',
        schedule: { type: 'daily', time: '19:00' },
        steps: [
          { id: 'st1', title: '收拾桌面', done: false },
          { id: 'st2', title: '放好文具', done: false }
        ],
        source: 'parent',
        tags: [],
        createdAt: nowISO,
        updatedAt: nowISO
      }
    ]
    data.taskRuns = []
    data.insights = []
    data.memories = []
    data.settings.assistant = {
      ...data.settings.assistant,
      enabled: true,
      reminders: [],
      autoWorkReview: false,
      allowImageToCloud: false,
      reminderFires: {},
      lastDigestDate: '',
      lastWeeklyDigest: ''
    }
    data.settings.ai = {
      ...data.settings.ai,
      enabled: false,
      activeProviderId: '',
      model: '',
      visionModel: '',
      temperature: 0.4,
      maxTokens: 1200
    }
    await seedJson(dir, data)
    const launched = await launchOrSkip(dir, '孩子端任务')

    try {
      const { app, page } = launched
      await waitForHome(page)

      // 孩子端卡片出现：首页顶部「今天的小任务」
      const card = page.locator('.assistant-kid-card')
      await card.waitFor({ state: 'visible', timeout: 15_000 })
      await card.getByText('睡前整理书桌').waitFor({ state: 'visible', timeout: 5_000 })
      await card.getByText('0/2 步').waitFor({ state: 'visible', timeout: 5_000 })

      // 勾完所有步骤
      const checkboxes = card.locator('.assistant-kid-steps input[type="checkbox"]')
      await checkboxes.first().check()
      await settle(page)
      await checkboxes.last().check()
      await settle(page)

      // 全部完成 → 状态切换
      await card.getByText('今天已完成').waitFor({ state: 'visible', timeout: 10_000 })

      // 重启后读 DB 断言落库
      await closeApp(app)

      // daily 周期任务始终 active，完成状态靠 taskRun 记录
      const tasks = readDbRows<{ status: string }>(
        dir,
        `SELECT status FROM assistant_tasks WHERE id = 'tk_kid'`
      )
      expect(tasks[0]?.status).toBe('active')

      // task_runs 有 done 记录，日期匹配今天
      const runs = readDbRows<{ status: string; date: string }>(
        dir,
        `SELECT status, date FROM task_runs WHERE "taskId" = 'tk_kid'`
      )
      expect(runs.length).toBeGreaterThanOrEqual(1)
      const doneRun = runs.find((row) => row.status === 'done')
      expect(doneRun).toBeTruthy()
      expect(doneRun?.date).toBe(todayKey())
    } finally {
      await cleanup(dir)
    }
  })

  it('洞察：采纳 taskPlan 建议 → 创建智能任务，DB 可查到 agent 来源', async () => {
    const dir = await makeUserDataDir()
    const data = await loadFixture()
    const nowISO = new Date().toISOString()
    data.schemaVersion = 15
    data.assistantTasks = []
    data.taskRuns = []
    data.insights = [
      {
        id: 'ins_plan_1',
        childId: data.activeChildId ?? data.children[0].id,
        kind: 'taskPlan',
        audience: 'parent',
        title: '任务建议：睡前收书包',
        content: '最近两周有 3 次忘带课本，建议每天睡前整理书包。',
        data: {
          title: '睡前收书包',
          reason: '最近两周有 3 次忘带课本',
          steps: ['检查课表', '装好水杯', '放在门口'],
          schedule: { type: 'daily', time: '21:00' }
        },
        refId: '',
        date: todayKey(),
        at: nowISO,
        read: false,
        dismissed: false
      }
    ]
    data.memories = []
    data.settings.assistant = {
      ...data.settings.assistant,
      enabled: true,
      reminders: [],
      autoWorkReview: false,
      allowImageToCloud: false,
      reminderFires: {},
      lastDigestDate: '',
      lastWeeklyDigest: ''
    }
    data.settings.ai = {
      ...data.settings.ai,
      enabled: false,
      activeProviderId: '',
      model: '',
      visionModel: '',
      temperature: 0.4,
      maxTokens: 1200
    }
    await seedJson(dir, data)
    const launched = await launchOrSkip(dir, '洞察采纳')

    try {
      const { app, page } = launched
      await waitForHome(page)

      expect(countTable(dir, 'assistant_tasks')).toBe(0)

      await openParentPanel(page)
      await gotoAssistant(page)
      await gotoSubtab(page, '洞察')

      // 采纳按钮在那条 taskPlan 上
      const taskPlanItem = page
        .locator('.assistant-insight-item')
        .filter({ hasText: /睡前收书包/ })
      await taskPlanItem.waitFor({ state: 'visible', timeout: 15_000 })
      await taskPlanItem.getByRole('button', { name: '采纳为任务' }).click()
      await settle(page)

      // 切到任务 tab 验证出现
      await gotoSubtab(page, '任务')
      await page
        .locator('.assistant-task-item strong')
        .filter({ hasText: '睡前收书包' })
        .first()
        .waitFor({ state: 'visible', timeout: 10_000 })

      await closeApp(app)

      expect(countTable(dir, 'assistant_tasks')).toBe(1)

      const rows = readDbRows<{ kind: string; source: string }>(
        dir,
        `SELECT kind, source FROM assistant_tasks WHERE title LIKE '%收书包%'`
      )
      expect(rows.length).toBe(1)
      expect(rows[0]?.kind).toBe('smart')
      expect(rows[0]?.source).toBe('agent')
    } finally {
      await cleanup(dir)
    }
  })

  it('阶段二工具：洞察页展示 AI 工具，无 AI 时给出明确提示', async () => {
    const dir = await makeUserDataDir()
    const data = await loadFixture()
    data.schemaVersion = 15
    data.memories = []
    data.assistantTasks = []
    data.taskRuns = []
    data.insights = []
    data.settings.assistant = {
      ...data.settings.assistant,
      enabled: true,
      reminders: [],
      autoWorkReview: false,
      allowImageToCloud: false,
      lastDigestDate: '',
      lastWeeklyDigest: '',
      reminderFires: {},
      schoolReminder: {
        enabled: false,
        time: '07:20',
        city: '',
        weekdays: [1, 2, 3, 4, 5],
        customItems: []
      },
      deskCheck: { deviceId: '', checklist: ['课本', '作业本'] },
      lastSchoolReminderDate: ''
    }
    data.settings.ai = {
      ...data.settings.ai,
      enabled: false,
      activeProviderId: '',
      model: '',
      visionModel: ''
    }
    await seedJson(dir, data)
    const launched = await launchOrSkip(dir, '阶段二工具')

    try {
      const { app, page } = launched
      await waitForHome(page)
      await openParentPanel(page)
      await gotoAssistant(page)
      await gotoSubtab(page, '洞察')

      const card = page.locator('.settings-card').filter({ hasText: 'AI 工具' })
      await card.waitFor({ state: 'visible', timeout: 15_000 })
      await card.getByText('作业检查').waitFor({ state: 'visible', timeout: 5_000 })
      await card.getByText('书桌检查').waitFor({ state: 'visible', timeout: 5_000 })
      await card.getByText('上学提醒').waitFor({ state: 'visible', timeout: 5_000 })

      await card.getByRole('button', { name: '开始检查' }).click()
      await card
        .getByText('AI 未启用，请先在家长中心开启')
        .waitFor({ state: 'visible', timeout: 10_000 })

      await closeApp(app)
    } finally {
      await cleanup(dir)
    }
  })

  it('阶段二设置：模型页配置模型，洞察页配置上学提醒，摄像头页管理设备', async () => {
    const dir = await makeUserDataDir()
    const data = await loadFixture()
    data.schemaVersion = 15
    data.memories = []
    data.assistantTasks = []
    data.taskRuns = []
    data.insights = []
    data.settings.assistant = {
      ...data.settings.assistant,
      enabled: true,
      reminders: [],
      autoWorkReview: false,
      allowImageToCloud: false,
      lastDigestDate: '',
      lastWeeklyDigest: '',
      reminderFires: {},
      schoolReminder: {
        enabled: false,
        time: '07:20',
        city: '',
        weekdays: [1, 2, 3, 4, 5],
        customItems: []
      },
      deskCheck: { deviceId: '', checklist: ['课本', '作业本'] },
      lastSchoolReminderDate: ''
    }
    await seedJson(dir, data)
    const launched = await launchOrSkip(dir, '阶段二设置')

    try {
      const { app, page } = launched
      await waitForHome(page)
      await openParentPanel(page)
      await gotoAssistant(page)

      // 模型页只负责模型配置
      await gotoSubtab(page, '模型')
      const modelCard = page.locator('.settings-card').filter({ hasText: '添加模型配置' })
      await modelCard.waitFor({ state: 'visible', timeout: 15_000 })

      // 上学提醒设置移到洞察页的 AI 工具
      await gotoSubtab(page, '洞察')
      const toolsCard = page.locator('.settings-card').filter({ hasText: 'AI 工具' })
      await toolsCard.waitFor({ state: 'visible', timeout: 15_000 })
      await toolsCard.getByText('上学提醒').waitFor({ state: 'visible', timeout: 5_000 })
      expect(await toolsCard.locator('input[type="time"]').first().inputValue()).toBe('07:20')

      // 摄像头页统一管理米家与手动设备
      await gotoSubtab(page, '摄像头')
      const cameraCard = page.locator('.settings-card').filter({ hasText: '书桌检查清单' })
      await cameraCard.waitFor({ state: 'visible', timeout: 15_000 })
      await cameraCard.getByText('需要看到的物品').waitFor({ state: 'visible', timeout: 5_000 })
      await page
        .locator('.settings-card')
        .filter({ hasText: '手动 RTSP 摄像头' })
        .getByRole('button', { name: '添加摄像头' })
        .waitFor({ state: 'visible', timeout: 5_000 })

      await closeApp(app)
    } finally {
      await cleanup(dir)
    }
  })
})
