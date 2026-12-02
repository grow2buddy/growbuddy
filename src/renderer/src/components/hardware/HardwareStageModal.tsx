import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import type { EpicPack, EpicStage, EpicWork } from '@shared/epic'
import type { HardwareAssist, HardwareBuildMode, HardwareDraft, HardwareEvidenceMetric } from '@shared/hardware'
import type { WorkImage } from '@shared/types'
import { useApp } from '../../store'
import { hardwareDraftOf } from '../../lib/hardware/progress'
import { HARDWARE_ASSISTS, copyText } from './helpers'
import { WiringDiagram } from './WiringDiagram'
import { FirmwarePanel, type FirmwareFile } from './FirmwarePanel'
import { HardwareEvidence } from './HardwareEvidence'
import { HardwareAiCard } from './HardwareAiCard'
import { OshwPanel } from './OshwPanel'
import { loadFirmwareFiles } from './firmwareLoader'

const SAFETY_RULES = [
  '只使用 3.3V / 5V 低压，不接市电',
  '已拔下 USB，接线后再由家长核对',
  'LED 有限流电阻，电机/灯带独立供电并共地',
  '水与主板分开；发热、异味、冒烟立即断电'
]

function HardwareFold({ initialOpen = false, children }: { initialOpen?: boolean; children: ReactNode }) {
  const [open, setOpen] = useState(initialOpen)
  return <details open={open} onToggle={(event) => setOpen(event.currentTarget.open)}>{children}</details>
}

