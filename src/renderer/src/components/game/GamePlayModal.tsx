import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useApp } from '../../store'
import { formatRemaining, isTimerEnded, timerRemainingMs } from '../../lib/timer'
import { getGameMeta } from '../../lib/games/catalog'
import type { GameController, GameRoundResult } from '../../lib/games/types'
import { playEpicRetrySound, playEpicSuccessSound, playTimerEndSound } from '../../lib/sound'
import { confirm } from '../../lib/confirm'
import PhaserGame from './PhaserGame'

interface Props {
  redemptionId: string
  onClose: () => void
}

export default function GamePlayModal({ redemptionId, onClose }: Props) {
  const { data, actions } = useApp()
  const record = data?.redemptions.find((item) => item.id === redemptionId)
  const meta = getGameMeta(record?.gameId)
  const mode = record?.playMode === 'rounds' ? 'rounds' : 'time'
  const totalPlays = Math.max(1, record?.plays ?? 1)
  const playsUsed = Math.max(0, record?.playsUsed ?? 0)
  const roundsLeft = Math.max(0, totalPlays - playsUsed)

  const [now, setNow] = useState(Date.now())
  const [score, setScore] = useState(0)
  const [result, setResult] = useState<GameRoundResult | null>(null)
  const [controller, setController] = useState<GameController | null>(null)
  const [timeUp, setTimeUp] = useState(false)
  const endSoundPlayed = useRef(false)

  useEffect(() => {
    const handle = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(handle)
  }, [])

  // 游戏全屏层打开时隐藏全局计时/录屏浮条，关闭时恢复
  useEffect(() => {
    actions.setGameOpen(true)
    return () => actions.setGameOpen(false)
  }, [actions])

  const timer = [...(data?.timers ?? [])]
    .reverse()
    .find((item) => item.redemptionId === redemptionId && item.status === 'running')
  const remainingMs = timer ? Math.max(0, timerRemainingMs(timer, now)) : 0
  const running = !!timer && !isTimerEnded(timer, now)
  const started = record?.used === true

  useEffect(() => {
    if (mode !== 'time' || !started || running) return
    if (!timeUp) {
      setTimeUp(true)
      if (!endSoundPlayed.current) {
        endSoundPlayed.current = true
        playTimerEndSound()
      }
    }
  }, [mode, started, running, timeUp])

  if (!record || !meta) {
    return createPortal(
      <div className="game-stage" data-testid="game-stage">
        <div className="game-missing">
          <p>该游戏暂不可用</p>
          <button type="button" className="btn btn-primary" onClick={onClose}>
            返回
          </button>
        </div>
      </div>,
      document.body
    )
  }

  const paused = !!result || timeUp
  const showDpad = meta.controls !== 'pointer'
  const canRotate = typeof controller?.rotate === 'function'
  const canDrop = typeof controller?.drop === 'function'

  const handleRoundEnd = (roundResult: GameRoundResult) => {
    if (roundResult.win === false) playEpicRetrySound()
    else playEpicSuccessSound()
    setResult(roundResult)
    if (mode === 'rounds' && roundsLeft > 0) {
      actions.recordGameRound(record.id)
    }
  }

  const handleAgain = () => {
    if (mode === 'rounds' && roundsLeft <= 0) return
    setResult(null)
    setScore(0)
    controller?.restart()
  }

  const handleExit = async () => {
    if (mode === 'time' && running && !timeUp) {
      const ok = await confirm({
        title: '现在退出游戏？',
        message: '剩余的游戏时间不会保留，下次需要重新兑换。',
        confirmText: '退出游戏',
        cancelText: '再玩一会',
        tone: 'warn',
        icon: '⏳'
      })
      if (!ok) return
    }
    onClose()
  }

  return createPortal(
    <div className="game-stage" data-testid="game-stage">
      <div className="game-panel">
        <div className="game-hud">
          <div className="game-hud-title">
            <span className="game-hud-emoji">{meta.emoji}</span>
            <div>
              <strong>{meta.name}</strong>
              <small>{meta.tagline}</small>
            </div>
          </div>
          <div className="game-hud-status">
            {mode === 'time' ? (
              <span className={remainingMs <= 60_000 ? 'game-clock urgent' : 'game-clock'}>
                {running ? formatRemaining(remainingMs) : '时间到'}
              </span>
            ) : (
              <span className="game-clock">还剩 {roundsLeft} 局</span>
            )}
            <span className="game-score">得分 {score}</span>
          </div>
          <button type="button" className="btn btn-ghost game-exit" onClick={handleExit}>
            退出
          </button>
        </div>

        <div className="game-body">
          <PhaserGame
            gameId={record.gameId ?? ''}
            paused={paused}
            onScore={setScore}
            onRoundEnd={handleRoundEnd}
            onController={setController}
          />
          {showDpad && (
            <div className="game-dpad" aria-label="方向控制">
              <button type="button" onClick={() => controller?.direction('up')} aria-label="上">
                ↑
              </button>
              <button type="button" onClick={() => controller?.direction('left')} aria-label="左">
                ←
              </button>
              <button type="button" onClick={() => controller?.direction('down')} aria-label="下">
                ↓
              </button>
              <button type="button" onClick={() => controller?.direction('right')} aria-label="右">
                →
              </button>
              {canRotate && (
                <button
                  type="button"
                  className="game-dpad-action"
                  onClick={() => controller?.rotate?.()}
                  aria-label="旋转"
                >
                  ↻
                </button>
              )}
              {canDrop && (
                <button
                  type="button"
                  className="game-dpad-action"
                  onClick={() => controller?.drop?.()}
                  aria-label="速降"
                >
                  ⤓
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      {timeUp && (
        <div className="game-overlay">
          <div className="game-overlay-card">
            <span className="game-overlay-emoji">⏰</span>
            <h3>时间到，让眼睛休息一下</h3>
            <p>这次游戏时间用完了，下次攒够勋章再来玩。</p>
            <button type="button" className="btn btn-primary" onClick={onClose}>
              结束
            </button>
          </div>
        </div>
      )}

      {!timeUp && result && (
        <div className="game-overlay">
          <div className="game-overlay-card">
            <span className="game-overlay-emoji">{result.win === false ? '💪' : '🎉'}</span>
            <h3>{result.win === false ? '再来一次会更棒' : '本局结束'}</h3>
            <p>得分 {result.score}</p>
            {mode === 'rounds' &&
              (roundsLeft > 0 ? (
                <p className="game-overlay-hint">还剩 {roundsLeft} 局</p>
              ) : (
                <p className="game-overlay-hint">这次游戏局数用完了</p>
              ))}
            <div className="game-overlay-actions">
              {mode === 'time' || roundsLeft > 0 ? (
                <button type="button" className="btn btn-primary" onClick={handleAgain}>
                  再来一局
                </button>
              ) : null}
              <button type="button" className="btn btn-ghost" onClick={onClose}>
                结束
              </button>
            </div>
          </div>
        </div>
      )}
    </div>,
    document.body
  )
}
