import { useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import {
  MOON_CROSS,
  MOON_EVENTS,
  MOON_PEOPLE,
  MOON_PLACES,
  MOON_QUESTIONS,
  MOON_RELATIONS,
  MOON_THINGS,
  MOON_THREADS,
  MOON_TRUTHS,
  MOON_WORKS,
  MOON_XIAONIAN,
  bookIndex,
  evidenceBadge,
  evidenceOfPerson,
  type MoonPerson
} from '@shared/moon'
import { filterPeople, searchRows, xiaonianId } from '../../lib/epics/moon'
import { MoonArt } from './MoonArt'

interface MoonAtlasProps {
  /** 已经认过的人（玩过那一格就算） */
  unlocked: Set<string>
  /** 已经点亮的小年形态 */
  owned: Set<string>
  onClose: () => void
  /** 从长河边某颗星进来时，直接停在那一个页签 */
  initialTab?: MoonAtlasTab
}

type TabId =
  | 'people'
  | 'xiaonian'
  | 'truth'
  | 'question'
  | 'thing'
  | 'event'
  | 'place'
  | 'relation'
  | 'work'
  | 'thread'
  | 'cross'

export type MoonAtlasTab = TabId

interface AtlasRow {
  key: string
  title: string
  meta?: string
  tag?: string
  body?: string
  locked?: boolean
  fields?: [string, string][]
  /** 有立绘/插画的条目：列表缩略图 + 详情大图 */
  art?: { kind: 'people' | 'xiaonian'; id: string; alt: string }
}

const TABS: { id: TabId; label: string; emoji: string; count: number }[] = [
  { id: 'people', label: '人名图鉴', emoji: '🪪', count: MOON_PEOPLE.length },
  { id: 'xiaonian', label: '小年图鉴', emoji: '🐾', count: MOON_XIAONIAN.length },
  { id: 'truth', label: '真假', emoji: '⚖️', count: MOON_TRUTHS.length },
  { id: 'question', label: '疑问', emoji: '❓', count: MOON_QUESTIONS.length },
  { id: 'thing', label: '器物', emoji: '🏺', count: MOON_THINGS.length },
  { id: 'event', label: '事件', emoji: '📌', count: MOON_EVENTS.length },
  { id: 'place', label: '地点', emoji: '📍', count: MOON_PLACES.length },
  { id: 'relation', label: '关系', emoji: '🔗', count: MOON_RELATIONS.length },
  { id: 'work', label: '作品', emoji: '📖', count: MOON_WORKS.length },
  { id: 'thread', label: '三条纵线', emoji: '🧵', count: MOON_THREADS.length },
  { id: 'cross', label: '通栏卡', emoji: '🗂️', count: MOON_CROSS.length }
]

const CHIPS: Record<TabId, string[]> = {
  people: ['全部', '认得', '听过', '陌生', '中国', '欧洲', '已认', '未认'],
  xiaonian: ['全部', '已点亮', '未点亮'],
  truth: ['全部', '传说', '存疑', '确有其事'],
  question: ['全部'],
  thing: ['全部', '卷一', '卷二', '卷三', '卷四', '卷五', '卷六', '卷七', '卷八', '卷九', '卷十', '卷十一', '卷十二'],
  event: ['全部', '一洲', '一国', '一城'],
  place: ['全部', '卷一', '卷二', '卷三', '卷四', '卷五', '卷六', '卷七', '卷八', '卷九', '卷十', '卷十一', '卷十二'],
  relation: ['全部', '人物—事件', '人物—人物', '事件—事件'],
  work: ['全部', '抄本残片', '原件', '不在了'],
  thread: ['全部', '科技', '经济', '精神'],
  cross: ['全部', '吃什么', '用什么', '谁说了算']
}

/** 依据等级：一手 / 二手 / 仅传说，顺带把和真假档打架的地方标出来 */
function evidenceField(person: MoonPerson): string {
  const evidence = evidenceOfPerson(person)
  const flag = evidence.flags.length ? `｜${evidence.flags.join('；')}` : ''
  const refs = evidence.refs.length ? `｜外部引用 ${evidence.refs.length} 条` : ''
  return `${evidenceBadge(evidence)}｜${evidence.reason}${flag}${refs}`
}

function personRow(person: MoonPerson, unlocked: Set<string>): AtlasRow {
  const known = unlocked.has(person.id)
  if (!known) {
    return {
      key: person.id,
      title: '❔ 还没认出来',
      meta: `${person.volume}卷·${person.slot} 格里的一个人`,
      locked: true,
      body: '认完这一格的四个人，这张卡就翻开了。'
    }
  }
  return {
    key: person.id,
    title: person.name,
    meta: `${person.life} · ${person.blurb}`,
    tag: person.tier,
    body: person.civ,
    art: { kind: 'people', id: person.id, alt: `${person.name}的画像` },
    fields: [
      ['编号', `${person.id}（卷${person.volume}·${person.slot}）`],
      ['名字与生卒', `${person.name}｜${person.life}`],
      ['一句身份', person.blurb],
      ['谜面', person.riddle.join(' / ')],
      ['反转行', person.twist || '—'],
      ['三档提示', person.hints.join(' / ')],
      ['同期同框', person.peers.join('、')],
      ['文明 / 声音家族', `${person.civ} · ${person.voice}`],
      ['出处', person.source ? `${person.source.title}（${person.source.nature}）` : '—'],
      ['依据等级', evidenceField(person)],
      ['能证明什么', person.source?.provable ?? '—'],
      ['不能证明什么', person.source?.notProvable ?? '—'],
      ['真假图鉴', person.truth ? `${person.truth.claim} → ${person.truth.verdict}｜${person.truth.truth}` : '—']
    ]
  }
}

function buildRows(tab: TabId, chip: string, keyword: string, unlocked: Set<string>, owned: Set<string>): AtlasRow[] {
  if (tab === 'people') {
    let people = MOON_PEOPLE
    if (chip === '已认') people = people.filter((person) => unlocked.has(person.id))
    else if (chip === '未认') people = people.filter((person) => !unlocked.has(person.id))
    else if (['认得', '听过', '陌生'].includes(chip)) people = people.filter((person) => person.tier === chip)
    else if (chip !== '全部') people = people.filter((person) => person.civ === chip || person.civ.includes(chip))
    people = filterPeople(people, { keyword })
    return people.map((person) => personRow(person, unlocked))
  }
  if (tab === 'xiaonian') {
    const rows = searchRows(
      MOON_XIAONIAN.filter((item) =>
        chip === '全部' ? true : chip === '已点亮' ? owned.has(xiaonianId(item.id)) : !owned.has(xiaonianId(item.id))
      ),
      keyword,
      (item) => [item.form, item.look, item.teacher, item.vessel]
    )
    return rows.map((item) => {
      const lit = owned.has(xiaonianId(item.id))
      return {
        key: item.id,
        title: lit ? item.form : `❔ ${item.vessel}·未点亮`,
        meta: `卷${item.volume}·${item.slot} · ${item.action}`,
        tag: lit ? '已点亮' : undefined,
        locked: !lit,
        art: lit ? { kind: 'xiaonian', id: item.id, alt: `小年：${item.form}` } : undefined,
        body: lit ? item.look : '过关后小年才换这一身。',
        fields: lit
          ? [
              ['形态', item.form],
              ['时代器物', item.vessel],
              ['阶段动作', item.action],
              ['本领从谁学来', item.teacher],
              ['这一身的样子', item.look]
            ]
          : undefined
      }
    })
  }
  if (tab === 'truth') {
    const rows = searchRows(
      MOON_TRUTHS.filter((item) => chip === '全部' || item.verdict === chip),
      keyword,
      (item) => [item.person, item.claim, item.truth, item.kind]
    )
    return rows.map((item) => ({
      key: item.id,
      title: `${item.person}：${item.claim}`,
      meta: item.truth,
      tag: item.verdict,
      body: item.kind,
      fields: [
        ['编号', item.id],
        ['人物', item.person],
        ['传说怎么说', item.claim],
        ['史实是什么', item.truth],
        ['判定', `${item.verdict}｜${item.kind}`]
      ]
    }))
  }
  if (tab === 'question') {
    const rows = searchRows(MOON_QUESTIONS, keyword, (item) => [item.question, item.why, ...item.views])
    return rows.map((item) => ({
      key: item.id,
      title: item.question,
      meta: `${item.at} · 为什么定不下来：${item.why}`,
      tag: '只摆说法',
      fields: [
        ['编号', item.id],
        ['这一格', item.at],
        ['问题', item.question],
        ...item.views.map((view, index) => [`说法${['一', '二', '三'][index] ?? index + 1}`, view] as [string, string]),
        ['为什么定不下来', item.why],
        ['关联人物', item.person]
      ]
    }))
  }
  if (tab === 'thing') {
    const rows = searchRows(
      MOON_THINGS.filter((item) => chip === '全部' || item.volume === chip),
      keyword,
      (item) => [item.name, item.solves, item.today]
    )
    return rows.map((item) => ({
      key: item.id,
      title: item.name,
      meta: item.solves,
      tag: item.volume,
      body: item.today,
      fields: [
        ['编号', item.id],
        ['卷', item.volume],
        ['器物', item.name],
        ['它解决了什么', item.solves],
        ['今天在哪儿', item.today],
        ['备注', item.note]
      ]
    }))
  }
  if (tab === 'event') {
    const rows = searchRows(
      MOON_EVENTS.filter((item) => chip === '全部' || item.radius === chip),
      keyword,
      (item) => [item.title, item.year, item.place, item.why, item.tag]
    )
    return rows.map((item) => ({
      key: item.id,
      title: item.title,
      meta: `${item.year} · ${item.place}`,
      tag: item.radius,
      body: item.why,
      fields: [
        ['编号', item.id],
        ['这一格', item.at],
        ['事件', item.title],
        ['年份', item.year],
        ['地方', item.place],
        ['影响半径', item.radius],
        ['为什么值得记', item.why],
        ['关联人物', item.person],
        ['标签', item.tag]
      ]
    }))
  }
  if (tab === 'place') {
    const rows = searchRows(
      MOON_PLACES.filter((item) => chip === '全部' || item.volume === chip),
      keyword,
      (item) => [item.name, item.modern, item.today]
    )
    return rows.map((item) => ({
      key: item.id,
      title: `${item.name} → ${item.modern}`,
      meta: item.today,
      tag: item.volume,
      body: `${item.lat}, ${item.lng}`,
      fields: [
        ['编号', item.id],
        ['卷', item.volume],
        ['当时地名', item.name],
        ['今日地名', item.modern],
        ['坐标', `${item.lat}, ${item.lng}`],
        ['今天还看得到什么', item.today],
        ['相关事件', item.events]
      ]
    }))
  }
  if (tab === 'relation') {
    const rows = searchRows(
      MOON_RELATIONS.filter((item) => chip === '全部' || item.type === chip),
      keyword,
      (item) => [item.a, item.b, item.sentence]
    )
    return rows.map((item) => ({
      key: item.id,
      title: item.sentence,
      meta: `${item.a} × ${item.b}`,
      tag: item.type.replace('人物', '人').replace('事件', '事'),
      body: item.from,
      fields: [
        ['编号', item.id],
        ['类型', item.type],
        ['甲', item.a],
        ['乙', item.b],
        ['关系一句话', item.sentence],
        ['出处', item.from]
      ]
    }))
  }
  if (tab === 'work') {
    const rows = searchRows(
      MOON_WORKS.filter((item) => {
        if (chip === '全部') return true
        if (chip === '原件') return item.original.includes('原件')
        if (chip === '不在了') return !item.original.includes('原件') && !item.original.includes('残片')
        return item.original.includes(chip)
      }),
      keyword,
      (item) => [item.person, item.title, item.what, item.where, item.original]
    )
    return rows.map((item) => ({
      key: item.id,
      title: item.title,
      meta: `${item.person} · ${item.what}`,
      tag: item.original,
      body: item.where,
      fields: [
        ['编号', item.id],
        ['人物', item.person],
        ['作品', item.title],
        ['它是什么', item.what],
        ['现在在哪儿', item.where],
        ['还是不是原来那件', item.original]
      ]
    }))
  }
  if (tab === 'thread') {
    const rows = searchRows(
      MOON_THREADS.filter((item) => chip === '全部' || item.line === chip),
      keyword,
      (item) => [item.sentence, item.change, item.keywords, item.at]
    )
    return rows.map((item, index) => ({
      key: `${item.at}-${item.line}-${index}`,
      title: item.sentence,
      meta: `${item.at} · ${item.line} · ${item.change}`,
      tag: item.line,
      body: item.keywords,
      fields: [
        ['时刻', item.at],
        ['纵线', item.line],
        ['一句话', item.sentence],
        ['和上一次比', item.change],
        ['关键词', item.keywords]
      ]
    }))
  }
  const rows = searchRows(
    MOON_CROSS.filter((item) => chip === '全部' || item.kind === chip),
    keyword,
    (item) => [item.sentence, item.items, item.kind]
  )
  return rows.map((item, index) => ({
    key: `${item.volume}-${item.kind}-${index}`,
    title: item.sentence,
    meta: `第${bookIndex(`第${item.volume}册`)}册 · ${item.kind}`,
    tag: item.kind,
    body: item.items,
    fields: [
      ['卷', item.volume],
      ['卡类', item.kind],
      ['一句话', item.sentence],
      ['摊开看', item.items]
    ]
  }))
}

export function MoonAtlas({ unlocked, owned, onClose, initialTab = 'people' }: MoonAtlasProps) {
  const [tab, setTab] = useState<TabId>(initialTab)
  const [chip, setChip] = useState('全部')
  const [keyword, setKeyword] = useState('')
  const [picked, setPicked] = useState<string | null>(null)

  const rows = useMemo(
    () => buildRows(tab, chip, keyword, unlocked, owned),
    [tab, chip, keyword, unlocked, owned]
  )
  const detail = rows.find((row) => row.key === picked) ?? null
  const knownCount = MOON_PEOPLE.filter((person) => unlocked.has(person.id)).length

  function switchTab(next: TabId) {
    setTab(next)
    setChip('全部')
    setKeyword('')
    setPicked(null)
  }

  return createPortal(
    <div className="moon-atlas" role="dialog" aria-modal="true" data-testid="moon-atlas">
      <div className="moon-atlas-panel">
        <header className="moon-atlas-head">
          <div>
            <strong>同一轮月亮下 · 图鉴馆</strong>
            <span>
              人名 {knownCount} / {MOON_PEOPLE.length} · 小年 {owned.size} / {MOON_XIAONIAN.length} · 二十四格
            </span>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="关闭图鉴馆">
            ✕
          </button>
        </header>

        <nav className="moon-atlas-tabs" aria-label="图鉴分类">
          {TABS.map((item) => (
            <button
              key={item.id}
              type="button"
              className={`moon-atlas-tab${item.id === tab ? ' is-active' : ''}`}
              onClick={() => switchTab(item.id)}
              data-testid={`moon-tab-${item.id}`}
            >
              <span aria-hidden="true">{item.emoji}</span>
              {item.label}
              <em>{item.count}</em>
            </button>
          ))}
        </nav>

        <div className="moon-atlas-filters">
          <input
            className="moon-atlas-search"
            value={keyword}
            placeholder="搜名字、说的话、地方……"
            onChange={(event) => setKeyword(event.target.value)}
            data-testid="moon-atlas-search"
          />
          <div className="moon-atlas-chips">
            {CHIPS[tab].map((item) => (
              <button
                key={item}
                type="button"
                className={`moon-chip${item === chip ? ' is-active' : ''}`}
                onClick={() => setChip(item)}
              >
                {item}
              </button>
            ))}
          </div>
        </div>

        <div className={`moon-atlas-body${tab === 'xiaonian' ? ' is-gallery' : ''}`}>
          <div className={`moon-atlas-list${tab === 'xiaonian' ? ' is-gallery' : ''}`} data-testid="moon-atlas-list">
            {rows.length === 0 ? <p className="empty-hint">这一档还没有条目。</p> : null}
            {tab === 'xiaonian'
              ? rows.map((row) => (
                  <button
                    key={row.key}
                    type="button"
                    className={`moon-atlas-row moon-xiaonian-panel${row.locked ? ' is-locked' : ''}${
                      row.key === picked ? ' is-picked' : ''
                    }`}
                    onClick={() => setPicked(row.key)}
                  >
                    <span className="moon-xiaonian-window">
                      <MoonArt
                        kind="xiaonian"
                        id={row.art?.id ?? row.key}
                        alt={row.art?.alt ?? row.title}
                        hidden={row.locked}
                        className="moon-xiaonian-img"
                        fallback="🐾"
                      />
                    </span>
                    <span className="moon-xiaonian-plate">
                      <b>{row.title}</b>
                      <em>{row.meta}</em>
                    </span>
                  </button>
                ))
              : rows.map((row) => (
                  <button
                    key={row.key}
                    type="button"
                    className={`moon-atlas-row${row.locked ? ' is-locked' : ''}${row.key === picked ? ' is-picked' : ''}${
                      row.art ? ' has-art' : ''
                    }`}
                    onClick={() => setPicked(row.key)}
                  >
                    {row.art ? (
                      <MoonArt
                        kind={row.art.kind}
                        id={row.art.id}
                        alt={row.art.alt}
                        className="moon-atlas-thumb"
                        fallback={row.art.kind === 'people' ? '🌙' : '🐾'}
                      />
                    ) : null}
                    <strong>{row.title}</strong>
                    {row.meta ? <span>{row.meta}</span> : null}
                    <div className="moon-atlas-row-foot">
                      {row.tag ? <b>{row.tag}</b> : null}
                      {row.body ? <em>{row.body}</em> : null}
                    </div>
                  </button>
                ))}
          </div>

          <aside className="moon-atlas-detail">
            {detail ? (
              <>
                {detail.art ? (
                  <MoonArt
                    kind={detail.art.kind}
                    id={detail.art.id}
                    alt={detail.art.alt}
                    className="moon-atlas-figure"
                    fallback={detail.art.kind === 'people' ? '🌙' : '🐾'}
                  />
                ) : null}
                <h3>{detail.title}</h3>
                {detail.meta ? <p className="moon-atlas-detail-meta">{detail.meta}</p> : null}
                {detail.fields ? (
                  <dl>
                    {detail.fields.map(([label, value]) => (
                      <div key={label}>
                        <dt>{label}</dt>
                        <dd>{value}</dd>
                      </div>
                    ))}
                  </dl>
                ) : (
                  <p className="empty-hint">{detail.body}</p>
                )}
              </>
            ) : (
              <div className="moon-atlas-empty">
                <span aria-hidden="true">🌙</span>
                {keyword.trim() || chip !== '全部' ? (
                  <>
                    <p>按现在这个搜索词和筛选，一条都没剩下。</p>
                    <p className="moon-atlas-tip">换个词，或点「全部」把它们放回来。</p>
                  </>
                ) : (
                  <>
                    <p>点左边任意一条，这里会摊开它的全部内容。</p>
                    <p className="moon-atlas-tip">
                      图鉴一共十一本：认人的那本跟着关卡长；另外几本是工具书，想到就翻。
                    </p>
                  </>
                )}
              </div>
            )}
          </aside>
        </div>
      </div>
    </div>,
    document.body
  )
}
