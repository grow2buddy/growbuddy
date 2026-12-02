import { useState } from 'react'
import { syncEngine } from '../lib/store'

export default function PairScreen() {
  const [serverUrl, setServerUrl] = useState('https://growbuddy.xin-lai.com')
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const submit = async () => {
    if (busy) return
    setBusy(true)
    setError(null)
    const result = await syncEngine.pair({ serverUrl, code })
    setBusy(false)
    if (!result.ok) setError(result.error ?? '配对失败，请重试')
  }

  return (
    <div className="pair-screen">
      <div className="pair-hero">
        <span className="pair-logo" aria-hidden="true">
          🌱
        </span>
        <h1>宝贝快长大</h1>
        <p>轻量记录 · 和电脑上的小花园同步</p>
      </div>

      <form
        className="card pair-card"
        onSubmit={(event) => {
          event.preventDefault()
          void submit()
        }}
      >
        <label className="field">
          <span>服务器地址</span>
          <input
            type="url"
            value={serverUrl}
            onChange={(event) => setServerUrl(event.target.value)}
            placeholder="https://growbuddy.xin-lai.com"
            autoComplete="off"
            spellCheck={false}
            inputMode="url"
          />
        </label>
        <label className="field">
          <span>6 位配对码</span>
          <input
            className="pair-code-input"
            type="text"
            value={code}
            onChange={(event) => setCode(event.target.value.replace(/\D/g, '').slice(0, 6))}
            placeholder="000000"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
          />
        </label>
        {error && <p className="field-error">{error}</p>}
        <button type="submit" className="btn btn-primary" disabled={busy}>
          {busy ? '正在配对…' : '开始配对'}
        </button>
      </form>

      <div className="pair-guide">
        <strong>怎么拿到配对码？</strong>
        <ol>
          <li>打开电脑上的「宝贝快长大」</li>
          <li>进入家长中心 → 设置 → 手机与平板</li>
          <li>点「生成配对码」，把 6 位数字填到这里</li>
        </ol>
        <p>配对后，同一 Wi-Fi 会自动走局域网直连；在外用流量则通过云端同步。</p>
      </div>
    </div>
  )
}
