import type { EpicStage } from '@shared/epic'
import type { HardwareTutorial } from '@shared/hardware'

function csvCell(value: string | number): string {
  const text = String(value)
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
}

function csv(rows: (string | number)[][]): string {
  return `\uFEFF${rows.map((row) => row.map(csvCell).join(',')).join('\r\n')}`
}

export function oshwBomCsv(tutorial: HardwareTutorial): string {
  return csv([
    ['器件ID', '名称', '规格', '数量', '采购关键词', '替代件', '可选'],
    ...tutorial.parts.map((part) => [
      part.id,
      part.name,
      part.spec ?? '',
      part.qty,
      part.keyword,
      part.substitute ?? '',
      part.optional ? '是' : '否'
    ])
  ])
}

export function oshwCostCsv(tutorial: HardwareTutorial): string {
  const rows: (string | number)[][] = [
    ['名称', '数量', '最低单价(元)', '最高单价(元)', '最低小计(元)', '最高小计(元)', '实际花费(元)', '备注']
  ]
  let minimum = 0
  let maximum = 0
  for (const part of tutorial.parts) {
    const low = part.priceRange?.[0] ?? 0
    const high = part.priceRange?.[1] ?? 0
    minimum += low * part.qty
    maximum += high * part.qty
    rows.push([
      part.name,
      part.qty,
      low,
      high,
      low * part.qty,
      high * part.qty,
      '',
      part.substitute ? `替代件：${part.substitute}` : ''
    ])
  }
  rows.push(['参考合计（不含打样/运费）', '', '', '', minimum, maximum, '', '请由孩子填写真实花费'])
  rows.push(['PCB打样', 1, '', '', '', '', '', '免费额度与价格以平台当期规则为准'])
  rows.push(['运费', 1, '', '', '', '', '', ''])
  rows.push(['家庭预算复核', '', '', '', '', '', '', '超过预算先讨论，不攀比、不囤板'])
  return csv(rows)
}

export function oshwEngineeringNotes(stage: EpicStage): string {
  const tutorial = stage.hardware
  const oshw = tutorial?.oshw
  if (!tutorial || !oshw) throw new Error('这一关没有开源工程信息')
  return [
    `# ${stage.title} · 工程说明`,
    '',
    stage.summary,
    '',
    `- 教程版本：${tutorial.version}`,
    `- 主控：${tutorial.board}`,
    `- 工程类型：${oshw.deliverable}`,
    `- 硬件许可证：${oshw.license}`,
    `- 固件入口：${tutorial.code.entry}`,
    `- 工程文件：${oshw.files.length ? oshw.files.join('、') : '请放入自己完成的原理图/PCB文件'}`,
    '',
    '## 复刻前检查',
    ...tutorial.steps.map((step, index) => `${index + 1}. ${step.title}：${step.detail}`),
    '',
    '## 安全与边界',
    '仅使用 USB 5V / 3.3V 低压；接线、验收均先断电；不做市电、锂电池充电或大功率加热。B04 只能由家长焊接。',
    '',
    '## 原创与署名',
    '复刻项目必须保留原作者、项目名、来源与许可证，并写清自己的改造点；不得把他人工程直接改名发布。',
    '',
    '本文件只是本地工程模板，不代表已经打样、焊接、发布或通过实机验收。'
  ].join('\n')
}

export function oshwLicenseTemplate(stage: EpicStage): string {
  const license = stage.hardware?.oshw?.license
  if (!license) throw new Error('这一关没有许可证信息')
  const notice =
    license === 'reserved'
      ? '保留所有权利。复刻或再分发前请联系作者并取得许可。'
      : `本工程按 ${license} 发布。发布前请阅读并保留对应许可证全文及原作者 NOTICE；代码、硬件、文档/图片的许可证应分别列明。`
  return [
    `# ${stage.title} · 许可证与版权信息`,
    '',
    '作者/昵称：［请填写，不使用真实姓名］',
    '年份：［请填写］',
    `硬件许可证：${license}`,
    '代码许可证：［例如 MIT，请按实际选择］',
    '文档与图片许可证：［例如 CC-BY-NC-SA-4.0，请按实际选择］',
    '',
    notice,
    '',
    '参考项目与原作者：［必须如实填写；没有参考可写“原创”］',
    '本模板不代替许可证全文，也不会替你公开发布。'
  ].join('\n')
}

export function oshwAttributionCard(stage: EpicStage): string {
  return [
    `# ${stage.title} · 署名卡`,
    '',
    '原项目名：［必填］',
    '原作者/原团队：［必填］',
    '原项目地址：［必填，仅写入本地工程；公开发布由家长决定］',
    `原许可证：${stage.hardware?.oshw?.license ?? '［请按原项目填写］'}`,
    '复刻者昵称：［不填真实姓名］',
    '',
    '## 我的改造',
    '原项目做了什么：［请填写］',
    '我改了什么：［至少一处］',
    '为什么这样改：［请填写］',
    '替代件及理由：［请填写］',
    '',
    '不得直接改名发布他人的工程。'
  ].join('\n')
}

export const OSHW_PUBLISH_CHECKLIST = [
  '项目名与一句话简介完整，不含家庭信息',
  '成品、接线/内部、上电效果三张照片已准备',
  '30 秒演示视频或 GIF 已准备',
  'BOM 包含型号、封装、数量与替代件',
  '原理图 PDF 与 Gerber（或洞洞板接线图）可打开',
  '代码与固件烧录说明完整且版本一致',
  '从备料到点亮的复刻步骤可跟随',
  '硬件、文档/图片、代码许可证分别写清',
  '原作者、参考项目与改造点已署名',
  '背景、屏幕、纸张、门牌、人脸与联系方式均通过隐私检查'
] as const

export function oshwPublishChecklist(stage: EpicStage): string[] {
  const provided = stage.hardware?.oshw?.publishChecklist ?? []
  return provided.length === 10 ? [...provided] : [...OSHW_PUBLISH_CHECKLIST]
}
