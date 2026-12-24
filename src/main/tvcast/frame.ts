/** 生成投屏到电视的今日打卡看板 HTML，由离屏窗口截图后以图片形式推送 */

import { createHash } from 'node:crypto'
import type { TvActiveEpic, TvBoardTidy, TvEpicCard, TvTrendDay } from '../../shared/tv'
import type { TvPushSlotKind } from '../../shared/types'
import { dateKey } from '../../shared/date'
import { quoteSourceLine, surfaceQuote } from '../../shared/quotes'

export interface TvFrameItem {
  emoji: string
  name: string
  done: boolean
  /** 必打卡项目，漏打会扣勋章 */
  required?: boolean
}

export interface TvFrameAward {
  emoji: string
  name: string
}

export interface TvFrameGoal {
  name: string
  progress: number
  target: number
  unit: string
}

export interface TvFrameChild {
  /** 孩子 id，电视端切换成长/展厅时使用 */
  id?: string
  name: string
  avatar: string
  color: string
  stageLabel: string
  done: number
  total: number
  percent: number
  streak: number
  /** 本周（周一起）完成的打卡次数 */
  weekCount: number
  /** 今天最近一次打卡时间 HH:mm，没有打卡时为空 */
  lastCheckinLabel: string
  /** 今天打卡次数 */
  todayCount?: number
  /** 今天最早一次打卡时间 HH:mm */
  firstCheckinLabel?: string
  /** 当前持有勋章余额（累计获得 + 调整 − 已兑换） */
  badgeBalance?: number
  /** 累计作品件数 */
  workCount?: number
  /** 近 7 天打卡趋势 */
  trend?: TvTrendDay[]
  /** 今日必打卡完成数 */
  requiredDone?: number
  /** 今日必打卡总数 */
  requiredTotal?: number
  /** 今日学习概况：作业与最近一条 AI 点评 */
  study?: {
    total: number
    done: number
    subject: string
    title: string
    status: 'assigned' | 'done' | 'reviewed'
    comment?: string
  }
  /** 已开营的史诗：当前进度与状态（最多展示 2 个） */
  epic?: TvEpicCard[]
  /** 今日兑换概览：奖励名与消耗勋章数 */
  redeem?: {
    count: number
    items: { emoji: string; name: string; cost: number }[]
  }
  /** 待收拾任务：收拾板块有任务时才展示 */
  tidy?: TvBoardTidy[]
  /** 记账概览，金额单位：分 */
  ledger?: {
    balance: number
    incomeToday: number
    expenseToday: number
  }
  items: TvFrameItem[]
  awards: TvFrameAward[]
  goals: TvFrameGoal[]
}

/** 电视看板上的正在计时信息 */
export interface TvFrameTimer {
  emoji: string
  title: string
  childName: string
  minutes: number
  endsAtLabel: string
  /** 精确结束时间（ISO），电视端用于本地倒计时 */
  endsAt?: string
}

export interface TvFrameData {
  now: Date
  children: TvFrameChild[]
  timers?: TvFrameTimer[]
  /** 当前正在进行的史诗闯关（有则在看板底部突出展示） */
  activeEpic?: TvActiveEpic
  /** 全部孩子数量，用于提示看板只展示其中两位 */
  totalChildren?: number
  /** 分时段引导推送所属时段；普通到点/计时/闯关投屏为空 */
  segment?: TvPushSlotKind
}

const WEEKDAYS = ['日', '一', '二', '三', '四', '五', '六']

/**
 * 画面内容签名：只有业务数据真正变化时才需要重新推流。
 * 刻意不纳入页头时间等分钟级字段——否则每次整分钟都会判成“内容变了”，
 * 30 秒刷新就退化成每分钟重新编码一整段 4K 视频（GB-030 的写盘来源）。
 * 计时栏的结束时间、最近打卡时间属于业务数据，仍参与签名。
 */
export function frameSignature(data: TvFrameData): string {
  return createHash('sha1')
    .update(
      JSON.stringify({
        date: dateKey(data.now),
        total: data.totalChildren ?? data.children.length,
        children: data.children,
        timers: data.timers ?? [],
        activeEpic: data.activeEpic,
        segment: data.segment ?? null
      })
    )
    .digest('hex')
}

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

function dateText(now: Date): string {
  return `${now.getMonth() + 1}月${now.getDate()}日`
}

function weekdayText(now: Date): string {
  return `星期${WEEKDAYS[now.getDay()]}`
}

function percentText(percent: number): number {
  if (!Number.isFinite(percent)) return 0
  return Math.max(0, Math.min(100, Math.round(percent)))
}

/** 分 -> "5.00"，负数保留负号 */
function fenText(cents: number): string {
  const value = Number.isFinite(cents) ? Math.round(cents) : 0
  const sign = value < 0 ? '-' : ''
  return `${sign}${(Math.abs(value) / 100).toFixed(2)}`
}

function safeColor(color: string): string {
  return /^#[0-9a-f]{3,8}$/i.test(color) ? color : '#f97316'
}

