import { useMemo, useState, type ReactNode } from 'react'
import type { EpicPack, EpicStage } from '@shared/epic'
import { useApp } from '../../store'
import {
  availability,
  chapterViews,
  completedStageIds,
  getEnrollment,
  pendingStageIds,
  recordsOf,
  titleStates
} from '../../lib/epics/progress'
import { hardwareMainStages, hardwareOshwStageIds } from '../../lib/hardware/progress'
import { workImageSrc } from '../../lib/image'
import { childActivityRestriction } from '../../lib/schedule'
import { EpicStageModal } from '../epic/EpicStageModal'
import { HardwareStageModal } from './HardwareStageModal'
import { DevicePanel } from './DevicePanel'
import { prerequisiteSummary } from './helpers'

export function HardwareSafetyCard() {
  return (
    <section className="hw-safety-card" aria-label="工坊安全红线">
      <div className="hw-safety-badge" aria-hidden="true">⚡</div>
      <div>
        <span className="hw-kicker">开工前先读 · 家长与孩子一起确认</span>
        <h3>安全比点亮更重要</h3>
        <ul>
          <li><strong>只用 3.3V / 5V</strong>，不碰 220V、墙壁插座与裸锂电池。</li>
          <li><strong>先拔 USB 再接线</strong>；LED 串 220Ω–1kΩ 电阻，上电前查正负极。</li>
          <li>水泵、舵机、灯带独立 5V 供电并共地；水与主板、USB 口分开。</li>
          <li>发热、异味、冒烟立即断电，不触摸，交给家长；摄像头不拍卧室与邻居。</li>
        </ul>
      </div>
    </section>
  )
}

