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
    <div className="screen epic-screen">
      <div className="screen-head">
        <div className="screen-head-copy">
          <span className="screen-kicker">亲子频道 · 把成就亮给全家看</span>
          <div className="screen-title">亲子点亮上大屏</div>
          <div className="screen-sub">
            孩子讲完史诗后，家长按遥控器确认，让这一刻留在全家的记忆里
          </div>
        </div>
        <div className={`epic-count${data.items.length > 0 ? ' has-items' : ''}`}>
          <strong>{data.items.length}</strong>
          <span>个关卡等你点亮</span>
        </div>
      </div>

      <div className="epic-layout">
        <main className="epic-stage">
          <div className="epic-stage-head">
            <div>
              <span>今晚待点亮</span>
              <strong>{data.items.length > 0 ? '孩子已经准备好啦' : '安静地等待下一段故事'}</strong>
            </div>
            <em>按 OK 确认，按返回键退出</em>
          </div>
          {data.items.length === 0 ? (
            <div className="empty-state epic-empty">
              <div className="empty-emoji">🌙</div>
              <div className="empty-title">暂时没有等待点亮的关卡</div>
              <div className="empty-text">
                孩子在电脑上点「讲给家人听」之后，这里会出现关卡，按下 OK 就能点亮。
              </div>
              <div className="epic-empty-note">点亮记录会同步到电脑上的成长档案</div>
            </div>
          ) : (
            <div className="epic-grid">
              {data.items.slice(0, 6).map((item, index) => (
                <button
                  key={item.recordId}
                  type="button"
                  data-focusable
                  className="epic-card"
                  onClick={() => setSelected(item)}
                >
                  <span className="epic-index">{String(index + 1).padStart(2, '0')}</span>
                  <span className="epic-emoji">{item.stageEmoji || '📜'}</span>
                  <span className="epic-body">
                    <span className="epic-child">{item.childName} 想讲给你听</span>
                    <span className="epic-title">{item.stageTitle}</span>
                    <span className="epic-date">{item.date} · 已讲完，等待家人确认</span>
                  </span>
                  <span className="epic-action">
                    <span className="epic-go">OK 点亮</span>
                    <em>点亮后写入成长档案</em>
                  </span>
                </button>
              ))}
            </div>
          )}
        </main>

        <aside className="epic-guide">
          <span className="epic-guide-mark">✨</span>
          <div className="epic-guide-title">怎么点亮？</div>
          <ol>
            <li>
              <b>1</b>
              <span>孩子在电脑上完成一关史诗，点「讲给家人听」</span>
            </li>
            <li>
              <b>2</b>
              <span>电视上会跳出这一关，全家人一起听完</span>
            </li>
            <li>
              <b>3</b>
              <span>家长按遥控器 OK，确认点亮</span>
            </li>
            <li>
              <b>4</b>
              <span>勋章和称号会同步回电脑的成长档案</span>
            </li>
          </ol>
          <div className="epic-guide-foot">
            <span className={`epic-pin${data.requirePin ? ' is-locked' : ''}`}>
              {data.requirePin ? '🔒 点亮需要家长密码' : '✓ 已关闭家长密码'}
            </span>
            <p>
              {data.requirePin
                ? '确认时会弹出 4 位密码键盘，避免孩子自己点亮。'
                : '可以在电脑的「家庭电视大屏」设置里开启家长密码。'}
            </p>
          </div>
        </aside>
      </div>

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