/** 汇总已展示孩子的家庭维度数据，用于看板顶部速览 */
function summarizeFamily(children: TvFrameChild[]): {
  done: number
  total: number
  percent: number
  week: number
  badges: number
  works: number
  streak: number
  streakName: string
  trend: TvTrendDay[]
} {
  const done = children.reduce((sum, child) => sum + child.done, 0)
  const total = children.reduce((sum, child) => sum + child.total, 0)
  const leader = children.reduce<TvFrameChild | null>(
    (best, child) => (!best || child.streak > best.streak ? child : best),
    null
  )
  const days = (children.find((child) => child.trend?.length)?.trend ?? []).map(
    (day) => day.date
  )
  const labels = (children.find((child) => child.trend?.length)?.trend ?? []).map(
    (day) => day.label
  )
  const trend: TvTrendDay[] = days.map((date, index) => ({
    date,
    label: labels[index],
    isToday: Boolean(
      children.some((child) => child.trend?.[index]?.isToday)
    ),
    count: children.reduce(
      (sum, child) => sum + (child.trend?.[index]?.count ?? 0),
      0
    )
  }))
  return {
    done,
    total,
    percent: total > 0 ? (done / total) * 100 : 0,
    week: children.reduce((sum, child) => sum + child.weekCount, 0),
    badges: children.reduce((sum, child) => sum + child.awards.length, 0),
    works: children.reduce((sum, child) => sum + (child.workCount ?? 0), 0),
    streak: leader?.streak ?? 0,
    streakName: leader?.name ?? '',
    trend
  }
}

function renderStudy(study: TvFrameChild['study'], accent: string): string {
  if (!study) return ''
  const statusText =
    study.status === 'reviewed' ? '已批阅' : study.status === 'done' ? '已完成' : '待完成'
  return `<div class="study-card" style="--accent:${accent}">
    <div class="study-head">
      <b>📚 学习</b>
      <span class="study-count">作业 ${study.done}/${study.total}</span>
    </div>
    <div class="study-title">${escapeHtml(study.subject)} · ${escapeHtml(study.title)}
      <em class="study-status ${study.status}">${statusText}</em>
    </div>
    ${
      study.comment
        ? `<div class="study-note">🤖 ${escapeHtml(study.comment)}</div>`
        : '<div class="study-note muted">完成作业后，AI 点评会出现在这里</div>'
    }
  </div>`
}

function renderTidy(tidy: TvBoardTidy[] | undefined, accent: string): string {
  const list = (tidy ?? []).filter((item) => item && item.title)
  if (!list.length) return ''
  const visible = list.slice(0, 3)
  const rest = list.length - visible.length
  return `<div class="tidy-row" style="--accent:${accent}">
    <span class="tidy-label">🧺 待收拾 ${list.length} 件</span>
    <div class="tidy-chips">${visible
      .map(
        (item) => `<span class="tidy-chip">
          <b>${escapeHtml(item.emoji)}</b>${escapeHtml(item.title)}
          ${item.deadlineLabel ? `<em>${escapeHtml(item.deadlineLabel)}</em>` : ''}
        </span>`
      )
      .join('')}${rest > 0 ? `<span class="tidy-chip tidy-more">+${rest}</span>` : ''}</div>
  </div>`
}

function renderTrend(trend: TvTrendDay[] | undefined, accent: string): string {
  if (!trend?.length) return ''
  const max = Math.max(1, ...trend.map((day) => day.count))
  return `<div class="trend" style="--accent:${accent}">
    <span class="trend-label">近 7 天</span>
    ${trend
      .map(
        (day) => `<div class="trend-col${day.isToday ? ' today' : ''}">
          <div class="trend-bar"><i style="height:${Math.max(
            6,
            Math.round((day.count / max) * 100)
          )}%"></i></div>
          <em>${escapeHtml(day.label)}</em>
          <b>${day.count}</b>
        </div>`
      )
      .join('')}
  </div>`
}

function renderChild(child: TvFrameChild, index: number, maxItems: number): string {
  const percent = percentText(child.percent)
  const items = child.items.slice(0, maxItems)
  const restItems = Math.max(0, child.items.length - items.length)
  const awards = child.awards.slice(0, 4)
  const restAwards = Math.max(0, child.awards.length - awards.length)
  const goals = child.goals.slice(0, 2)
  const accent = safeColor(child.color)

  const itemsHtml = items.length
    ? items
        .map(
          (item) => `
          <li class="${item.done ? 'done' : ''}${item.required ? ' required' : ''}">
            <span class="item-emoji">${escapeHtml(item.emoji)}</span>
            <span class="item-name">${escapeHtml(item.name)}</span>
            ${item.required ? '<span class="item-tag">必达</span>' : ''}
            <span class="item-state">${item.done ? '✓ 完成' : '等待中'}</span>
          </li>`
        )
        .join('')
    : '<li class="empty">今天还没有打卡项目</li>'

  const awardsHtml = awards.length
    ? `<div class="award-row"><span class="award-label">🎉 今天新获得</span>${awards
        .map(
          (award) =>
            `<b>${escapeHtml(award.emoji)} ${escapeHtml(award.name)}</b>`
        )
        .join('')}${restAwards > 0 ? `<em>+${restAwards}</em>` : ''}</div>`
    : ''

  const goalsHtml = goals.length
    ? `<div class="goal-row">${goals
        .map((goal) => {
          const pct = percentText(
            goal.target > 0 ? (goal.progress / goal.target) * 100 : 0
          )
          return `<div class="goal">
            <span class="goal-name">🎯 ${escapeHtml(goal.name)}</span>
            <div class="goal-bar"><i style="width:${pct}%"></i></div>
            <em>${goal.progress}/${goal.target} ${escapeHtml(goal.unit)}</em>
          </div>`
        })
        .join('')}</div>`
    : ''

  const epicHtml = renderEpic(child.epic)
  const walletHtml = renderWallet(child)

  return `
    <section class="kid" style="--accent:${accent}; animation-delay:${index * 80}ms">
      <header class="kid-head">
        <span class="avatar">${escapeHtml(child.avatar)}</span>
        <div class="kid-name">
          <h2>${escapeHtml(child.name)}</h2>
          <em>${escapeHtml(child.stageLabel)}</em>
        </div>
        <div class="percent">
          <strong>${percent}%</strong>
          <span>今日完成度</span>
        </div>
      </header>
      <div class="bar"><i style="width:${percent}%"></i></div>
      <div class="kid-status${child.done >= child.total && child.total > 0 ? ' all-done' : ''}">
        <span>${
          typeof child.requiredTotal === 'number' && child.requiredTotal > 0
            ? `🎯 必达 ${child.requiredDone ?? 0}/${child.requiredTotal} · `
            : ''
        }${
          child.done >= child.total && child.total > 0
            ? '今天的项目全部完成'
            : `还有 ${Math.max(0, child.total - child.done)} 项待完成`
        }</span>
        <em>${
          child.lastCheckinLabel ? `最近打卡 ${escapeHtml(child.lastCheckinLabel)}` : '今天还没打卡'
        }${restItems > 0 ? ` · 另 ${restItems} 项` : ''}</em>
      </div>
      ${renderTidy(child.tidy, accent)}
      <div class="stats">
        <div><b>${child.done}/${child.total}</b><span>完成项目</span></div>
        <div><b>${child.todayCount ?? 0}</b><span>今日打卡</span></div>
        <div><b>${child.streak}</b><span>连续打卡</span></div>
        <div><b>${child.weekCount}</b><span>本周打卡</span></div>
        <div><b>${child.badgeBalance ?? 0}</b><span>当前勋章</span></div>
        <div><b>${child.workCount ?? 0}</b><span>作品数量</span></div>
      </div>
      ${epicHtml}
      ${walletHtml}
      <div class="insight-row">
        ${renderTrend(child.trend, accent)}
        ${renderStudy(child.study, accent)}
      </div>
      <ul class="items">${itemsHtml}</ul>
      ${awardsHtml}
      ${goalsHtml}
    </section>`
}

