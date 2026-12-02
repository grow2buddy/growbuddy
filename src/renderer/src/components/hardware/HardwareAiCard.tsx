import { useEffect, useState } from 'react'
import type {
  HardwareAiResult,
  HardwareDeviceActionInput,
  HardwareDevicePublic,
  HardwareTutorial
} from '@shared/hardware'
import type { WorkImage } from '@shared/types'
import { clampWaterSeconds } from './helpers'

type AiMode = NonNullable<HardwareTutorial['ai']>['mode']
type AiSuccess = Extract<HardwareAiResult, { ok: true }>

const MODE_LABEL: Record<AiMode, string> = {
  intent: '语音意图解析',
  story: '睡前故事预览',
  vision: '植物照片诊断',
  analysis: '匿名数据分析'
}

const COLOR_LABEL = { red: '红色', green: '绿色', blue: '蓝色', warm: '暖色', off: '关灯' } as const
const PROBLEM_LABEL = { healthy: '状态良好', dry: '可能偏干', overwatered: '可能过湿', pests: '可能有虫害', light: '可能缺光', unclear: '照片不清楚' } as const
const ACTION_LABEL = { none: '不动作', water: '建议家长检查后再浇水', check: '人工检查', retake: '重新拍照', announce: '播报', light: '灯光提示', record: '仅记录' } as const

function offlineExample(mode: AiMode): AiSuccess {
  const audit = { at: new Date().toISOString(), mode, durationMs: 0, valid: false, offline: true, result: 'fallback' as const }
  switch (mode) {
    case 'intent':
      return { mode, ok: true, offline: true, data: { color: 'warm', bright: 0.4 }, audit }
    case 'story':
      return { mode, ok: true, offline: true, data: { title: '离线示例 · 小灯找星星', segments: [{ text: '小灯在窗边发现一颗迷路的星星。', mood: 'curious' }, { text: '它用暖暖的光陪星星找到回家的路。', mood: 'happy' }, { text: '夜安静了，小灯也慢慢休息。', mood: 'calm' }] }, audit }
    case 'vision':
      return { mode, ok: true, offline: true, data: { problem: 'unclear', confidence: 0, action: 'retake' }, audit }
    case 'analysis':
      return { mode, ok: true, offline: true, data: { suggestions: [{ condition: '离线示例：记录到连续使用时间较长', action: 'record', expected: '先记录，再由家人核对真实使用情况', risk: 'low' }] }, audit }
  }
}

