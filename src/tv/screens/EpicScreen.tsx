import { useEffect, useState } from 'react'
import type { TvEpicPendingItem } from '@shared/tv'
import { confirmEpic, fetchEpicPending, messageOf } from '../api'
import { Confetti } from '../components/Confetti'
import { PinPad } from '../components/PinPad'
import { focusDefault, useBack } from '../spatialNav'
import { usePolling } from '../usePolling'

export function EpicScreen() {
  const { data, error, reload } = usePolling(fetchEpicPending, 15_000)
  const [selected, setSelected] = useState<TvEpicPendingItem | null>(null)
  const [step, setStep] = useState<'confirm' | 'pin'>('confirm')
  const [pin, setPin] = useState('')
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState('')
  const [celebrate, setCelebrate] = useState('')

  useEffect(() => {
    if (!selected) return
    setStep('confirm')
    setPin('')
    setFailure('')
    focusDefault()
  }, [selected])

  useEffect(() => {
    if (!celebrate) return
    const timer = window.setTimeout(() => {
      setCelebrate('')
      focusDefault()
    }, 4200)
    return () => window.clearTimeout(timer)
  }, [celebrate])

  useBack(() => {
    if (celebrate) {
      setCelebrate('')
      return true
    }
    if (selected && !busy) {
      setSelected(null)
      return true
    }
    return false
  })

  const submit = async (pinValue: string): Promise<void> => {
    if (!selected || busy) return
    setBusy(true)
    setFailure('')
    try {
      const result = await confirmEpic(selected.recordId, pinValue)
      if (!result.ok) {
        setFailure(result.error ?? '点亮失败，请重试')
        setPin('')
        focusDefault()
        return
      }
      setCelebrate(result.message ?? `${selected.childName}点亮了《${selected.stageTitle}》`)
      setSelected(null)
      setPin('')
      void reload()
    } catch (caught) {
      setFailure(messageOf(caught))
      setPin('')
    } finally {
      setBusy(false)
    }
  }

  if (!data) {
    return (
      <div className="screen">
        <div className={error ? 'error-hint' : 'loading-hint'}>
          {error || '正在等待孩子的史诗…'}
        </div>
      </div>
    )
  }

  return (
    <div className="screen">
      <div className="screen-head">
        <div>
          <div className="screen-title">亲子点亮上大屏</div>
          <div className="screen-sub">
            孩子讲完史诗后，家长按遥控器确认，让成就亮在全家人的屏幕上
          </div>
        </div>
        <div className="screen-sub">
          {data.items.length > 0 ? `有 ${data.items.length} 个关卡等你点亮` : ''}
        </div>
      </div>

      {data.items.length === 0 ? (
        <div className="empty-state">
          <div className="empty-emoji">🌙</div>
          <div className="empty-title">暂时没有等待点亮的关卡</div>
          <div className="empty-text">
            孩子在电脑上点「讲给家人听」之后，这里会出现关卡，按下 OK 就能点亮。
          </div>
        </div>
      ) : (
        <div className="epic-grid">
          {data.items.map((item) => (
            <button
              key={item.recordId}
              type="button"
              data-focusable
              className="epic-card"
              onClick={() => setSelected(item)}
            >
              <span className="epic-emoji">{item.stageEmoji || '📜'}</span>
              <span className="epic-body">
                <span className="epic-child">{item.childName} 想讲给你听</span>
                <span className="epic-title">{item.stageTitle}</span>
                <span className="epic-date">{item.date}</span>
              </span>
              <span className="epic-go">OK 点亮</span>
            </button>
          ))}
        </div>
      )}

      {selected ? (
        <div className="overlay" data-focus-scope>
          <div className="dialog">
            {step === 'confirm' ? (
              <>
                <div className="dialog-emoji">{selected.stageEmoji || '📜'}</div>
                <div className="dialog-title">
                  {selected.childName} 讲完了《{selected.stageTitle}》
                </div>
                <div className="dialog-text">
                  {data.requirePin
                    ? '点亮后，电脑上的勋章和称号会同时更新。需要输入家长密码。'
                    : '点亮后，电脑上的勋章和称号会同时更新。'}
                </div>
                {failure ? <div className="error-text">{failure}</div> : null}
                <div className="dialog-actions">
                  <button
                    type="button"
                    data-focusable
                    className="btn btn-ghost"
                    disabled={busy}
                    onClick={() => setSelected(null)}
                  >
                    再等等
                  </button>
                  <button
                    type="button"
                    data-focusable
                    data-autofocus
                    className="btn btn-primary"
                    disabled={busy}
                    onClick={() => {
                      if (data.requirePin) {
                        setStep('pin')
                        focusDefault()
                      } else {
                        void submit('')
                      }
                    }}
                  >
                    点亮成就
                  </button>
                </div>
                {busy ? <div className="busy-text">正在点亮…</div> : null}
              </>
            ) : (
              <>
                <div className="dialog-emoji">🔒</div>
                <div className="dialog-title">请输入家长密码</div>
                <div className="dialog-text">点亮会同步到电脑上的勋章和称号</div>
                <PinPad
                  value={pin}
                  onChange={setPin}
                  onSubmit={(value) => {
                    void submit(value)
                  }}
                  disabled={busy}
                />
                {failure ? <div className="error-text">{failure}</div> : null}
                {busy ? <div className="busy-text">正在点亮…</div> : null}
                <div className="dialog-actions">
                  <button
                    type="button"
                    data-focusable
                    className="btn btn-ghost"
                    disabled={busy}
                    onClick={() => setSelected(null)}
                  >
                    取消
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      ) : null}

      {celebrate ? (
        <>
          <Confetti />
          <div className="celebrate-layer">
            <div className="celebrate-card">
              <div className="celebrate-emoji">🎉</div>
              <div className="celebrate-title">点亮成功</div>
              <div className="celebrate-text">{celebrate}</div>
            </div>
          </div>
        </>
      ) : null}
    </div>
  )
}