function renderEpic(cards: TvEpicCard[] | undefined): string {
  const list = (cards ?? []).filter((card) => card && card.title).slice(0, 2)
  if (!list.length) return ''
  const chips = list
    .map((card) => {
      const total = Math.max(0, card.total)
      const done = Math.max(0, Math.min(card.done, total || card.done))
      const pct = total > 0 ? percentText((done / total) * 100) : 0
      const status = card.finished
        ? '全部通关'
        : card.pending && card.pending > 0
          ? `待确认 ${card.pending} 关`
          : card.todayDone && card.todayDone > 0
            ? `今日 +${card.todayDone}`
            : ''
      const state = [status, card.finished ? '' : card.chapter]
        .filter((part): part is string => Boolean(part))
        .join(' · ')
      return `<div class="epic-chip">
        <div class="epic-top">
          <span class="epic-emoji">${escapeHtml(card.emoji)}</span>
          <span class="epic-name">${escapeHtml(card.title)}</span>
          <span class="epic-done">${done}/${total}</span>
          ${state ? `<em>${escapeHtml(state)}</em>` : ''}
        </div>
        <div class="epic-progress"><i style="width:${pct}%"></i></div>
      </div>`
    })
    .join('')
  return `<div class="epic-row"><span class="epic-label">🗺️ 史诗</span>${chips}</div>`
}

function renderWallet(child: TvFrameChild): string {
  const parts: string[] = []
  if (child.redeem && child.redeem.items.length > 0) {
    const first = child.redeem.items[0]
    const more = Math.max(0, child.redeem.count - child.redeem.items.length)
    const label = child.redeem.count > 1 ? `兑换 ${child.redeem.count} 次` : '今日兑换'
    parts.push(`<div class="wallet redeem">
      <span class="wallet-emoji">🎁</span>
      <span class="wallet-label">${label}</span>
      <span class="wallet-main">${escapeHtml(first.emoji)} ${escapeHtml(first.name)}</span>
      <span class="wallet-cost">−${Math.max(0, first.cost)} 勋章${more > 0 ? ` +${more}` : ''}</span>
    </div>`)
  }
  if (child.ledger) {
    const hasToday = child.ledger.incomeToday > 0 || child.ledger.expenseToday > 0
    const todayPart = hasToday
      ? `<span class="wallet-today">收 +${fenText(child.ledger.incomeToday)} · 支 −${fenText(child.ledger.expenseToday)}</span>`
      : ''
    parts.push(`<div class="wallet cash">
      <span class="wallet-emoji">💰</span>
      <span class="wallet-label">零花钱</span>
      <span class="wallet-main">余额 ¥${fenText(child.ledger.balance)}</span>
      ${todayPart}
    </div>`)
  }
  if (!parts.length) return ''
  return `<div class="wallet-row">${parts.join('')}</div>`
}

function renderTimerBar(timers: TvFrameTimer[]): string {
  const chips = timers
    .slice(0, 4)
    .map(
      (timer) => `
      <div class="timer-chip">
        <span class="timer-chip-emoji">${escapeHtml(timer.emoji)}</span>
        <strong>${escapeHtml(timer.title)}</strong>
        <em>${timer.childName ? `${escapeHtml(timer.childName)} · ` : ''}共 ${Math.max(
          1,
          Math.round(timer.minutes)
        )} 分钟</em>
        <span class="timer-end">${escapeHtml(timer.endsAtLabel)} 结束</span>
      </div>`
    )
    .join('')
  return `<section class="timer-bar"><span class="timer-bar-label">⏱️ 正在计时</span><div class="timer-chips">${chips}</div></section>`
}

function renderEpicBar(active: TvActiveEpic): string {
  const emoji = active.stageEmoji || active.packEmoji || '📜'
  return `<section class="epic-bar"><span class="epic-bar-label">🗺️ 正在闯关</span><div class="epic-bar-chip">
    <span class="epic-bar-emoji">${escapeHtml(emoji)}</span>
    <strong>${escapeHtml(active.stageTitle)}</strong>
    <em>${escapeHtml(active.childName)} · ${escapeHtml(active.packTitle)}</em>
  </div></section>`
}

