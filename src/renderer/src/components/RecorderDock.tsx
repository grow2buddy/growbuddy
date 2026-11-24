import { useEffect, useState } from 'react'
import { formatRecordingDuration } from '@shared/recordings'
import type { Recording } from '@shared/types'
import { useApp } from '../store'
import { isAndroid } from '../lib/native'
import {
  defaultRecordingTitle,
  subscribeRecordingRequests,
  useScreenRecorder,
  type RecorderPreset,
  type SavedRecordingResult
} from '../lib/recorder'
import RecorderStartModal from './RecorderStartModal'

function isElectron(): boolean {
  return !isAndroid() && navigator.userAgent.includes('Electron')
}

/** 全局录屏浮条：空闲时是入口，录制中显示红点、时长与暂停/停止 */
export default function RecorderDock() {
  const { actions, activeChild, gameOpen } = useApp()
  const [modalOpen, setModalOpen] = useState(false)
  const [preset, setPreset] = useState<RecorderPreset>({
    kind: 'free',
    title: defaultRecordingTitle()
  })

  const handleSaved = (result: SavedRecordingResult) => {
    const recording: Recording = {
      id: result.id,
      childId: result.childId,
      kind: result.preset.kind,
      activityId: result.preset.activityId,
      epicId: result.preset.epicId,
      stageId: result.preset.stageId,
      title: result.preset.title,
      path: result.file.path,
      thumb: result.file.thumb,
      durationSec: result.durationSec,
      size: result.file.size,
      mime: result.file.mime,
      date: result.date,
      at: result.at,
      by: 'child',
      shared: false
    }
    actions.addRecording(recording)
    actions.showToast('视频已保存到「我的作品 · 视频」')
  }

  const recorder = useScreenRecorder({ onSaved: handleSaved })
  const { phase } = recorder

  useEffect(
    () =>
      subscribeRecordingRequests((next) => {
        if (phase !== 'idle') {
          actions.showToast('正在录屏，请先结束当前这段录制')
          return
        }
        setPreset(next)
        setModalOpen(true)
      }),
    [actions, phase]
  )

  if (!isElectron()) return null

  // 内置游戏全屏层打开且当前没在录屏时，隐藏录屏入口浮条避免遮挡游戏；录制中仍保留以便停止
  if (gameOpen && phase === 'idle') return null

  const recording = phase === 'recording' || phase === 'paused'
  const saving = phase === 'saving'

  const startRecording = async (sourceId: string, nextPreset: RecorderPreset) => {
    if (!activeChild) {
      actions.showToast('先在首页选择一个孩子档案，再开始录屏')
      setModalOpen(false)
      return
    }
    setModalOpen(false)
    await recorder.start({ sourceId, preset: nextPreset, childId: activeChild.id })
  }

  return (
    <>
      <div className={`recorder-dock ${recording || saving ? 'active' : ''}`}>
        {phase === 'idle' && !modalOpen && (
          <button
            type="button"
            className="recorder-trigger"
            title="录制屏幕或窗口"
            onClick={() => {
              setPreset({ kind: 'free', title: defaultRecordingTitle() })
              setModalOpen(true)
            }}
          >
            🎥 录屏
          </button>
        )}

        {(recording || saving || phase === 'starting') && (
          <div className={`recorder-panel ${saving ? 'saving' : ''}`} role="status" aria-live="polite">
            <span className={`recorder-dot ${phase}`} />
            <strong className="recorder-time">{formatRecordingDuration(recorder.elapsedSec)}</strong>
            <span className="recorder-label">
              {saving ? '正在保存…' : phase === 'starting' ? '准备中…' : phase === 'paused' ? '已暂停' : '正在录屏'}
            </span>
            {phase === 'recording' && (
              <button type="button" className="btn-ghost recorder-btn" onClick={recorder.pause}>
                暂停
              </button>
            )}
            {phase === 'paused' && (
              <button type="button" className="btn-ghost recorder-btn" onClick={recorder.resume}>
                继续
              </button>
            )}
            {recording && (
              <>
                <button type="button" className="btn-primary recorder-btn" onClick={recorder.stop}>
                  停止并保存
                </button>
                <button type="button" className="btn-ghost recorder-btn" onClick={recorder.cancel}>
                  取消
                </button>
              </>
            )}
          </div>
        )}
      </div>

      {recorder.error && (
        <div className="recorder-error" role="alert">
          <span>{recorder.error}</span>
          <button type="button" className="btn-ghost recorder-btn" onClick={recorder.clearError}>
            知道了
          </button>
        </div>
      )}

      {modalOpen && (
        <RecorderStartModal
          preset={preset}
          busy={phase === 'starting'}
          onClose={() => setModalOpen(false)}
          onStart={(sourceId, nextPreset) => void startRecording(sourceId, nextPreset)}
        />
      )}
    </>
  )
}
