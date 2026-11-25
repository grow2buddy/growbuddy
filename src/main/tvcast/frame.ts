/** 生成投屏到电视的今日打卡看板 HTML，由离屏窗口截图后以图片形式推送 */

export interface TvFrameItem {
  emoji: string
  name: string
  done: boolean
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
  /** 全部孩子数量，用于提示看板只展示其中两位 */
  totalChildren?: number
}

const WEEKDAYS = ['日', '一', '二', '三', '四', '五', '六']
const CHEERS = [
  '每一份坚持，都值得被看见。',
  '小小的坚持，正在悄悄变成大本领。',
  '今天的你，比昨天更棒一点点。',
  '慢慢来，你一直在往前长大。'
]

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

function safeColor(color: string): string {
  return /^#[0-9a-f]{3,8}$/i.test(color) ? color : '#f97316'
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
          <li class="${item.done ? 'done' : ''}">
            <span class="item-emoji">${escapeHtml(item.emoji)}</span>
            <span class="item-name">${escapeHtml(item.name)}</span>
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
          child.done >= child.total && child.total > 0
            ? '🎉 今天的项目全部完成'
            : `⏳ 还有 ${Math.max(0, child.total - child.done)} 项待完成`
        }</span>
        <em>${
          child.lastCheckinLabel ? `最近打卡 ${escapeHtml(child.lastCheckinLabel)}` : '今天还没打卡'
        }</em>
      </div>
      <div class="stats">
        <div><b>${child.done}/${child.total}</b><span>完成项目</span></div>
        <div><b>${child.streak}</b><span>连续打卡</span></div>
        <div><b>${child.weekCount}</b><span>本周打卡</span></div>
        <div><b>${child.awards.length}</b><span>今日勋章</span></div>
      </div>
      <ul class="items">${itemsHtml}${
        restItems > 0 ? `<li class="more">还有 ${restItems} 项…</li>` : ''
      }</ul>
      ${awardsHtml}
      ${goalsHtml}
    </section>`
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

export function buildTvFrameHtml(data: TvFrameData): string {
  const count = data.children.length
  const maxItems = count <= 1 ? 12 : 8
  const gridClass = count <= 1 ? 'count-1' : 'count-2'
  const cheer = CHEERS[data.now.getDate() % CHEERS.length]
  const timers = data.timers ?? []
  const hasTimers = timers.length > 0
  const extraKids = Math.max(0, (data.totalChildren ?? count) - count)
  const body = count
    ? `<main class="grid ${gridClass}${hasTimers ? ' with-timers' : ''}">${data.children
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
  .clock {
    text-align: right; padding: 14px 24px; border-radius: 26px;
    background: rgba(255, 255, 255, .72);
    border: 1.5px solid rgba(251, 191, 36, .32);
    box-shadow: 0 10px 24px rgba(146, 64, 14, .08);
  }
  .clock strong {
    display: block;
    font-size: 38px;
    line-height: 1;
    font-weight: 800;
    letter-spacing: 1px;
    color: #9a3412;
    font-variant-numeric: tabular-nums;
  }
  .clock span { display: block; margin-top: 8px; font-size: 18px; color: #92400e; }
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
  .kid {
    position: relative;
    background: linear-gradient(180deg, rgba(255, 255, 255, .96), rgba(255, 251, 244, .9));
    border: 2px solid rgba(251, 191, 36, .3);
    border-radius: 40px;
    padding: 34px 36px 26px;
    box-shadow: 0 24px 54px rgba(146, 64, 14, .12);
    display: flex;
    flex-direction: column;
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
  .count-1 .kid { padding: 46px 56px 34px; }
  .count-1 .avatar { width: 120px; height: 120px; font-size: 66px; border-radius: 34px; }
  .count-1 .kid-name h2 { font-size: 52px; }
  .count-1 .kid-name em { font-size: 22px; }
  .count-1 .percent strong { font-size: 72px; }
  .count-1 .percent span { font-size: 20px; }
  .count-1 .bar { height: 22px; margin-top: 24px; }
  .count-1 .stats { margin-top: 24px; }
  .count-1 .stats b { font-size: 40px; }
  .count-1 .stats span { font-size: 19px; }
  .count-1 .items { margin-top: 26px; gap: 14px 20px; grid-template-columns: repeat(3, minmax(0, 1fr)); }
  .count-1 .items li { font-size: 26px; padding: 14px 18px; border-radius: 18px; }
  .count-1 .item-emoji { font-size: 30px; }
  .count-1 .item-state { font-size: 19px; }
  .count-1 .award-row { font-size: 21px; padding: 14px 18px; margin-top: 24px; }
  .count-1 .goal { font-size: 20px; }
  .count-1 .goal-name { width: 320px; }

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
  .stats { display: flex; gap: 12px; margin-top: 18px; }
  .stats > div {
    flex: 1; background: #fff8ec; border: 1.5px solid #fde9cf; border-radius: 18px; padding: 12px 14px;
    display: flex; flex-direction: column; gap: 4px;
  }
  .stats b { font-size: 30px; color: #7c2d12; }
  .stats span { font-size: 15px; color: #a16207; white-space: nowrap; }
  .items {
    list-style: none; margin-top: 18px;
    display: grid; grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 12px 16px; align-content: start;
  }
  .items li {
    display: flex; align-items: center; gap: 10px;
    background: #fffdf8; border: 1.5px solid #f6e3c8; border-radius: 16px;
    padding: 11px 14px; font-size: 22px; min-width: 0;
  }
  .items li.done { background: #f0fdf4; border-color: #bbf7d0; }
  .item-emoji { font-size: 26px; flex: none; }
  .item-name { flex: 1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .item-state { font-size: 16px; color: #b45309; flex: none; }
  .items li.done .item-state { color: #15803d; font-weight: 700; }
  .items li.empty, .items li.more { justify-content: center; color: #a16207; font-size: 18px; }
  .award-row {
    margin-top: 16px; display: flex; align-items: center; gap: 10px; flex-wrap: wrap;
    background: linear-gradient(120deg, #fff7ed, #fffbeb);
    border: 1.5px solid #fde9cf; border-radius: 18px; padding: 12px 16px; font-size: 18px;
  }
  .award-label { color: #b45309; font-weight: 700; }
  .award-row b { background: #ffedd5; color: #9a3412; border-radius: 999px; padding: 5px 13px; font-weight: 700; }
  .award-row em { color: #b45309; font-style: normal; }
  .goal-row { margin-top: 12px; display: flex; flex-direction: column; gap: 10px; }
  .goal { display: flex; align-items: center; gap: 12px; font-size: 18px; }
  .goal-name { width: 230px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: #7c2d12; }
  .goal-bar { flex: 1; height: 10px; border-radius: 999px; background: #fde9cf; overflow: hidden; }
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
    display: flex; align-items: center; justify-content: space-between;
    font-size: 18px; color: #92400e; z-index: 2;
  }
  footer .cheer { letter-spacing: 1px; }
  footer .updated { font-variant-numeric: tabular-nums; opacity: .85; }
</style>
</head>
<body>
  <span class="blob a"></span><span class="blob b"></span><span class="blob c"></span>
  <header class="top">
    <div class="brand">🌱 宝贝快长大</div>
    <div class="headline">
      <h1>今日打卡情况</h1>
      <p>看看宝贝今天又完成了哪些小目标</p>
    </div>
    <div class="clock">
      <strong>${dateText(data.now)}</strong>
      <span>${weekdayText(data.now)}</span>
    </div>
  </header>
  ${body}
  ${hasTimers ? renderTimerBar(timers) : ''}
  <footer>
    <span class="cheer">${cheer}</span>
    <span class="updated">${
      extraKids > 0 ? `另有 ${extraKids} 位宝贝 · ` : ''
    }数据已同步 · 宝贝快长大</span>
  </footer>
</body>
</html>`
}