const SEGMENT_GUIDE: Record<
  TvPushSlotKind,
  { emoji: string; title: string; hint: string; accent: string }
> = {
  morning: {
    emoji: '☀️',
    title: '晨间引导',
    hint: '先完成今天的必达小任务，再安排一段阅读和户外运动',
    accent: '#f59e0b'
  },
  afternoon: {
    emoji: '📚',
    title: '闯关与学习',
    hint: '看看史诗关卡进度和待完成作业，趁热完成复习',
    accent: '#5aa9ff'
  },
  evening: {
    emoji: '🌙',
    title: '习惯与奖励',
    hint: '留意刷牙和就寝预告，盘点今日勋章与可兑换奖励',
    accent: '#3fc9ae'
  }
}

function renderSegmentGuide(segment: TvPushSlotKind | undefined): string {
  const guide = segment ? SEGMENT_GUIDE[segment] : undefined
  if (!guide) return ''
  return `<section class="segment-guide" style="--seg:${guide.accent}">
    <span class="segment-emoji">${guide.emoji}</span>
    <div class="segment-copy">
      <strong>${escapeHtml(guide.title)}</strong>
      <p>${escapeHtml(guide.hint)}</p>
    </div>
  </section>`
}

export function buildTvFrameHtml(data: TvFrameData): string {
  const count = data.children.length
  const maxItems = count <= 1 ? 10 : 6
  const gridClass = count <= 1 ? 'count-1' : 'count-2'
  // 电视上的今日一句：用 family 单独一份顺序，避免和孩子电脑上看到的重句
  const quote = surfaceQuote('family', dateKey(data.now), 'tv')
  const timers = data.timers ?? []
  const hasTimers = timers.length > 0
  const activeEpic = data.activeEpic
  const hasActiveEpic = Boolean(activeEpic)
  const extraKids = Math.max(0, (data.totalChildren ?? count) - count)
  const family = summarizeFamily(data.children)
  const familyHtml =
    count > 1 && (data.totalChildren ?? count) <= count
      ? `<div class="family-strip">
          <span class="fam-strong"><b>${percentText(family.percent)}%</b> 全家完成 ${family.done}/${family.total}</span>
          <span><b>${family.week}</b> 本周打卡</span>
          <span><b>${family.badges}</b> 今日勋章</span>
          <span><b>${family.streak}</b> 天最长连续${family.streakName ? ` · ${escapeHtml(family.streakName)}` : ''}</span>
          <span><b>${family.works}</b> 件作品</span>
        </div>`
      : ''
  const guideHtml = renderSegmentGuide(data.segment)
  const guideClass = guideHtml ? ' with-guide' : ''
  const body = count
    ? `<main class="grid ${gridClass}${guideClass}${hasTimers ? ' with-timers' : ''}${
        hasActiveEpic ? ' with-epic' : ''
      }">${data.children
        .map((child, index) => renderChild(child, index, maxItems))
        .join('')}</main>`
    : `<main class="empty-state"><div class="empty-emoji">🌱</div><h1>还没有添加孩子档案</h1><p>请爸爸妈妈在家长中心添加宝贝后，再来电视上看今日打卡。</p></main>`

  return `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8" />
<title>宝贝快长大 · 今日打卡</title>
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body { width: 1920px; height: 1080px; overflow: hidden; }
  body {
    font-family: "Microsoft YaHei UI", "Microsoft YaHei", "PingFang SC", "Noto Sans SC", sans-serif;
    color: #3b2a1d;
    background:
      radial-gradient(1200px 700px at 8% 0%, rgba(255, 196, 120, .45), transparent 60%),
      radial-gradient(1000px 600px at 96% 100%, rgba(147, 197, 253, .35), transparent 62%),
      linear-gradient(135deg, #fff9f0 0%, #ffeed6 48%, #fff7eb 100%);
    position: relative;
  }
  .blob { position: absolute; border-radius: 999px; filter: blur(2px); opacity: .55; }
  .blob.a { width: 360px; height: 360px; left: -90px; bottom: -120px; background: #ffd7a3; }
  .blob.b { width: 260px; height: 260px; right: 60px; top: -80px; background: #cfe8ff; }
  .blob.c { width: 180px; height: 180px; right: 260px; bottom: -60px; background: #ffe1ea; }
  header.top {
    height: 142px;
    padding: 26px 70px 0;
    display: flex;
    align-items: center;
    justify-content: space-between;
    position: relative;
    z-index: 2;
  }
  .brand {
    font-size: 27px; font-weight: 800; letter-spacing: 1.5px; color: #b45309;
    padding: 12px 22px; border-radius: 999px;
    background: rgba(255, 255, 255, .72);
    border: 1.5px solid rgba(251, 191, 36, .35);
    box-shadow: 0 10px 24px rgba(146, 64, 14, .08);
  }
  .headline { text-align: center; }
  .headline h1 { font-size: 46px; letter-spacing: 6px; color: #7c2d12; }
  .headline p { margin-top: 9px; font-size: 19px; color: #b45309; letter-spacing: 2px; }
  .family-strip {
    margin-top: 10px; display: flex; align-items: center; justify-content: center;
    gap: 9px; flex-wrap: nowrap; white-space: nowrap;
  }
  .family-strip span {
    font-size: 16px; color: #92400e; background: rgba(255, 255, 255, .8);
    border: 1.5px solid rgba(251, 191, 36, .36); border-radius: 999px;
    padding: 6px 13px; font-variant-numeric: tabular-nums;
  }
  .family-strip span b { font-size: 19px; color: #b45309; }
  .family-strip .fam-strong { background: #fff1de; border-color: rgba(251, 146, 60, .45); }
  .family-strip .fam-strong b { color: #c2410c; font-size: 21px; }
  .clock {
    text-align: center; padding: 14px 22px; border-radius: 24px;
    background: rgba(255, 255, 255, .72);
    border: 1.5px solid rgba(251, 191, 36, .32);
    box-shadow: 0 10px 24px rgba(146, 64, 14, .08);
  }
  .clock strong {
    display: block;
    font-size: 34px;
    line-height: 1;
    font-weight: 800;
    letter-spacing: 1px;
    color: #9a3412;
    font-variant-numeric: tabular-nums;
  }
  .clock span { display: block; margin-top: 8px; font-size: 17px; color: #92400e; }
  main.grid {
    position: relative;
    z-index: 2;
    height: 846px;
    padding: 18px 70px 0;
    display: grid;
    gap: 34px;
  }
  main.grid.count-1 { grid-template-columns: 1fr; }
  main.grid.count-2 { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  main.grid.count-4 { grid-template-columns: repeat(2, minmax(0, 1fr)); grid-auto-rows: 1fr; }
  main.grid.with-timers { height: 780px; }
  main.grid.with-timers.count-1 { height: 780px; }
  main.grid.with-epic { height: 780px; }
  main.grid.with-epic.count-1 { height: 780px; }
  main.grid.with-timers.with-epic { height: 716px; }
  main.grid.with-timers.with-epic.count-1 { height: 716px; }
  main.grid.with-guide { height: 774px; }
  main.grid.with-guide.count-1 { height: 774px; }
  main.grid.with-guide.with-timers, main.grid.with-guide.with-epic { height: 708px; }
  main.grid.with-guide.with-timers.count-1, main.grid.with-guide.with-epic.count-1 { height: 708px; }
  main.grid.with-guide.with-timers.with-epic { height: 644px; }
  main.grid.with-guide.with-timers.with-epic.count-1 { height: 644px; }
  .segment-guide {
    position: relative; z-index: 2;
    margin: 2px 70px 0; height: 72px;
    display: flex; align-items: center; gap: 18px;
    padding: 0 28px; border-radius: 22px;
    background: linear-gradient(120deg, rgba(255, 255, 255, .94), rgba(255, 247, 237, .92));
    border: 1.5px solid color-mix(in srgb, var(--seg) 32%, transparent);
    box-shadow: 0 10px 24px rgba(146, 64, 14, .08);
  }
  .segment-emoji {
    flex: none; width: 46px; height: 46px; border-radius: 16px;
    display: flex; align-items: center; justify-content: center;
    font-size: 26px; background: color-mix(in srgb, var(--seg) 16%, #fff);
  }
  .segment-copy strong {
    display: block; font-size: 22px; color: var(--seg); letter-spacing: 1px;
  }
  .segment-copy p { margin-top: 3px; font-size: 17px; color: #7c5a3a; }
  .timer-bar {
    position: relative; z-index: 2;
    margin: 6px 70px 0; height: 86px;
    display: flex; align-items: center; gap: 18px;
    background: linear-gradient(120deg, rgba(255, 255, 255, .92), rgba(255, 247, 237, .92));
    border: 2px solid rgba(251, 191, 36, .4);
    border-radius: 28px; padding: 0 26px;
    box-shadow: 0 16px 36px rgba(146, 64, 14, .12);
  }
  .timer-bar-label { flex: none; font-size: 22px; font-weight: 800; color: #b45309; letter-spacing: 1px; }
  .timer-chips { flex: 1; min-width: 0; display: flex; gap: 14px; }
  .timer-chip {
    flex: 1; min-width: 0; height: 60px;
    display: flex; align-items: center; gap: 10px;
    background: #fff; border: 1.5px solid #fde9cf; border-radius: 18px; padding: 0 16px;
    box-shadow: 0 6px 16px rgba(146, 64, 14, .06);
  }
  .timer-chip-emoji { font-size: 28px; flex: none; }
  .timer-chip strong {
    font-size: 24px; color: #7c2d12; min-width: 0;
    overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
  }
  .timer-chip em {
    margin-left: auto; font-style: normal; font-size: 18px; color: #a16207;
    white-space: nowrap; font-variant-numeric: tabular-nums;
  }
  .timer-end {
    flex: none; font-size: 16px; color: #b45309;
    background: #ffedd5; border-radius: 999px; padding: 4px 10px;
  }
  .epic-bar {
    position: relative; z-index: 2;
    margin: 6px 70px 0; height: 86px;
    display: flex; align-items: center; gap: 18px;
    background: linear-gradient(120deg, rgba(245, 243, 255, .95), rgba(237, 233, 254, .92));
    border: 2px solid rgba(167, 139, 250, .45);
    border-radius: 28px; padding: 0 26px;
    box-shadow: 0 16px 36px rgba(76, 29, 149, .12);
  }
  .epic-bar-label { flex: none; font-size: 22px; font-weight: 800; color: #6d28d9; letter-spacing: 1px; }
  .epic-bar-chip {
    flex: 1; min-width: 0; height: 60px;
    display: flex; align-items: center; gap: 10px;
    background: #fff; border: 1.5px solid #ede9fe; border-radius: 18px; padding: 0 16px;
    box-shadow: 0 6px 16px rgba(76, 29, 149, .06);
  }
  .epic-bar-emoji { font-size: 28px; flex: none; }
  .epic-bar-chip strong {
    font-size: 24px; color: #4c1d95; min-width: 0;
    overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
  }
  .epic-bar-chip em {
    margin-left: auto; font-style: normal; font-size: 18px; color: #7c3aed;
    white-space: nowrap; font-variant-numeric: tabular-nums;
  }
  .kid {
    position: relative;
    background: linear-gradient(180deg, rgba(255, 255, 255, .96), rgba(255, 251, 244, .9));
    border: 2px solid rgba(251, 191, 36, .3);
    border-radius: 40px;
    padding: 30px 36px 16px;
    box-shadow: 0 24px 54px rgba(146, 64, 14, .12);
    display: flex;
    flex-direction: column;
    min-width: 0;
    min-height: 0;
    overflow: hidden;
  }
  .kid::before {
    content: ''; position: absolute; left: 0; right: 0; top: 0; height: 10px;
    background: linear-gradient(90deg, var(--accent), #fbbf24 70%, #fde68a);
  }
  .kid::after {
    content: ''; position: absolute; right: -70px; top: -70px; width: 220px; height: 220px;
    border-radius: 999px; background: color-mix(in srgb, var(--accent) 12%, white); opacity: .7;
    pointer-events: none; z-index: 0;
  }
  .kid > * { position: relative; z-index: 1; }
  .count-1 .kid { padding: 34px 56px 24px; }
  .count-1 .avatar { width: 104px; height: 104px; font-size: 58px; border-radius: 30px; }
  .count-1 .kid-name h2 { font-size: 44px; }
  .count-1 .kid-name em { font-size: 20px; }
  .count-1 .percent strong { font-size: 58px; }
  .count-1 .percent span { font-size: 19px; }
  .count-1 .bar { height: 20px; margin-top: 16px; }
  .count-1 .stats { margin-top: 16px; }
  .count-1 .stats b { font-size: 34px; }
  .count-1 .stats span { font-size: 18px; }
  .count-1 .items { margin-top: 16px; gap: 12px 18px; grid-template-columns: repeat(3, minmax(0, 1fr)); }
  .count-1 .items li { font-size: 22px; padding: 10px 16px; border-radius: 16px; }
  .count-1 .item-emoji { font-size: 26px; }
  .count-1 .item-state { font-size: 17px; }
  .count-1 .award-row { font-size: 19px; padding: 10px 16px; margin-top: 12px; }
  .count-1 .goal-row { margin-top: 8px; gap: 8px; }
  .count-1 .goal { font-size: 17px; }
  .count-1 .goal-name { width: 280px; }

  .kid-head { display: flex; align-items: center; gap: 20px; position: relative; z-index: 1; }
  .avatar {
    width: 104px; height: 104px; border-radius: 32px;
    display: flex; align-items: center; justify-content: center;
    font-size: 58px; background: color-mix(in srgb, var(--accent) 16%, white);
    border: 2px solid color-mix(in srgb, var(--accent) 34%, white);
    box-shadow: 0 12px 26px color-mix(in srgb, var(--accent) 20%, transparent);
    flex: none;
  }
  .kid-name { flex: 1; min-width: 0; }
  .kid-name h2 { font-size: 44px; line-height: 1.15; color: #431407; letter-spacing: 1px; }
  .kid-name em {
    display: inline-block; margin-top: 8px; font-size: 17px; color: #a16207; font-style: normal;
    background: #fff7ed; border-radius: 999px; padding: 4px 12px;
  }
  .percent { text-align: right; flex: none; }
  .percent strong { display: block; font-size: 60px; line-height: 1; color: var(--accent); font-weight: 800; }
  .percent span { display: block; margin-top: 8px; font-size: 16px; color: #92400e; }
  .bar { margin-top: 20px; height: 18px; border-radius: 999px; background: #fde9cf; overflow: hidden; }
  .bar i { display: block; height: 100%; border-radius: 999px; background: linear-gradient(90deg, var(--accent), #fbbf24); }
  .kid-status {
    margin-top: 18px; padding: 12px 16px; border-radius: 18px;
    display: flex; align-items: center; justify-content: space-between; gap: 12px;
    background: #fff7ed; border: 1.5px dashed #fcd34d; font-size: 19px; color: #b45309;
  }
  .kid-status span { font-weight: 700; }
  .kid-status em { font-style: normal; font-size: 16px; color: #a16207; white-space: nowrap; }
  .kid-status.all-done { background: #f0fdf4; border-color: #86efac; color: #15803d; }
  .kid-status.all-done em { color: #15803d; }
  .stats { display: flex; gap: 12px; margin-top: 12px; }
  .stats > div {
    flex: 1; background: #fff8ec; border: 1.5px solid #fde9cf; border-radius: 18px; padding: 12px 14px;
    display: flex; flex-direction: column; gap: 4px;
  }
  .stats b { font-size: 30px; color: #7c2d12; }
  .stats span { font-size: 15px; color: #a16207; white-space: nowrap; }
  .epic-row { margin-top: 8px; display: grid; grid-template-columns: auto 1fr 1fr; align-items: center; gap: 8px; min-width: 0; }
  .epic-label {
    flex: none; font-size: 14px; font-weight: 800; color: #6d28d9;
    background: #f3e8ff; border: 1.5px solid #e9d5ff; border-radius: 999px; padding: 3px 10px;
  }
  .epic-chip {
    flex: 1; min-width: 0; overflow: hidden; display: flex; flex-direction: column; gap: 6px;
    background: #faf5ff; border: 1.5px solid #ede9fe; border-radius: 14px; padding: 7px 10px;
  }
  .epic-top { display: flex; align-items: center; gap: 7px; min-width: 0; }
  .epic-emoji { font-size: 18px; flex: none; }
  .epic-name {
    font-size: 15.5px; font-weight: 700; color: #5b21b6; flex: 1; min-width: 0;
    overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
  }
  .epic-done { font-size: 14.5px; color: #7c3aed; flex: none; font-variant-numeric: tabular-nums; }
  .epic-progress { width: 100%; height: 7px; border-radius: 999px; background: #ede9fe; overflow: hidden; }
  .epic-progress i { display: block; height: 100%; border-radius: 999px; background: linear-gradient(90deg, #8b5cf6, #c084fc); }
  .epic-chip em {
    flex: none; font-style: normal; font-size: 13px; color: #7c3aed; background: #f3e8ff;
    border-radius: 999px; padding: 2px 8px; max-width: 168px;
    overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
  }
  .wallet-row { margin-top: 8px; display: flex; gap: 10px; min-width: 0; }
  .wallet {
    flex: 1; min-width: 0; display: flex; align-items: center; gap: 8px;
    background: #fffdf8; border: 1.5px solid #f6e3c8; border-radius: 14px; padding: 7px 12px;
  }
  .wallet.redeem { background: #fff7ed; border-color: #fed7aa; }
  .wallet.cash { background: #f0fdfa; border-color: #99f6e4; }
  .wallet-emoji { font-size: 17px; flex: none; }
  .wallet-label { flex: none; font-size: 13.5px; font-weight: 700; color: #a16207; white-space: nowrap; }
  .wallet-main {
    flex: 1; min-width: 0; font-size: 15px; color: #7c2d12;
    overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
  }
  .wallet.cash .wallet-main { color: #115e59; }
  .wallet-cost {
    flex: none; font-size: 13px; color: #b45309; background: #ffedd5;
    border-radius: 999px; padding: 2px 9px; white-space: nowrap;
  }
  .wallet-today { flex: none; font-size: 12.5px; color: #0f766e; white-space: nowrap; }
  .count-1 .epic-row { margin-top: 14px; gap: 12px; }
  .count-1 .epic-label { font-size: 18px; padding: 5px 14px; }
  .count-1 .epic-chip { padding: 8px 14px; gap: 10px; }
  .count-1 .epic-emoji { font-size: 24px; }
  .count-1 .epic-name { font-size: 21px; max-width: 190px; }
  .count-1 .epic-done { font-size: 19px; }
  .count-1 .epic-progress { height: 10px; }
  .count-1 .epic-chip em { font-size: 16px; }
  .item-tag {
    flex: none; font-size: 12px; font-weight: 700; color: #b91c1c;
    background: #fee2e2; border: 1px solid #fecaca; border-radius: 999px; padding: 2px 7px;
  }
  .insight-row { margin-top: 8px; display: flex; gap: 10px; align-items: stretch; min-width: 0; }
  .insight-row .trend { flex: 1.2; min-width: 0; margin-top: 0; }
  .study-card {
    flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 3px;
    background: #f8fbff; border: 1.5px solid #dbeafe; border-radius: 16px; padding: 6px 12px;
  }
  .study-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
  .study-head b { font-size: 14px; color: #1d4ed8; }
  .study-count { font-size: 12px; color: #2563eb; background: #dbeafe; border-radius: 999px; padding: 2px 8px; }
  .study-title {
    font-size: 13px; color: #1e3a8a; overflow: hidden; text-overflow: ellipsis;
    white-space: nowrap; display: flex; align-items: center; gap: 6px;
  }
  .study-title em { flex: none; }
  .study-status {
    font-style: normal; font-size: 11px; border-radius: 999px; padding: 1px 6px;
  }
  .study-status.assigned { color: #b45309; background: #fef3c7; }
  .study-status.done { color: #15803d; background: #dcfce7; }
  .study-status.reviewed { color: #1d4ed8; background: #dbeafe; }
  .study-note {
    font-size: 11.5px; color: #475569; line-height: 1.3;
    overflow: hidden; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical;
  }
  .study-note.muted { color: #94a3b8; }
  .count-1 .insight-row { margin-top: 12px; }
  .trend {
    margin-top: 0; display: flex; align-items: flex-end; gap: 8px;
    background: #fffdf8; border: 1.5px solid #f6e3c8; border-radius: 16px; padding: 6px 14px 5px;
  }
  .trend-label { flex: none; font-size: 14px; color: #b45309; font-weight: 700; padding-bottom: 2px; }
  .trend-col { flex: 1; display: flex; flex-direction: column; align-items: center; gap: 1px; min-width: 0; }
  .trend-bar {
    width: 100%; height: 26px; display: flex; align-items: flex-end;
    background: #fdf1de; border-radius: 7px; overflow: hidden;
  }
  .trend-bar i { display: block; width: 100%; background: color-mix(in srgb, var(--accent) 65%, #fbbf24); border-radius: 7px; }
  .trend-col.today .trend-bar { background: #ffe4c4; box-shadow: inset 0 0 0 1.5px #fb923c; }
  .trend-col.today .trend-bar i { background: linear-gradient(180deg, #fb923c, #f97316); }
  .trend-col em { font-style: normal; font-size: 11px; color: #a16207; line-height: 1.1; }
  .trend-col b { font-size: 11px; color: #7c2d12; font-variant-numeric: tabular-nums; line-height: 1.1; }
  .trend-col.today em, .trend-col.today b { color: #c2410c; font-weight: 700; }
  .count-1 .trend { margin-top: 0; padding: 6px 16px 4px; }
  .count-1 .trend-bar { height: 36px; }
  .count-1 .trend-col em, .count-1 .trend-col b { font-size: 13px; }
  .items {
    list-style: none; margin-top: 8px; min-width: 0;
    display: grid; grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 8px 12px; align-content: start;
  }
  .items li {
    display: flex; align-items: center; gap: 8px;
    background: #fffdf8; border: 1.5px solid #f6e3c8; border-radius: 13px;
    padding: 7px 12px; font-size: 17px; min-width: 0;
  }
  .items li.done { background: #f0fdf4; border-color: #bbf7d0; }
  .item-emoji { font-size: 20px; flex: none; }
  .item-name { flex: 1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .item-state { font-size: 13.5px; color: #b45309; flex: none; }
  .items li.done .item-state { color: #15803d; font-weight: 700; }
  .items li.empty, .items li.more { justify-content: center; color: #a16207; font-size: 16px; }
  .tidy-row {
    margin-top: 8px; display: flex; align-items: center; gap: 10px; min-width: 0;
    background: linear-gradient(100deg, #fff7ed, #fff1f2);
    border: 1.5px solid rgba(249, 115, 22, .45); border-radius: 14px; padding: 8px 12px;
    box-shadow: 0 4px 10px rgba(194, 65, 12, .07);
  }
  .tidy-label {
    flex: none; font-size: 15px; font-weight: 800; color: #fff;
    background: linear-gradient(120deg, #f97316, #ef4444); border-radius: 999px; padding: 4px 12px;
    white-space: nowrap; box-shadow: 0 3px 8px rgba(239, 68, 68, .22);
  }
  .tidy-chips { flex: 1; min-width: 0; display: flex; align-items: center; gap: 7px; overflow: hidden; }
  .tidy-chip {
    flex: 0 1 auto; min-width: 0; display: inline-flex; align-items: center; gap: 5px;
    font-size: 14px; color: #7c2d12; background: #fff; border: 1px solid #fcd9b6;
    border-radius: 999px; padding: 4px 10px; white-space: nowrap;
    overflow: hidden; text-overflow: ellipsis;
  }
  .tidy-chip b { flex: none; font-size: 16px; }
  .tidy-chip em { flex: none; font-style: normal; font-size: 12.5px; color: #c2410c; font-weight: 700; }
  .tidy-more { color: #a16207; background: #fff7ed; }
  .count-1 .tidy-row { margin-top: 12px; padding: 10px 14px; }
  .count-1 .tidy-label { font-size: 18px; padding: 5px 14px; }
  .count-1 .tidy-chip { font-size: 16px; padding: 6px 12px; }
  .count-1 .tidy-chip em { font-size: 13.5px; }
  .award-row {
    margin-top: 6px; display: flex; align-items: center; gap: 8px; flex-wrap: wrap; min-width: 0;
    background: linear-gradient(120deg, #fff7ed, #fffbeb);
    border: 1.5px solid #fde9cf; border-radius: 16px; padding: 8px 14px; font-size: 16px;
  }
  .award-label { color: #b45309; font-weight: 700; }
  .award-row b { background: #ffedd5; color: #9a3412; border-radius: 999px; padding: 5px 13px; font-weight: 700; }
  .award-row em { color: #b45309; font-style: normal; }
  .goal-row { margin-top: 6px; display: flex; flex-direction: column; gap: 10px; min-width: 0; }
  .goal { display: flex; align-items: center; gap: 12px; font-size: 18px; min-width: 0; }
  .goal-name { width: 190px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: #7c2d12; }
  .goal-bar { flex: 1; min-width: 0; height: 10px; border-radius: 999px; background: #fde9cf; overflow: hidden; }
  .goal-bar i { display: block; height: 100%; background: var(--accent); border-radius: 999px; }
  .goal em { font-style: normal; color: #a16207; font-variant-numeric: tabular-nums; }
  main.empty-state {
    height: 856px; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 12px;
  }
  main.empty-state .empty-emoji { font-size: 120px; }
  main.empty-state h1 { font-size: 44px; color: #7c2d12; }
  main.empty-state p { font-size: 22px; color: #a16207; }
  footer {
    position: absolute; left: 64px; right: 64px; bottom: 22px;
    display: flex; align-items: center; justify-content: space-between; gap: 30px;
    font-size: 18px; color: #92400e; z-index: 2;
  }
  footer .quote {
    display: flex; align-items: baseline; gap: 10px; min-width: 0; flex: 1;
  }
  footer .quote-mark {
    font-family: "Songti SC", "SimSun", serif; font-size: 40px; line-height: 1;
    color: rgba(217, 119, 6, .65); flex: none;
  }
  footer .quote-text {
    font-family: "Songti SC", "SimSun", serif; font-size: 30px; line-height: 1.35;
    letter-spacing: 1.5px; color: #7c2d12; font-weight: 600;
    overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
  }
  footer .quote-source {
    flex: none; font-size: 17px; color: #a16207; opacity: .9;
  }
  footer .updated { font-variant-numeric: tabular-nums; opacity: .85; flex: none; }
</style>
</head>
<body>
  <span class="blob a"></span><span class="blob b"></span><span class="blob c"></span>
  <header class="top">
    <div class="brand">🌱 宝贝快长大</div>
    <div class="headline">
      <h1>今日打卡情况</h1>
      ${familyHtml ? familyHtml : '<p>看看宝贝今天又完成了哪些小目标</p>'}
    </div>
    <div class="clock">
      <strong>${dateText(data.now)}</strong>
      <span>${weekdayText(data.now)}</span>
    </div>
  </header>
  ${guideHtml}
  ${body}
  ${hasTimers ? renderTimerBar(timers) : ''}
  ${hasActiveEpic && activeEpic ? renderEpicBar(activeEpic) : ''}
  <footer>
    <div class="quote">
      <span class="quote-mark">“</span>
      <span class="quote-text">${escapeHtml(quote.text)}</span>
      <span class="quote-source">— ${escapeHtml(quoteSourceLine(quote))}</span>
    </div>
    <span class="updated">${
      extraKids > 0 ? `另有 ${extraKids} 位宝贝 · ` : ''
    }数据已同步 · 宝贝快长大</span>
  </footer>
</body>
</html>`
}


