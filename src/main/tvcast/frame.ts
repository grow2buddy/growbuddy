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
  name: string
  avatar: string
  color: string
  stageLabel: string
  done: number
  total: number
  percent: number
  streak: number
  items: TvFrameItem[]
  awards: TvFrameAward[]
  goals: TvFrameGoal[]
}

export interface TvFrameData {
  now: Date
  children: TvFrameChild[]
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

function clockText(now: Date): string {
  return `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`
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

function renderChild(child: TvFrameChild, index: number, compact: boolean): string {
  const percent = percentText(child.percent)
  const maxItems = compact ? 4 : 10
  const items = child.items.slice(0, maxItems)
  const restItems = Math.max(0, child.items.length - items.length)
  const awards = child.awards.slice(0, compact ? 2 : 4)
  const restAwards = Math.max(0, child.awards.length - awards.length)
  const goals = child.goals.slice(0, compact ? 1 : 2)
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
    <section class="kid${compact ? ' compact' : ''}" style="--accent:${accent}; animation-delay:${index * 80}ms">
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
      <div class="stats">
        <div><b>${child.done}/${child.total}</b><span>完成项目</span></div>
        <div><b>${child.streak}</b><span>连续打卡</span></div>
        <div><b>${child.awards.length}</b><span>今日勋章</span></div>
      </div>
      <ul class="items">${itemsHtml}${
        restItems > 0 ? `<li class="more">还有 ${restItems} 项…</li>` : ''
      }</ul>
      ${awardsHtml}
      ${goalsHtml}
    </section>`
}

export function buildTvFrameHtml(data: TvFrameData): string {
  const count = data.children.length
  const compact = count >= 3
  const gridClass = count <= 1 ? 'count-1' : count === 2 ? 'count-2' : 'count-4'
  const cheer = CHEERS[data.now.getDate() % CHEERS.length]
  const body = count
    ? `<main class="grid ${gridClass}">${data.children
        .map((child, index) => renderChild(child, index, compact))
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
    height: 132px;
    padding: 28px 64px 0;
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    position: relative;
    z-index: 2;
  }
  .brand { font-size: 30px; font-weight: 800; letter-spacing: 2px; color: #b45309; }
  .headline { text-align: center; margin-top: 2px; }
  .headline h1 { font-size: 40px; letter-spacing: 4px; color: #7c2d12; }
  .headline p { margin-top: 8px; font-size: 20px; color: #a16207; letter-spacing: 2px; }
  .clock { text-align: right; }
  .clock strong {
    display: block;
    font-size: 46px;
    line-height: 1;
    font-weight: 800;
    letter-spacing: 2px;
    color: #9a3412;
    font-variant-numeric: tabular-nums;
  }
  .clock span { display: block; margin-top: 10px; font-size: 20px; color: #92400e; }
  main.grid {
    position: relative;
    z-index: 2;
    height: 856px;
    padding: 18px 64px 0;
    display: grid;
    gap: 26px;
  }
  main.grid.count-1 { grid-template-columns: 1fr; }
  main.grid.count-2 { grid-template-columns: repeat(2, 1fr); }
  main.grid.count-4 { grid-template-columns: repeat(2, 1fr); grid-auto-rows: 1fr; }
  .kid {
    background: rgba(255, 255, 255, .84);
    border: 2px solid rgba(251, 191, 36, .28);
    border-radius: 34px;
    padding: 28px 32px 22px;
    box-shadow: 0 18px 42px rgba(146, 64, 14, .10);
    display: flex;
    flex-direction: column;
    min-height: 0;
    overflow: hidden;
  }
  .count-1 .kid { padding: 40px 52px 30px; }
  .count-1 .avatar { width: 120px; height: 120px; font-size: 66px; border-radius: 34px; }
  .count-1 .kid-name h2 { font-size: 52px; }
  .count-1 .kid-name em { font-size: 22px; }
  .count-1 .percent strong { font-size: 72px; }
  .count-1 .percent span { font-size: 20px; }
  .count-1 .bar { height: 22px; margin-top: 24px; }
  .count-1 .stats { margin-top: 24px; }
  .count-1 .stats b { font-size: 40px; }
  .count-1 .stats span { font-size: 19px; }
  .count-1 .items { margin-top: 26px; gap: 14px 20px; }
  .count-1 .items li { font-size: 26px; padding: 14px 18px; border-radius: 18px; }
  .count-1 .item-emoji { font-size: 30px; }
  .count-1 .item-state { font-size: 19px; }
  .count-1 .award-row { font-size: 21px; padding: 14px 18px; margin-top: 24px; }
  .count-1 .goal { font-size: 20px; }
  .count-1 .goal-name { width: 320px; }

  .kid.compact { padding: 18px 24px 14px; border-radius: 28px; }
  .kid.compact .avatar { width: 64px; height: 64px; border-radius: 20px; font-size: 36px; }
  .kid.compact .kid-name h2 { font-size: 30px; }
  .kid.compact .kid-name em { font-size: 15px; margin-top: 3px; }
  .kid.compact .percent strong { font-size: 40px; }
  .kid.compact .percent span { font-size: 14px; margin-top: 4px; }
  .kid.compact .bar { height: 10px; margin-top: 12px; }
  .kid.compact .stats { margin-top: 12px; gap: 10px; }
  .kid.compact .stats > div { padding: 8px 10px; }
  .kid.compact .stats b { font-size: 24px; }
  .kid.compact .stats span { font-size: 14px; }
  .kid.compact .items { margin-top: 12px; gap: 8px 10px; }
  .kid.compact .items li { padding: 6px 10px; font-size: 18px; border-radius: 12px; }
  .kid.compact .item-emoji { font-size: 20px; }
  .kid.compact .item-state { font-size: 14px; }
  .kid.compact .award-row { margin-top: 10px; padding: 6px 10px; font-size: 15px; }
  .kid.compact .goal-row { margin-top: 8px; gap: 6px; }
  .kid.compact .goal { font-size: 15px; }
  .kid.compact .goal-name { width: 180px; }

  .kid-head { display: flex; align-items: center; gap: 18px; }
  .avatar {
    width: 86px; height: 86px; border-radius: 26px;
    display: flex; align-items: center; justify-content: center;
    font-size: 48px; background: color-mix(in srgb, var(--accent) 16%, white);
    border: 2px solid color-mix(in srgb, var(--accent) 30%, white);
    flex: none;
  }
  .kid-name { flex: 1; min-width: 0; }
  .kid-name h2 { font-size: 38px; line-height: 1.15; color: #431407; }
  .kid-name em { display: block; margin-top: 6px; font-size: 18px; color: #a16207; font-style: normal; }
  .percent { text-align: right; flex: none; }
  .percent strong { display: block; font-size: 52px; line-height: 1; color: var(--accent); font-weight: 800; }
  .percent span { display: block; margin-top: 8px; font-size: 17px; color: #92400e; }
  .bar { margin-top: 18px; height: 16px; border-radius: 999px; background: #fde9cf; overflow: hidden; }
  .bar i { display: block; height: 100%; border-radius: 999px; background: linear-gradient(90deg, var(--accent), #fbbf24); }
  .stats { display: flex; gap: 14px; margin-top: 18px; }
  .stats > div {
    flex: 1; background: #fff8ec; border-radius: 18px; padding: 12px 14px;
    display: flex; flex-direction: column; gap: 4px;
  }
  .stats b { font-size: 30px; color: #7c2d12; }
  .stats span { font-size: 16px; color: #a16207; }
  .items {
    list-style: none; margin-top: 18px;
    display: grid; grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 10px 14px; align-content: start;
  }
  .items li {
    display: flex; align-items: center; gap: 10px;
    background: #fffdf8; border: 1.5px solid #f6e3c8; border-radius: 14px;
    padding: 9px 12px; font-size: 21px; min-width: 0;
  }
  .items li.done { background: #f0fdf4; border-color: #bbf7d0; }
  .item-emoji { font-size: 24px; flex: none; }
  .item-name { flex: 1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .item-state { font-size: 16px; color: #b45309; flex: none; }
  .items li.done .item-state { color: #15803d; font-weight: 700; }
  .items li.empty, .items li.more { justify-content: center; color: #a16207; font-size: 18px; }
  .award-row {
    margin-top: 16px; display: flex; align-items: center; gap: 10px; flex-wrap: wrap;
    background: #fff7ed; border-radius: 16px; padding: 10px 14px; font-size: 18px;
  }
  .award-label { color: #b45309; font-weight: 700; }
  .award-row b { background: #ffedd5; color: #9a3412; border-radius: 999px; padding: 4px 12px; font-weight: 700; }
  .award-row em { color: #b45309; font-style: normal; }
  .goal-row { margin-top: 12px; display: flex; flex-direction: column; gap: 8px; }
  .goal { display: flex; align-items: center; gap: 12px; font-size: 17px; }
  .goal-name { width: 240px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: #7c2d12; }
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
  <footer>
    <span class="cheer">${cheer}</span>
    <span class="updated">更新于 ${clockText(data.now)} · 宝贝快长大</span>
  </footer>
</body>
</html>`
}
