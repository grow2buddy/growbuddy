import { useEffect, useRef } from 'react'
import type Phaser from 'phaser'
import { createGameScene } from '../../lib/games/loader'
import type {
  GameCallbacks,
  GameController,
  GameRoundResult
} from '../../lib/games/types'

const SIZE = 720

interface Props {
  gameId: string
  paused?: boolean
  onScore: (score: number) => void
  onRoundEnd: (result: GameRoundResult) => void
  onController: (controller: GameController | null) => void
}

export default function PhaserGame({
  gameId,
  paused = false,
  onScore,
  onRoundEnd,
  onController
}: Props) {
  const hostRef = useRef<HTMLDivElement>(null)
  const gameRef = useRef<Phaser.Game | null>(null)
  const controllerRef = useRef<GameController | null>(null)
  const callbacksRef = useRef({ onScore, onRoundEnd, onController })
  const pausedRef = useRef(paused)

  callbacksRef.current = { onScore, onRoundEnd, onController }
  pausedRef.current = paused

  useEffect(() => {
    const host = hostRef.current
    if (!host) return
    let cancelled = false
    let game: Phaser.Game | null = null

    const callbacks: GameCallbacks = {
      onReady: (controller) => {
        if (cancelled) return
        controllerRef.current = controller
        callbacksRef.current.onController(controller)
        if (pausedRef.current) controller.pause()
      },
      onScore: (score) => callbacksRef.current.onScore(score),
      onRoundEnd: (result) => callbacksRef.current.onRoundEnd(result)
    }

    const mount = async () => {
      const [{ default: Phaser }, scene] = await Promise.all([
        import('phaser'),
        createGameScene(gameId, callbacks)
      ])
      if (cancelled || !scene) return
      game = new Phaser.Game({
        type: Phaser.CANVAS,
        width: SIZE,
        height: SIZE,
        parent: host,
        backgroundColor: '#f7f4ed',
        scale: {
          mode: Phaser.Scale.FIT,
          autoCenter: Phaser.Scale.CENTER_BOTH
        },
        scene
      })
      gameRef.current = game
    }

    void mount()

    return () => {
      cancelled = true
      controllerRef.current = null
      callbacksRef.current.onController(null)
      game?.destroy(true)
      gameRef.current = null
    }
  }, [gameId])

  useEffect(() => {
    const controller = controllerRef.current
    if (!controller) return
    if (paused) controller.pause()
    else controller.resume()
  }, [paused])

  return <div className="game-canvas" ref={hostRef} data-testid="game-canvas" />
}