export function HardwareAiCard({ ai, images }: { ai: NonNullable<HardwareTutorial['ai']>; images: WorkImage[] }) {
  const [input, setInput] = useState('')
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState<AiSuccess | null>(null)
  const [example, setExample] = useState(false)
  const [error, setError] = useState('')
  const [parentReviewed, setParentReviewed] = useState(false)
  const [devices, setDevices] = useState<HardwareDevicePublic[]>([])
  const [deviceId, setDeviceId] = useState('')
  const [waterSeconds, setWaterSeconds] = useState(3)
  const [actionBusy, setActionBusy] = useState(false)
  const [actionStatus, setActionStatus] = useState<{ ok: boolean; text: string } | null>(null)

  useEffect(() => {
    const api = window.babyAPI
    if (!api?.hardwareDeviceAction) return
    let alive = true
    const load = api.hardwareBridgeDevices
      ? api.hardwareBridgeDevices()
      : api.hardwareBridgeGetState?.().then((state) => state.devices)
    void load?.then((items) => {
      if (!alive) return
      setDevices(items)
      setDeviceId((current) => current || items.find((item) => item.enabled)?.id || '')
    }).catch(() => { if (alive) setDevices([]) })
    return () => { alive = false }
  }, [])

  async function request() {
    if (busy) return
    if (!input.trim() && ai.mode !== 'vision') {
      setError('先写一句需求或匿名数据摘要，不要填写姓名、学校、地址和电话')
      return
    }
    setBusy(true)
    setError('')
    setParentReviewed(false)
    setActionStatus(null)
    const imagePath = images.find((image) => !image.path.startsWith('data:'))?.path
    if (ai.mode === 'vision' && !imagePath && !images.length) {
      setResult(offlineExample(ai.mode))
      setExample(true)
      setError('还没有证据照片，以下仅展示离线示例，不是植物诊断结果')
      setBusy(false)
      return
    }
    try {
      if (!window.babyAPI?.hardwareAi) {
        setResult(offlineExample(ai.mode))
        setExample(true)
        setError('当前环境没有硬件 AI 能力，以下仅为离线示例，不代表真实分析')
      } else {
        const next = await window.babyAPI.hardwareAi({ mode: ai.mode, input: input.trim(), imagePath })
        if (next.ok) {
          setResult(next)
          setExample(false)
          setError(next.offline ? '本次使用主进程离线降级结果，未连接云端' : '')
        } else {
          setResult(offlineExample(ai.mode))
          setExample(true)
          setError(`${next.error || 'AI 结果未通过校验'}；以下仅为离线示例，未向设备发送任何动作`)
        }
      }
    } catch (reason) {
      setResult(offlineExample(ai.mode))
      setExample(true)
      setError(`${reason instanceof Error ? reason.message : 'AI 暂不可用'}；以下仅为离线示例`)
    } finally {
      setBusy(false)
    }
  }

  const actionName = !example && result?.mode === 'intent'
    ? 'light'
    : !example && result?.mode === 'story'
      ? 'story'
      : !example && result?.mode === 'vision' && result.data.action === 'water'
        ? 'water'
        : null

  async function executeAction() {
    if (!result || !actionName || !parentReviewed || !deviceId || actionBusy) return
    const api = window.babyAPI?.hardwareDeviceAction
    if (!api) {
      setActionStatus({ ok: false, text: '桌面设备动作 API 不可用，未执行任何动作' })
      return
    }
    let action: HardwareDeviceActionInput
    if (result.mode === 'intent') {
      action = { deviceId, action: 'light', color: result.data.color, bright: result.data.bright }
    } else if (result.mode === 'story') {
      action = { deviceId, action: 'story', mood: result.data.segments[0]?.mood ?? 'calm' }
    } else if (result.mode === 'vision' && result.data.action === 'water') {
      action = { deviceId, action: 'water', seconds: clampWaterSeconds(waterSeconds) }
    } else return
    setActionBusy(true)
    setActionStatus(null)
    try {
      const response = await api(action)
      setActionStatus(response.ok
        ? { ok: true, text: `主进程已确认 ${actionName} 固定动作发送成功；请继续观察真实装置` }
        : { ok: false, text: response.error || '设备动作失败，未伪装为成功' })
    } catch (reason) {
      setActionStatus({ ok: false, text: `${reason instanceof Error ? reason.message : '设备动作失败'}；未执行成功` })
    } finally {
      setActionBusy(false)
      setParentReviewed(false)
    }
  }

  return (
    <section className="hw-ai-card" aria-label={MODE_LABEL[ai.mode]}>
      <header><div><span className="hw-kicker">AI 只提供建议 · 每日限额 {ai.dailyLimit}</span><h4>{MODE_LABEL[ai.mode]}</h4></div><span>{ai.schema}</span></header>
      <label><span>{ai.mode === 'vision' ? '给诊断的补充说明（可不填）' : '需求或匿名摘要'}</span><textarea value={input} onChange={(event) => setInput(event.target.value)} rows={3} placeholder={ai.mode === 'analysis' ? '例如：7 天使用次数与传感器匿名汇总，不写姓名或地址' : '只写作品需求，不写姓名、学校、地址、电话'} /></label>
      <p className="hw-ai-privacy">AI 在主进程校验白名单；设备端没有 Key。生成建议不会执行现实动作，只有家长点击固定动作确认按钮时才发送一次。</p>
      <button type="button" className="btn primary" disabled={busy} onClick={() => void request()}>{busy ? '正在生成并校验…' : '生成建议卡'}</button>
      {error ? <p className="hw-ai-warning" role="status">{error}</p> : null}

      {result ? (
        <div className={`hw-ai-result${example ? ' is-example' : ''}`}>
          <strong>{example ? '离线示例（非真实分析，禁止据此执行）' : result.offline ? '离线降级结果' : '已通过结构校验的建议'}</strong>
          {result.mode === 'intent' ? <p>灯光预览：{COLOR_LABEL[result.data.color]}，亮度 {Math.round(result.data.bright * 100)}%。风险：颜色或亮度可能不合适，家长需先确认设备和周围环境。</p> : null}
          {result.mode === 'story' ? <div><h5>{result.data.title}</h5><ol>{result.data.segments.map((segment, index) => <li key={index}>{segment.text}<small>（{segment.mood}）</small></li>)}</ol><p>风险：故事内容与播放音量需家长审核；生成卡片本身不会朗读或调灯。</p></div> : null}
          {result.mode === 'vision' ? <p>建议：{PROBLEM_LABEL[result.data.problem]}；置信度 {Math.round(result.data.confidence * 100)}%；{ACTION_LABEL[result.data.action]}。风险：图像可能误判；水泵会造成水电风险，家长必须检查托盘、电源和管路。</p> : null}
          {result.mode === 'analysis' ? <ul>{result.data.suggestions.map((suggestion, index) => <li key={index}><strong>{suggestion.condition}</strong><span>动作预览：{ACTION_LABEL[suggestion.action]} · 风险 {suggestion.risk}</span><p>预期：{suggestion.expected}</p></li>)}</ul> : null}

          {actionName && window.babyAPI?.hardwareDeviceAction ? (
            <div className="hw-ai-action-box">
              <strong>现实动作：{actionName} 固定命令</strong>
              <label>目标真实设备<select value={deviceId} onChange={(event) => { setDeviceId(event.target.value); setActionStatus(null) }}><option value="">请选择已配对设备</option>{devices.map((device) => <option key={device.id} value={device.id} disabled={!device.enabled}>{device.name} · {device.ip}{device.enabled ? '' : '（已禁用）'}</option>)}</select></label>
              {!devices.length ? <p className="form-hint">没有读取到已配对设备，不能执行。这里不会创建演示设备。</p> : null}
              {actionName === 'water' ? <label className="hw-water-seconds">浇水秒数（1–5 秒）<input type="number" min={1} max={5} step={1} value={waterSeconds} onChange={(event) => setWaterSeconds(clampWaterSeconds(Number(event.target.value)))} /><span>高风险：可能溢水、损伤设备或植物。先断电检查水电分离，家长全程在场。</span></label> : null}
              <label className="hw-parent-confirm"><input type="checkbox" checked={parentReviewed} onChange={(event) => setParentReviewed(event.target.checked)} /><span>家长已阅读建议与风险，并核对目标设备。只有点击下方确认按钮才发送一次固定动作。</span></label>
              <button type="button" className="btn primary" disabled={!parentReviewed || !deviceId || actionBusy} onClick={() => void executeAction()}>{actionBusy ? '正在等待主进程结果…' : `家长确认，执行一次 ${actionName}`}</button>
            </div>
          ) : actionName ? <p className="hw-unavailable">没有桌面设备动作 API，仅显示{result.offline || example ? '离线' : ''}结果，未执行任何现实动作。</p> : null}
          {actionStatus ? <p className={actionStatus.ok ? 'hw-action-success' : 'form-error'} role="status">{actionStatus.text}</p> : null}
        </div>
      ) : null}
    </section>
  )
}