export function HardwareStageModal({ pack, stage, onClose }: { pack: EpicPack; stage: EpicStage; onClose: () => void }) {
  const { data, actions } = useApp()
  const tutorial = stage.hardware
  const childId = data?.activeChildId ?? ''
  const initialDraft = data && childId ? hardwareDraftOf(data, childId, pack.id, stage.id) : undefined
  const previous = data?.epicStageRecords?.find((record) => record.childId === childId && record.epicId === pack.id && record.stageId === stage.id)
  const pending = Boolean(previous?.tell && !previous.tell.confirmedAt)
  const [entered, setEntered] = useState(false)
  const [submitted, setSubmitted] = useState(false)
  const [assist, setAssist] = useState<HardwareAssist>(initialDraft?.assist ?? 'hint')
  const [mode, setMode] = useState<HardwareBuildMode>(initialDraft?.mode ?? 'build')
  const [completedSteps, setCompletedSteps] = useState<number[]>(initialDraft?.completedSteps ?? [])
  const [hintsUsed, setHintsUsed] = useState(initialDraft?.hintsUsed ?? 0)
  const [attempts, setAttempts] = useState(initialDraft?.attempts ?? 0)
  const [safetyConfirmed, setSafetyConfirmed] = useState(initialDraft?.safetyConfirmed ?? false)
  const [parentConfirmed, setParentConfirmed] = useState(initialDraft?.parentConfirmed ?? false)
  const [note, setNote] = useState(initialDraft?.note ?? previous?.work?.note ?? '')
  const [metrics, setMetrics] = useState<HardwareEvidenceMetric[]>(initialDraft?.metrics ?? previous?.work?.data ?? [])
  const [images, setImages] = useState<WorkImage[]>(previous?.work?.images ?? [])
  const [videoId, setVideoId] = useState(previous?.work?.videoId ?? '')
  const [followMode, setFollowMode] = useState(false)
  const [activeStep, setActiveStep] = useState(() => tutorial?.steps.findIndex((_, index) => !(initialDraft?.completedSteps ?? []).includes(index)) ?? 0)
  const [firmware, setFirmware] = useState<FirmwareFile[]>([])
  const [firmwareLoading, setFirmwareLoading] = useState(true)
  const [firmwareError, setFirmwareError] = useState('')
  const [copiedParts, setCopiedParts] = useState(false)
  const startedAt = useRef(Date.now())
  const saveDraft = actions.saveHardwareDraft

  useEffect(() => {
    if (!tutorial || submitted || pending) return
    const patch: Partial<Omit<HardwareDraft, 'id' | 'childId' | 'epicId' | 'stageId' | 'updatedAt'>> = {
      assist,
      mode,
      completedSteps,
      hintsUsed,
      attempts,
      safetyConfirmed,
      parentConfirmed,
      note,
      metrics
    }
    saveDraft({ epicId: pack.id, stageId: stage.id, patch })
  }, [assist, mode, completedSteps, hintsUsed, attempts, safetyConfirmed, parentConfirmed, note, metrics, pack.id, stage.id, saveDraft, submitted, pending, tutorial])

  useEffect(() => {
    let alive = true
    setFirmwareLoading(true)
    setFirmwareError('')
    loadFirmwareFiles(stage)
      .then((files) => { if (alive) setFirmware(files) })
      .catch((reason) => { if (alive) setFirmwareError(reason instanceof Error ? reason.message : '离线固件读取失败') })
      .finally(() => { if (alive) setFirmwareLoading(false) })
    return () => { alive = false }
  }, [stage])

  const recordings = useMemo(() => (data?.recordings ?? []).filter((recording) => recording.childId === childId && recording.kind === 'epic' && recording.epicId === pack.id && recording.stageId === stage.id).sort((a, b) => b.at.localeCompare(a.at)), [data?.recordings, childId, pack.id, stage.id])
  useEffect(() => {
    if (!videoId && recordings[0] && !pending) setVideoId(recordings[0].id)
  }, [recordings, videoId, pending])

  if (!tutorial) return null
  const needsParent = tutorial.safety === 'medium' || stage.id === 'hw_oshw_4'
  const noHardware = mode === 'noHardware'
  const stepCount = tutorial.steps.length
  const requiredPhotos = tutorial.evidence.photos
  const missing: string[] = []
  if (completedSteps.length < stepCount) missing.push(`还有 ${stepCount - completedSteps.length} 个步骤未勾选`)
  if (images.length < requiredPhotos) missing.push(`还需 ${requiredPhotos - images.length} 张${noHardware ? '图纸/演示' : '作品'}照片`)
  if (tutorial.evidence.video && !videoId) missing.push('还需选择本关关联视频')
  if (!safetyConfirmed || (needsParent && !parentConfirmed)) missing.push('需完成安全确认')
  const canSubmit = entered && !pending && !submitted && missing.length === 0

  function toggleStep(index: number) {
    setCompletedSteps((current) => {
      const done = current.includes(index)
      const next = done ? current.filter((item) => item !== index) : [...current, index].sort((a, b) => a - b)
      if (!done && followMode) {
        const nextOpen = tutorial?.steps.findIndex((_, position) => position !== index && !next.includes(position)) ?? -1
        setActiveStep(nextOpen)
      }
      return next
    })
  }

  function showHint() {
    if (hintsUsed >= stage.game.hints.length) return
    if (assist === 'independent') setAssist('hint')
    setHintsUsed((value) => value + 1)
  }

  function submit() {
    if (!canSubmit) return
    const cleanMetrics = metrics.filter((metric) => metric.label.trim() && Number.isFinite(metric.value)).map((metric) => ({ ...metric, label: metric.label.trim(), unit: metric.unit?.trim() || undefined }))
    const work: EpicWork = {
      note: note.trim() || undefined,
      images,
      data: cleanMetrics.length ? cleanMetrics : undefined,
      videoId: videoId || undefined
    }
    const result = actions.completeEpicStage({
      pack,
      stage,
      play: {
        template: stage.game.template,
        attempts: attempts + 1,
        durationMs: Date.now() - startedAt.current,
        stats: { completedSteps: completedSteps.length, hintsUsed, debugAttempts: attempts, noHardware: noHardware ? 1 : 0 }
      },
      work,
      assist,
      hw: { metrics: Object.fromEntries(cleanMetrics.map((metric) => [metric.label, metric.value])), noHardware }
    })
    if (result.blocked) return
    setSubmitted(true)
  }

  const purchaseList = tutorial.parts.map((part) => `${part.name} × ${part.qty}${part.spec ? `（${part.spec}）` : ''}；搜索：${part.keyword}${part.substitute ? `；替代：${part.substitute}` : ''}`).join('\n')

  return createPortal(
    <div className="epic-stage-modal hw-stage-modal" role="dialog" aria-modal="true" aria-label={`${stage.title}硬件教程`} data-testid="hardware-stage-modal">
      <div className="epic-stage-panel hw-stage-panel">
        <header className="epic-stage-head hw-stage-head">
          <div className="epic-stage-title"><span className="epic-stage-emoji">{stage.emoji}</span><div><strong>{stage.title}</strong><span className="epic-stage-chapter">{stage.summary}</span></div></div>
          <div className="epic-stage-actions"><span className={`hw-safety-tag ${tutorial.safety}`}>{tutorial.safety === 'medium' ? '中风险 · 家长在场' : '低压低风险'}</span><button type="button" className="btn ghost small" onClick={() => window.print()}>🖨 A4 打印</button><button type="button" className="icon-btn" onClick={onClose} aria-label="退出硬件教程">✕</button></div>
        </header>

        {submitted ? (
          <section className="hw-submitted" data-testid="hardware-submitted"><span aria-hidden="true">💡</span><h3>证据已提交，等待家人点亮</h3><p>{noHardware ? '这次记录为“学习演示 / 图纸作品”，没有宣称设备运行。' : '家人确认后才会计入关卡完成、称号和勋章。'} 重复提交不会重复发奖。</p><button type="button" className="btn primary" onClick={onClose}>回到工坊</button></section>
        ) : (
          <div className="hw-stage-body">
            <div className="hw-print-title"><h2>{stage.title}</h2><p>{pack.title} · 教程 {tutorial.version} · {tutorial.durationMin} 分钟</p></div>
            {pending ? <div className="hw-callout pending" role="status">这一关已经提交，正在等待家人点亮。教程可继续查看，但不能重复提交。</div> : null}
            <section className="hw-start-settings" aria-label="搭建方式与协助档位">
              <div className="hw-mode-switch" role="group" aria-label="搭建方式"><button type="button" className={mode === 'build' ? 'is-active' : ''} disabled={pending} onClick={() => setMode('build')}>🔧 我有硬件，做真实装置</button><button type="button" className={mode === 'noHardware' ? 'is-active' : ''} disabled={pending} onClick={() => setMode('noHardware')}>📐 没有硬件，做学习演示 / 图纸作品</button></div>
              <div className="hw-assist-picker"><span>协助档位（不影响通关）</span><div>{HARDWARE_ASSISTS.map((item) => <label key={item.id} className={assist === item.id ? 'is-active' : ''} title={item.detail}><input type="radio" name={`assist-${stage.id}`} disabled={pending} checked={assist === item.id} onChange={() => setAssist(item.id)} /><strong>{item.name}</strong><small>{item.detail}</small></label>)}</div></div>
            </section>

            {noHardware ? <section className="hw-no-hardware" data-testid="hardware-no-hardware"><strong>学习演示 / 图纸作品</strong><p>{tutorial.noHardwarePath}</p><span>不会显示设备在线，不会伪造烧录、传感器读数或真实运行；提交的是接线图、原理图和讲解证据。</span></section> : null}

            {!entered ? (
              <section className="hw-safety-gate">
                <span className="hw-kicker">开始前安全确认</span><h3>{needsParent ? '这一关必须由家长在场' : '先确认工位与断电状态'}</h3>
                <ul>{SAFETY_RULES.map((rule) => <li key={rule}>{rule}</li>)}</ul>
                {tutorial.parentNote ? <p className="hw-parent-note">家长提示：{tutorial.parentNote}</p> : null}
                {needsParent ? <p className="hw-danger-note">{stage.id === 'hw_oshw_4' ? 'B04 烙铁 300–350°C，只允许家长主焊；孩子在一臂外观察、记录和讲解。' : '本关涉及中风险操作，家长必须全程在场并复核现实动作。'}</p> : null}
                <label><input type="checkbox" checked={safetyConfirmed} onChange={(event) => setSafetyConfirmed(event.target.checked)} data-testid="hardware-safety-confirm" /><span>我已阅读安全红线，当前已断电并整理好工位</span></label>
                {needsParent ? <label><input type="checkbox" checked={parentConfirmed} onChange={(event) => setParentConfirmed(event.target.checked)} data-testid="hardware-parent-confirm" /><span>{stage.id === 'hw_oshw_4' ? '家长已到场，并确认焊接只由家长操作' : '家长已到场，会陪同并确认所有现实动作'}</span></label> : null}
                <button type="button" className="btn primary large" disabled={!safetyConfirmed || (needsParent && !parentConfirmed)} onClick={() => setEntered(true)} data-testid="hardware-start">确认安全，{initialDraft ? '继续上次进度' : '打开教程'}</button>
              </section>
            ) : (
              <>
                <div className="hw-resume-bar"><span>步骤 {completedSteps.length} / {stepCount} · 提示 {hintsUsed} 次 · 排查 {attempts} 次</span><span>步骤、协助、数值和讲解草稿实时保存在本机</span><button type="button" className="btn ghost small" onClick={() => setEntered(false)}>返回安全卡</button></div>
                <div className="hw-tutorial-blocks">
                  <details><summary><span>1</span>要做的东西<small>{tutorial.durationMin} 分钟 · {tutorial.safety === 'medium' ? '中风险' : '低风险'}</small></summary><div className="hw-tutorial-content"><h3>{stage.game.taskCard}</h3><p>{stage.summary}</p><div className="hw-phenomenon-preview">{tutorial.phenomenon.map((item) => <span key={item}>✓ {item}</span>)}</div>{stage.coPlay ? <p>👨‍👩‍👧 {stage.coPlay}</p> : null}</div></details>

                  <details><summary><span>2</span>材料与工具<small>{tutorial.parts.length} 类器件</small></summary><div className="hw-tutorial-content"><div className="hw-table-wrap"><table><thead><tr><th>器件</th><th>数量</th><th>规格/搜索词</th><th>参考价</th><th>替代件</th></tr></thead><tbody>{tutorial.parts.map((part) => <tr key={part.id}><td>{part.name}{part.optional ? '（可选）' : ''}</td><td>{part.qty}</td><td>{part.spec ? <>{part.spec}<br /></> : null}<code>{part.keyword}</code></td><td>{part.priceRange ? `¥${part.priceRange[0]}–${part.priceRange[1]}` : '自备/询价'}</td><td>{part.substitute ?? '—'}</td></tr>)}</tbody></table></div><button type="button" className="btn ghost small" onClick={() => { void copyText(purchaseList).then((ok) => { setCopiedParts(ok); window.setTimeout(() => setCopiedParts(false), 1600) }) }}>{copiedParts ? '采购清单已复制' : '复制采购清单（仅文本，无导购链接）'}</button></div></details>

                  <details><summary><span>3</span>接线<small>先断电 · 可缩放 SVG</small></summary><div className="hw-tutorial-content"><div className="hw-callout danger"><strong>先拔 USB，再逐根核对</strong><p>红色 5V、橙色 3V3、黑色 GND、绿色信号、蓝色 I2C、紫色 SPI。GPIO 不得输入 5V。</p></div><WiringDiagram parts={tutorial.parts} wires={tutorial.wires} /><div className="hw-table-wrap"><table><thead><tr><th>器件引脚</th><th>ESP32 引脚</th><th>说明</th></tr></thead><tbody>{tutorial.wires.map((wire, index) => <tr key={`${wire.partId}-${wire.partPin}-${index}`}><td>{tutorial.parts.find((part) => part.id === wire.partId)?.name ?? wire.partId} · {wire.partPin}</td><td><code>{wire.boardPin}</code></td><td>{wire.note ?? '按图连接'}</td></tr>)}</tbody></table></div></div></details>

                  <HardwareFold initialOpen><summary><span>4</span>步骤<small>{completedSteps.length} / {stepCount} 已勾选</small></summary><div className="hw-tutorial-content"><div className="hw-follow-bar"><label><input type="checkbox" checked={followMode} onChange={(event) => { setFollowMode(event.target.checked); const first = tutorial.steps.findIndex((_, index) => !completedSteps.includes(index)); setActiveStep(first) }} />开启家长照做模式</label>{followMode ? <button type="button" className="btn ghost small" onClick={() => { const next = tutorial.steps.findIndex((_, index) => !completedSteps.includes(index)); setActiveStep(next) }}>高亮下一未完成步骤</button> : null}</div><ol className="hw-step-list">{tutorial.steps.map((step, index) => { const done = completedSteps.includes(index); return <li key={`${step.title}-${index}`} className={`${done ? 'is-done' : ''}${followMode && activeStep === index ? ' is-active' : ''}`}><label><input type="checkbox" checked={done} disabled={pending} onChange={() => toggleStep(index)} data-testid={`hardware-step-${index + 1}`} /><span className="hw-step-number">{index + 1}</span><span><strong>{step.title}</strong><p>{step.detail}</p>{step.check ? <small>核对：{step.check}</small> : null}</span></label>{step.image ? <img src={step.image} alt={`${step.title}示意图`} /> : null}</li> })}</ol></div></HardwareFold>

                  <details><summary><span>5</span>完整代码<small>{tutorial.code.entry}</small></summary><div className="hw-tutorial-content"><FirmwarePanel tutorial={tutorial} files={firmware} loading={firmwareLoading} error={firmwareError} /></div></details>

                  <details><summary><span>6</span>代码解释<small>运行、分段与报错</small></summary><div className="hw-tutorial-content hw-code-explain"><section><h4>怎么运行</h4><ol>{tutorial.codeExplain.runSteps.map((item) => <li key={item}>{item}</li>)}</ol></section><section><h4>每段代码在做什么</h4>{tutorial.codeExplain.segments.map((segment) => <article key={segment.label}><strong>{segment.label}</strong><p>{segment.role}</p><span>改这里会怎样：{segment.effect}</span></article>)}</section><section><h4>代码层报错</h4><div className="hw-table-wrap"><table><thead><tr><th>现象</th><th>处理</th></tr></thead><tbody>{tutorial.codeExplain.errors.map((item) => <tr key={item.symptom}><td><code>{item.symptom}</code></td><td>{item.fix}</td></tr>)}</tbody></table></div></section></div></details>

                  <details><summary><span>7</span>现象与排查<small>先看现象，再一次只改一处</small></summary><div className="hw-tutorial-content"><section className="hw-expected"><h4>{noHardware ? '图纸上应该能指出' : '应该看到什么'}</h4><ul>{tutorial.phenomenon.map((item) => <li key={item}>{item}</li>)}</ul></section><div className="hw-table-wrap"><table><thead><tr><th>现象</th><th>可能原因</th><th>处理</th></tr></thead><tbody>{tutorial.troubleshoot.map((item) => <tr key={`${item.symptom}-${item.cause}`}><td>{item.symptom}</td><td>{item.cause}</td><td>{item.fix}</td></tr>)}</tbody></table></div><div className="hw-debug-actions"><button type="button" className="btn ghost" disabled={pending || hintsUsed >= stage.game.hints.length} onClick={showHint}>看一条提示（{hintsUsed}）</button><button type="button" className="btn ghost" disabled={pending} onClick={() => setAttempts((value) => value + 1)}>记录一次“现象→排查→再验证”</button></div>{hintsUsed ? <ol className="hw-hints">{stage.game.hints.slice(0, hintsUsed).map((hint) => <li key={hint}>{hint}</li>)}</ol> : null}<section className="hw-extension"><h4>还想继续</h4><ul>{tutorial.extension.map((item) => <li key={item}>{item}</li>)}</ul></section></div></details>

                  {tutorial.oshw ? <details><summary><span>8</span>开源工程<small>BOM / 成本 / 许可证 / 发布检查</small></summary><div className="hw-tutorial-content"><OshwPanel stage={stage} /></div></details> : null}
                </div>

                {tutorial.ai ? <HardwareAiCard ai={tutorial.ai} images={images} /> : null}
                <HardwareEvidence pack={pack} stage={stage} noHardware={noHardware} images={images} onImages={setImages} note={note} onNote={setNote} metrics={metrics} onMetrics={setMetrics} recordings={recordings} videoId={videoId} onVideo={setVideoId} disabled={pending} />
                <footer className="hw-submit-bar"><div><strong>{noHardware ? '提交学习演示 / 图纸作品' : '提交装置证据，等待家人点亮'}</strong><p>{missing.length ? missing.join('；') : '证据已齐。提交后仍由家人确认真伪与讲解，不会自动发奖。'}</p></div><button type="button" className="btn primary large" disabled={!canSubmit} onClick={submit} data-testid="hardware-submit">{pending ? '等待家人点亮' : noHardware ? '提交图纸作品' : '提交并等待点亮'}</button></footer>
              </>
            )}
          </div>
        )}
      </div>
    </div>, document.body
  )
}