export function HardwareWorkshop({ pack, packSwitch }: { pack: EpicPack; packSwitch: ReactNode }) {
  const { data, actions } = useApp()
  const [playing, setPlaying] = useState<EpicStage | null>(null)
  const [devicesOpen, setDevicesOpen] = useState(false)
  const child = data?.children.find((item) => item.id === data.activeChildId) ?? null
  const enrollment = data && child ? getEnrollment(data, child.id, pack.id) : undefined
  const band = enrollment?.stageBand ?? child?.stage ?? 'lower'
  const records = useMemo(() => data && child ? recordsOf(data, child.id, pack.id) : [], [data, child, pack.id])
  const completed = useMemo(() => data && child ? completedStageIds(data, child.id, pack.id) : new Set<string>(), [data, child, pack.id])
  const pending = useMemo(() => data && child ? pendingStageIds(data, child.id, pack.id) : new Set<string>(), [data, child, pack.id])
  const open = useMemo(() => availability(pack, band, completed, records), [pack, band, completed, records])
  const views = useMemo(() => chapterViews(pack, band, completed, records), [pack, band, completed, records])
  const titles = useMemo(() => titleStates(pack, band, completed, records), [pack, band, completed, records])
  const main = hardwareMainStages(pack)
  const oshwIds = hardwareOshwStageIds(pack)
  const mainDone = main.filter((stage) => completed.has(stage.id)).length
  const oshwDone = oshwIds.filter((id) => completed.has(id)).length
  const mainViews = views.flatMap((view) => {
    const stages = view.stages.filter((stage) => !stage.hardware?.oshw)
    return stages.length ? [{ ...view, stages }] : []
  })
  const oshwViews = views.flatMap((view) => {
    const stages = view.stages.filter((stage) => Boolean(stage.hardware?.oshw))
    return stages.length ? [{ ...view, stages }] : []
  })

  function startStage(stage: EpicStage) {
    if (!data) return
    const restriction = import.meta.env.DEV ? null : childActivityRestriction(data.settings)
    if (restriction) {
      actions.showToast(restriction)
      return
    }
    setPlaying(stage)
  }

  if (!data || !child) return null

  if (!enrollment) {
    return (
      <div className={`page epics-page hardware-workshop skin-${pack.skin}`} data-testid="hardware-workshop">
        {packSwitch}
        <section className="hw-opening">
          <div className="hw-opening-main">
            <span className="hw-kicker">实物史诗 · 全体孩子同一套教程</span>
            <div className="hw-opening-title"><span aria-hidden="true">{pack.emoji}</span><div><h2>{pack.title}</h2><p>{pack.subtitle}</p></div></div>
            <p>从断电接线、读传感到做出家庭装置。没有器件也能走学习演示与图纸作品路线，但不会伪装成设备在线或真实运行。</p>
            <div className="hw-opening-counts"><span><strong>{main.length}</strong> 关主线</span><span><strong>{oshwIds.length}</strong> 关开源造物 B 轨道</span><span><strong>4</strong> 档亲子协助</span></div>
            <button type="button" className="btn primary large" onClick={() => actions.startEpic(pack.id)} data-testid="start-epic">进入智能硬件工坊</button>
            <small>开营只保存兼容进度所需的学段快照，不按学段筛选或降低关卡难度。</small>
          </div>
          <HardwareSafetyCard />
        </section>
        <section className="hw-opening-map">
          <header className="hw-section-head"><div><span className="hw-kicker">先知道要做什么</span><h3>24 关主线 + 6 关选做 B 轨道</h3></div></header>
          <div>{mainViews.map((view) => <article key={view.chapter.id}><span aria-hidden="true">{view.chapter.emoji}</span><div><strong>{view.chapter.title}</strong><p>{view.chapter.summary}</p><small>{view.stages.length} 个教程 · {view.stages.reduce((sum, stage) => sum + (stage.hardware?.durationMin ?? 0), 0)} 分钟参考</small></div></article>)}</div>
        </section>
      </div>
    )
  }

  const works = records.filter((record) => record.work && ((record.work.images?.length ?? 0) > 0 || record.work.note || record.hw?.noHardware)).sort((a, b) => b.at.localeCompare(a.at))

  function renderChapters(items: typeof views, track: 'main' | 'oshw') {
    return items.map((view) => (
      <section key={`${track}-${view.chapter.id}`} className={`epic-chapter hw-chapter${view.unlocked ? '' : ' is-locked'}`}>
        <header className="epic-chapter-head"><span className="epic-chapter-emoji">{view.chapter.emoji}</span><div><strong>{view.chapter.title}</strong><span className="epic-chapter-summary">{view.chapter.summary}</span></div><span className="epic-chapter-count">{view.stages.filter((stage) => completed.has(stage.id)).length} / {view.stages.length}</span></header>
        <div className="epic-stage-nodes">
          {view.stages.map((stage) => {
            const unlocked = open.get(stage.id) ?? false
            const isDone = completed.has(stage.id)
            const isPending = !isDone && pending.has(stage.id)
            const requirement = prerequisiteSummary(pack, stage, completed)
            return (
              <button key={stage.id} type="button" className={`epic-node hw-node${unlocked ? '' : ' is-locked'}${isDone ? ' is-done' : ''}${isPending ? ' is-pending' : ''}${stage.hardware?.oshw ? ' is-oshw' : ''}`} disabled={!unlocked} onClick={() => startStage(stage)} data-testid={`stage-${stage.id}`} title={unlocked ? stage.summary : requirement}>
                <span className="epic-node-emoji">{isDone ? '✅' : isPending ? '⏳' : unlocked ? stage.emoji : '🔒'}</span>
                <span className="epic-node-title">{stage.title}</span>
                <span className="epic-node-meta">{isPending ? '待家人点亮' : !unlocked ? requirement : stage.hardware?.safety === 'medium' || stage.id === 'hw_oshw_4' ? '需家长在场确认' : `${stage.hardware?.durationMin ?? '—'} 分钟 · 低风险`}</span>
                {stage.hardware?.oshw ? <span className="hw-node-track">B 轨道</span> : null}
              </button>
            )
          })}
        </div>
      </section>
    ))
  }

  return (
    <div className={`page epics-page hardware-workshop skin-${pack.skin}`} data-testid="hardware-workshop">
      {packSwitch}
      <header className="hw-workshop-head">
        <div><span className="hw-head-emoji" aria-hidden="true">{pack.emoji}</span><div><span className="hw-kicker">家里的发明家 · 实物轨道</span><h2>{pack.title}</h2><p>孩子提交证据后，等待家人点亮才计入完成与发奖。</p></div></div>
        <button type="button" className="btn primary" onClick={() => setDevicesOpen((value) => !value)} data-testid="hardware-device-entry">🔌 设备入口</button>
      </header>
      <div className="hw-progress-grid">
        <section data-testid="hardware-main-progress"><span>主线进度</span><strong>{mainDone} / {main.length}</strong><div><i style={{ width: `${main.length ? mainDone / main.length * 100 : 0}%` }} /></div><small>24 关独立计算，B 轨道不阻塞主线</small></section>
        <section data-testid="hardware-oshw-progress"><span>开源造物 B 轨道</span><strong>{oshwDone} / {oshwIds.length}</strong><div><i style={{ width: `${oshwIds.length ? oshwDone / oshwIds.length * 100 : 0}%` }} /></div><small>选做 · 单独记录 · 不影响主线称号</small></section>
      </div>
      <HardwareSafetyCard />
      {devicesOpen ? <DevicePanel /> : null}

      <div className="epic-title-row hw-title-row">{titles.map((item) => <span key={item.title.id} className={`epic-title-chip${item.unlocked ? ' is-unlocked' : ''}`} title={`${item.title.description} · ${item.current}/${item.target}`} data-testid={`title-${item.title.id}`}><span aria-hidden="true">{item.unlocked ? item.title.emoji : '🔒'}</span>{item.title.name}<small>{item.current}/{item.target}</small></span>)}</div>

      <section className="hw-track-section">
        <header className="hw-section-head"><div><span className="hw-kicker">主线 · 按前置关解锁</span><h3>从一盏灯到家庭创客发布会</h3><p>锁定关卡会写明前置；支线和隐藏彩蛋不计入 24 关主线。</p></div></header>
        <div className="epic-chapters">{renderChapters(mainViews, 'main')}</div>
      </section>
      <section className="hw-track-section hw-oshw-track">
        <header className="hw-section-head"><div><span className="hw-kicker">选做 · 独立进度</span><h3>开源造物 B 轨道</h3><p>画原理图、PCB、成本核算、家长手焊、复刻与开源。不登录外部账号，不自动发布。</p></div></header>
        <div className="epic-chapters">{renderChapters(oshwViews, 'oshw')}</div>
      </section>

      <section className="hw-work-wall" data-testid="hardware-work-wall">
        <header className="hw-section-head"><div><span className="hw-kicker">本地作品集</span><h3>作品与图纸墙</h3><p>真实装置与学习演示分开展示，未点亮的作品会标注等待确认。</p></div><span>{works.length} 件</span></header>
        {works.length ? <div className="hw-work-grid">{works.map((record) => <article key={record.id} className={record.hw?.noHardware ? 'is-no-hardware' : ''}><div className="hw-work-images">{record.work?.images?.slice(0, 3).map((image, index) => <img key={`${image.path.slice(0, 80)}-${index}`} src={workImageSrc(image)} alt={`${record.stageTitle} ${record.hw?.noHardware ? '图纸' : '作品'} ${index + 1}`} />)}</div><div><span>{record.stageEmoji} {record.stageTitle}</span><strong>{record.hw?.noHardware ? '学习演示 / 图纸作品' : '装置作品'}</strong>{record.tell && !record.tell.confirmedAt ? <em>等待家人点亮</em> : <em className="is-lit">家人已点亮</em>}{record.work?.note ? <p>{record.work.note}</p> : null}{record.work?.data?.length ? <small>{record.work.data.map((metric) => `${metric.label} ${metric.value}${metric.unit ?? ''}`).join(' · ')}</small> : null}{record.work?.videoId ? <small>含关联讲解视频</small> : null}</div></article>)}</div> : <p className="empty-hint">第一件作品还在工作台上。完成关卡后，照片、图纸、数值和讲解会贴到这里。</p>}
      </section>

      {playing ? playing.hardware ? <HardwareStageModal pack={pack} stage={playing} onClose={() => setPlaying(null)} /> : <EpicStageModal pack={pack} stage={playing} band={band} onClose={() => setPlaying(null)} /> : null}
    </div>
  )
}
