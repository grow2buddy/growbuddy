import { useCallback, useEffect, useState } from 'react'
import type { HardwareBridgeState } from '@shared/hardware'
import { formatDateTime } from './helpers'
import PinGate from '../PinGate'

export function DevicePanel() {
  const [state, setState] = useState<HardwareBridgeState | null>(null)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [testDeviceId, setTestDeviceId] = useState('')
  const [testMessage, setTestMessage] = useState('工坊连接测试')
  const [testParentConfirmed, setTestParentConfirmed] = useState(false)
  const [testBusy, setTestBusy] = useState(false)
  const [testStatus, setTestStatus] = useState<{ ok: boolean; text: string } | null>(null)
  const [pinRequest, setPinRequest] = useState<{ title: string; action: () => Promise<HardwareBridgeState> } | null>(null)
  const supported = Boolean(window.babyAPI?.hardwareBridgeGetState)

  const refresh = useCallback(async () => {
    if (!window.babyAPI?.hardwareBridgeGetState) {
      setLoading(false)
      return
    }
    setError('')
    try {
      setState(await window.babyAPI.hardwareBridgeGetState())
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : '家庭桥状态读取失败')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void refresh()
    const offState = window.babyAPI?.onHardwareBridgeState?.((next) => setState(next))
    const offEvent = window.babyAPI?.onHardwareEvent?.(() => void refresh())
    return () => {
      offState?.()
      offEvent?.()
    }
  }, [refresh])

  async function run(action: (() => Promise<HardwareBridgeState>) | undefined) {
    if (!action || busy) return
    setBusy(true)
    setError('')
    try {
      setState(await action())
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : '操作没有完成，请查看家庭桥状态')
    } finally {
      setBusy(false)
    }
  }

  async function sendTestMessage() {
    const api = window.babyAPI?.hardwareDeviceAction
    const text = testMessage.trim()
    if (!api || !testDeviceId || !testParentConfirmed || !text || testBusy) return
    setTestBusy(true)
    setTestStatus(null)
    try {
      const result = await api({ deviceId: testDeviceId, action: 'message', text })
      setTestStatus(result.ok
        ? { ok: true, text: '主进程已确认测试消息发送成功' }
        : { ok: false, text: result.error || '测试消息发送失败，未伪装为成功' })
    } catch (reason) {
      setTestStatus({ ok: false, text: `${reason instanceof Error ? reason.message : '测试消息发送失败'}；未执行成功` })
    } finally {
      setTestBusy(false)
      setTestParentConfirmed(false)
    }
  }

  return (
    <section className="hw-device-panel" data-testid="hardware-device-panel" aria-label="ESP32 家庭桥设备管理">
      <header className="hw-section-head">
        <div>
          <span className="hw-kicker">可选 · 桌面家庭桥</span>
          <h3>我的 ESP32 设备</h3>
          <p>只显示主进程提供的公共状态，不读取配对令牌、WiFi 密码或 API Key。</p>
        </div>
        {supported ? <button type="button" className="btn ghost small" disabled={loading || busy} onClick={() => void refresh()}>刷新状态</button> : null}
      </header>

      {!supported ? (
        <div className="hw-unavailable" role="status">
          <strong>当前环境没有桌面家庭桥，设备管理不可用</strong>
          <p>这不影响离线教程、代码下载、A4 打印和无硬件图纸提交。请勿把学习演示当成设备在线或真实运行。</p>
        </div>
      ) : loading && !state ? (
        <p className="empty-hint">正在读取真实家庭桥状态…</p>
      ) : (
        <>
          <div className="hw-bridge-status">
            <span className={`hw-status-dot${state?.running ? ' is-running' : ''}`} aria-hidden="true" />
            <strong>{state?.running ? `家庭桥运行中 · 端口 ${state.port}` : '家庭桥未运行'}</strong>
            <span>{state?.enabled ? '已由家长启用' : '默认关闭'}</span>
            <button
              type="button"
              className="btn ghost small"
              disabled={busy}
              onClick={() => setPinRequest({ title: state?.enabled ? '家长验证后关闭家庭桥' : '家长验证后开启家庭桥', action: () => window.babyAPI?.hardwareBridgeSetEnabled?.(!state?.enabled) ?? Promise.reject(new Error('当前版本不支持开关家庭桥')) })}
            >
              {state?.enabled ? '家长关闭家庭桥' : '家长开启家庭桥'}
            </button>
          </div>
          {state?.error ? <p className="form-error">家庭桥报告：{state.error}</p> : null}
          <div className="hw-pair-row">
            {!state?.pair ? (
              <button type="button" className="btn primary" disabled={busy || !state?.running} onClick={() => setPinRequest({ title: '家长验证后生成配对码', action: () => window.babyAPI?.hardwareBridgePair?.() ?? Promise.reject(new Error('当前版本不支持配对')) })}>生成 6 位配对码</button>
            ) : (
              <div className="hw-pair-card" role="status">
                <span>只在 ESP32 配网页输入，不要把配对码发给陌生人</span>
                <strong>{state.pair.code}</strong>
                <span>有效至 {formatDateTime(state.pair.expiresAt)}</span>
                <button type="button" className="btn ghost small" disabled={busy} onClick={() => setPinRequest({ title: '家长验证后取消配对', action: () => window.babyAPI?.hardwareBridgeCancelPair?.() ?? Promise.reject(new Error('当前版本不支持取消配对')) })}>取消配对</button>
              </div>
            )}
            <p>配对和事件仅在家庭局域网工作；电脑关机或家庭桥不可用不会阻止离线搭建。</p>
          </div>

          <div className="hw-device-test">
            <strong>真实设备消息测试</strong>
            <p>风险：文字会立即显示在所选真实设备上。不要输入姓名、地址或其他隐私；只有家长点击确认按钮才发送一次。</p>
            {window.babyAPI?.hardwareDeviceAction ? (
              <>
                <label>目标设备<select value={testDeviceId} onChange={(event) => { setTestDeviceId(event.target.value); setTestStatus(null) }}><option value="">请选择已配对设备</option>{state?.devices.map((device) => <option key={device.id} value={device.id} disabled={!device.enabled}>{device.name} · {device.ip}{device.enabled ? '' : '（已禁用）'}</option>)}</select></label>
                <label>测试消息（1–32 字，不换行）<input value={testMessage} maxLength={32} onChange={(event) => setTestMessage(event.target.value)} placeholder="例如：工坊连接测试" /></label>
                <label className="hw-parent-confirm"><input type="checkbox" checked={testParentConfirmed} onChange={(event) => setTestParentConfirmed(event.target.checked)} /><span>家长已核对目标设备、消息内容和现实影响</span></label>
                <button type="button" className="btn primary" disabled={!testDeviceId || !testMessage.trim() || !testParentConfirmed || testBusy} onClick={() => void sendTestMessage()}>{testBusy ? '正在等待主进程结果…' : '家长确认，发送一次 message 测试'}</button>
                {!state?.devices.length ? <span className="hw-unavailable">没有已配对设备，当前不可执行。</span> : null}
              </>
            ) : <span className="hw-unavailable">当前没有桌面设备动作 API，不能发送测试消息。</span>}
            {testStatus ? <p className={testStatus.ok ? 'hw-action-success' : 'form-error'} role="status">{testStatus.text}</p> : null}
          </div>

          <div className="hw-device-list">
            {state?.devices.length ? state.devices.map((device) => {
              const seenAt = device.lastSeen ? new Date(device.lastSeen).getTime() : 0
              const recent = seenAt > 0 && Date.now() - seenAt <= 90_000
              return (
                <article key={device.id} className="hw-device-card">
                  <div>
                    <strong>{device.name}</strong>
                    <span>{device.kind} · {device.ip}</span>
                  </div>
                  <span className={`hw-device-state${recent && device.enabled ? ' is-recent' : ''}`}>
                    {device.enabled ? (recent ? '90 秒内有心跳' : '已启用 · 未见近期心跳') : '已禁用'}
                  </span>
                  <span>最近心跳：{formatDateTime(device.lastSeen)}</span>
                  {device.caps.length ? <small>能力：{device.caps.join('、')}</small> : null}
                  <div className="hw-device-actions">
                    <button type="button" className="btn ghost small" disabled={busy} onClick={() => setPinRequest({ title: `家长验证后${device.enabled ? '禁用' : '启用'} ${device.name}`, action: () => window.babyAPI?.hardwareBridgeSetDeviceEnabled?.(device.id, !device.enabled) ?? Promise.reject(new Error('当前版本不支持设备开关')) })}>{device.enabled ? '禁用' : '启用'}</button>
                    <button
                      type="button"
                      className="btn ghost small danger"
                      disabled={busy}
                      onClick={() => setPinRequest({
                          title: `家长验证后删除 ${device.name} 的配对`,
                          action: () => window.babyAPI?.hardwareBridgeDeleteDevice?.(device.id) ?? Promise.reject(new Error('当前版本不支持删除设备'))
                        })}
                    >家长删除配对</button>
                  </div>
                </article>
              )
            }) : <p className="empty-hint">还没有已配对设备。这里不会显示虚构的演示设备。</p>}
          </div>
        </>
      )}
      {error ? <p className="form-error" role="alert">{error}</p> : null}
      {pinRequest ? <PinGate title={pinRequest.title} onClose={() => setPinRequest(null)} onSuccess={() => {
        const action = pinRequest.action
        setPinRequest(null)
        void run(action)
      }} /> : null}
    </section>
  )
}
