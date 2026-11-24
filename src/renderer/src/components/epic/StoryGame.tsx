import { useEffect, useMemo, useState } from 'react'
import type { EpicStoryboard } from '@shared/epic'
import { playEpicPlaceSound, playEpicSuccessSound } from '../../lib/sound'
import { GlossaryText } from './GlossaryText'
import type { EpicGameProps } from './games'

const PORTRAITS: Record<string, string> = {
  比特: '🤖',
  小括号: '🟢',
  调试怪兽: '👾',
  产品经理: '🧑‍💼',
  星仔: '⭐',
  小伽: '🔭'
}

/** 动画分镜：点击推进字幕，看完全部分镜即通过 */
export function StoryGame({ spec, onWin, onProgress }: EpicGameProps) {
  const scenes = useMemo(() => (spec.data.scenes ?? []) as EpicStoryboard[], [spec.data.scenes])
  const [sceneIndex, setSceneIndex] = useState(0)
  const [lineIndex, setLineIndex] = useState(0)
  const [finished, setFinished] = useState(false)
  const scene = scenes[sceneIndex]
  const line = scene?.lines[lineIndex]

  useEffect(() => {
    const total = scenes.reduce((sum, item) => sum + item.lines.length, 0)
    const done = scenes.slice(0, sceneIndex).reduce((sum, item) => sum + item.lines.length, 0) + lineIndex
    onProgress?.(Math.min(done, total), total)
  }, [sceneIndex, lineIndex, scenes, onProgress])

  if (scenes.length === 0) {
    return (
      <div className="game game-story">
        <p className="game-footnote">这一幕还没有准备好，退出重进一次吧。</p>
      </div>
    )
  }

  function next() {
    if (!scene) return
    if (lineIndex < scene.lines.length - 1) {
      setLineIndex(lineIndex + 1)
      playEpicPlaceSound()
      return
    }
    if (sceneIndex < scenes.length - 1) {
      setSceneIndex(sceneIndex + 1)
      setLineIndex(0)
      playEpicPlaceSound()
      return
    }
    if (!finished) {
      setFinished(true)
      playEpicSuccessSound()
      onWin({ scenes: scenes.length })
    }
  }

  return (
    <div className="game game-story">
      <div className={`story-scene story-scene-${sceneIndex % 3}`} data-testid="story-scene">
        <span className="story-scene-name">{scene?.scene}</span>
        <span className="story-scene-deco" aria-hidden="true">
          {spec.skin === 'star'
            ? ['🌙', '✳️', '🔭'][sceneIndex % 3]
            : sceneIndex % 3 === 0
              ? '🌊'
              : sceneIndex % 3 === 1
                ? '🎤'
                : '🏆'}
        </span>
      </div>
      <div className="story-stage">
        <span className="story-portrait" aria-hidden="true">
          {PORTRAITS[line?.speaker ?? ''] ?? '💬'}
        </span>
        <div className="story-bubble" key={`${sceneIndex}-${lineIndex}`}>
          <strong>{line?.speaker ?? '比特'}</strong>
          <p>
            <GlossaryText text={line?.text ?? ''} />
          </p>
        </div>
      </div>
      <div className="story-dots" aria-label="分镜进度">
        {scenes.map((item, index) => (
          <span key={item.scene} className={index <= sceneIndex ? 'is-done' : ''} />
        ))}
      </div>
      <button
        type="button"
        className="btn primary"
        onClick={next}
        data-testid="story-next"
        disabled={finished}
      >
        {finished ? '看完了' : '继续'}
      </button>
      <p className="game-footnote">
        {spec.skin === 'star' ? '看完这段星空分镜，就把故事讲给家人听。' : '看完彩排分镜，就可以提交作品啦。'}
      </p>
    </div>
  )
}
