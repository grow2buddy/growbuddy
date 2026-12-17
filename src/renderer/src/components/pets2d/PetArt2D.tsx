import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent as ReactKeyboardEvent
} from 'react'
import { getSpecies, stageIndexOf } from '../../lib/pets/catalog'
import type { CareAction } from '@shared/types'
import { PET_ROOM_URL, petExpressionFile, petExpressionSetKey, petMainSpriteFile, petSpriteFile } from '../../lib/pets/sprites'
import type { PetExpression } from '../../lib/pets/sprites'

/**
 * 养成页 2D 舞台（治愈绘本位图版）。
 *
 * 设计：
 * - 对外属性与原养成舞台保持兼容（speciesId / exp / careTrigger），额外接收 mood；
 * - 角色与阶段全部使用 pets2d 位图立绘，背景为阳光儿童房位图；
 * - <PetSpriteImg> 在阶段图缺失/加载失败时自动回退主形态，避免破图；
 * - 照顾动作与“点一点宠物”播放粒子与整体反馈，不再加载 GLB / SVG 骨骼。
 */
export interface PetArt2DProps {
  speciesId: string
  exp: number
  careTrigger?: { action: CareAction; nonce: number } | null
  mood?: number
  /** 临时展示的形态（“变个术法”回看）；缺省按 exp 推导真实形态，不影响成长数据 */
  stageOverride?: number | null
}

/** 舞台内可被一次性动画驱动的关节（覆盖狐狸 / 通用宠物 / 植物三套 class） */
const PART_SELECTOR = {
  head: '.fox-head, .rig-head',
  tail: '.fox-tail, .rig-tail',
  eyes: '.fox-eye, .rig-eye',
  crop: '.plant-sway'
} as const

type Reaction = CareAction | 'pet'
type ParticleKind = 'float' | 'toss' | 'drop' | 'burst'
type FoxMood = 'idle' | 'happy' | 'sleepy'

interface ExpressionLayer {
  kind: PetExpression
  src: string
}

interface Particle {
  id: string
  seq: number
  emoji: string
  dx: number
  dy: number
  size: number
  delay: number
  kind: ParticleKind
}

const EMOJI_POOL: Record<Reaction, string[]> = {
  feed: ['🍖', '❤️', '✨', '😋'],
  water: ['💧', '🌿', '💙', '✨'],
  play: ['⭐', '🎾', '✨', '💛'],
  pet: ['❤️', '💛', '✨', '😆']
}

/** 植物的“施肥”改用嫩芽与叶子，避免出现肉块 */
const PLANT_FEED_POOL = ['🌱', '🌿', '💚', '✨']

function prefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  )
}

/** 按互动类型生成粒子：喂食抛物入口、浇水下落、玩耍向四周爆发、其余上浮 */
function buildParticles(action: Reaction, seq: number, isPlant: boolean): Particle[] {
  const pool =
    isPlant && action === 'feed'
      ? PLANT_FEED_POOL
      : (EMOJI_POOL[action] ?? EMOJI_POOL.pet)
  const count = action === 'water' ? 10 : 8
  return Array.from({ length: count }, (_, i) => {
    let kind: ParticleKind = 'float'
    let dx = (Math.random() - 0.5) * 150
    const dy = 0

    if (isPlant) {
      // 植物：浇水以水滴下落为主，其余互动飘嫩叶/爱心
      if (action === 'water' && i % 4 !== 0) {
        kind = 'drop'
        dx = (Math.random() - 0.5) * 120
      }
    } else if (action === 'feed') {
      if (i % 4 !== 3) {
        kind = 'toss'
        dx = (Math.random() - 0.5) * 90
      }
    } else if (action === 'play') {
      kind = 'burst'
      dx = (Math.random() - 0.5) * 220
    }

    const burstDy = kind === 'burst' ? -30 - Math.random() * 110 : dy

    return {
      id: `${seq}-${i}`,
      seq,
      emoji: pool[i % pool.length],
      dx,
      dy: burstDy,
      size: 20 + Math.random() * 14,
      delay: Math.random() * 0.12,
      kind
    }
  })
}

/** 阶段位图：加载失败时自动回退主形态，主形态也失败则隐藏避免裂图。 */
function PetSpriteImg({
  stageUrl,
  fallbackUrl,
  alt,
  expressionLayers,
  expressionSet,
  foxMood,
  blinking,
  sleeping
}: {
  stageUrl: string
  fallbackUrl?: string | null
  alt: string
  expressionLayers?: ExpressionLayer[]
  expressionSet?: string | null
  foxMood?: FoxMood
  blinking?: boolean
  sleeping?: boolean
}) {
  const [src, setSrc] = useState(stageUrl)
  const [fallbackUsed, setFallbackUsed] = useState(false)
  const [hidden, setHidden] = useState(false)

  useEffect(() => {
    setSrc(stageUrl)
    setFallbackUsed(false)
    setHidden(false)
  }, [stageUrl])

  const baseImg = (
    <img
      className="pet2d-sprite pet2d-layer-base"
      src={src}
      alt={alt}
      draggable={false}
      onError={(event) => {
        if (!fallbackUsed && fallbackUrl && fallbackUrl !== src) {
          setFallbackUsed(true)
          setSrc(fallbackUrl)
        } else {
          setHidden(true)
          event.currentTarget.style.visibility = 'hidden'
        }
      }}
    />
  )

  if (!expressionLayers?.length) return baseImg

  return (
    <span
      className="pet2d-sprite-stack"
      data-expression-set={expressionSet ?? undefined}
      data-fox-mood={foxMood ?? 'idle'}
      data-blinking={blinking ? 'true' : 'false'}
      data-hidden={hidden ? 'true' : 'false'}
    >
      {baseImg}
      {expressionLayers.map((layer) => (
        <img
          key={layer.kind}
          className={`pet2d-sprite pet2d-expr pet2d-expr--${layer.kind}`}
          src={layer.src}
          alt=""
          aria-hidden="true"
          draggable={false}
          onError={(event) => {
            event.currentTarget.style.display = 'none'
          }}
        />
      ))}
      {sleeping && (
        <span className="pet2d-sleep-zzz" aria-hidden="true">
          z
        </span>
      )}
    </span>
  )
}

export default function PetArt2D({
  speciesId,
  exp,
  careTrigger,
  mood = 80,
  stageOverride = null
}: PetArt2DProps) {
  const lookRef = useRef<HTMLDivElement | null>(null)
  const burstRef = useRef<HTMLDivElement | null>(null)
  const reactionTimerRef = useRef<number | undefined>(undefined)
  const seqRef = useRef(0)
  const [particles, setParticles] = useState<Particle[]>([])
  const [foxReaction, setFoxReaction] = useState<'happy' | null>(null)
  const [blinking, setBlinking] = useState(false)

  const species = getSpecies(speciesId)
  const realStageIndex = species ? stageIndexOf(species, exp) : 0
  const stageIndex =
    typeof stageOverride === 'number' && species
      ? Math.min(Math.max(0, Math.floor(stageOverride)), species.stages.length - 1)
      : realStageIndex
  const isPlant = species?.kind === 'plant'
  // 位图立绘自身已控制构图与阶段比例，外层不再叠加成长缩放。
  const spriteUrl = petSpriteFile(speciesId, stageIndex)
  const mainUrl = petMainSpriteFile(speciesId)
  const expressionSet = petExpressionSetKey(speciesId, stageIndex)
  const cinematic = Boolean(expressionSet) && Boolean(spriteUrl)
  // 位图自身已通过头身比/构图表现成长，外层不再按阶段缩放。
  const scale = 1
  const emoji = species?.stages[stageIndex]?.emoji ?? '🐾'
  const stageMood = mood < 35 ? 'low' : 'normal'
  const foxMood: FoxMood = foxReaction ?? (stageMood === 'low' ? 'sleepy' : 'idle')

  const expressionLayers = useMemo<ExpressionLayer[]>(() => {
    if (!cinematic) return []
    return (['blink', 'happy', 'sleepy'] as PetExpression[])
      .map((kind) => {
        const src = petExpressionFile(speciesId, stageIndex, kind)
        return src ? { kind, src } : null
      })
      .filter((layer): layer is ExpressionLayer => layer !== null)
  }, [cinematic, speciesId, stageIndex])

  const nonce = careTrigger?.nonce ?? 0
  const careAction = careTrigger?.action

  /** 播放一次互动反应（照顾按钮或点击舞台共用） */
  const playReaction = useCallback(
    (action: Reaction) => {
      const seq = ++seqRef.current
      setParticles(buildParticles(action, seq, isPlant))
      window.setTimeout(() => {
        setParticles((prev) => prev.filter((p) => p.seq !== seq))
      }, 1700)

      if (cinematic && action !== 'water') {
        setFoxReaction('happy')
        window.clearTimeout(reactionTimerRef.current)
        reactionTimerRef.current = window.setTimeout(
          () => setFoxReaction(null),
          action === 'feed' ? 1900 : 1500
        )
      }

      if (prefersReducedMotion()) return

      const root = burstRef.current
      if (!root) return

      const $ = (selector: string) => root.querySelector<Element>(selector)
      const $$ = (selector: string) => Array.from(root.querySelectorAll<Element>(selector))
      const SPRING = 'cubic-bezier(.34,1.56,.64,1)'

      const animate = (el: Element | null, keyframes: Keyframe[], duration: number, easing = SPRING) => {
        if (!el) return
        el.animate(keyframes, { duration, easing })
      }

      const burst = burstRef.current
      const head = $(PART_SELECTOR.head)
      const tail = $(PART_SELECTOR.tail)
      const crop = $(PART_SELECTOR.crop)
      const eyes = $$(PART_SELECTOR.eyes)

      const happyEyes = () =>
        eyes.forEach((eye) =>
          animate(
            eye,
            [
              { transform: 'scaleY(1)' },
              { transform: 'scaleY(0.2)' },
              { transform: 'scaleY(1)' },
              { transform: 'scaleY(0.28)' },
              { transform: 'scaleY(1)' }
            ],
            560,
            'ease-in-out'
          )
        )

      // 植物：浇水 / 被逗时整体轻晃，作物做一次舒展生长
      if (crop) {
        animate(
          burst,
          [
            { transform: 'rotate(0deg)' },
            { transform: 'rotate(-6deg)' },
            { transform: 'rotate(5deg)' },
            { transform: 'rotate(-2deg)' },
            { transform: 'rotate(0deg)' }
          ],
          680
        )
        animate(
          crop,
          [
            { transform: 'scale(1) rotate(0deg)' },
            { transform: 'scale(1.1) rotate(-3deg)' },
            { transform: 'scale(0.98) rotate(2deg)' },
            { transform: 'scale(1.05) rotate(-1deg)' },
            { transform: 'scale(1) rotate(0deg)' }
          ],
          720
        )
        return
      }

      if (action === 'feed') {
        // 咀嚼：小跳 + 头部快速点动 + 摇尾 + 眯眼
        animate(
          burst,
          [
            { transform: 'translateY(0) scale(1, 1)' },
            { transform: 'translateY(-8px) scale(.985, 1.03)', offset: .3 },
            { transform: 'translateY(0) scale(1.05, .95)', offset: .56 },
            { transform: 'translateY(-4px) scale(.99, 1.015)', offset: .78 },
            { transform: 'translateY(0) scale(1, 1)' }
          ],
          560
        )
        animate(
          head,
          [
            { transform: 'rotate(0deg)' },
            { transform: 'rotate(8deg)' },
            { transform: 'rotate(-2deg)' },
            { transform: 'rotate(7deg)' },
            { transform: 'rotate(0deg)' }
          ],
          520,
          'ease-in-out'
        )
        animate(
          tail,
          [
            { transform: 'rotate(-6deg)' },
            { transform: 'rotate(16deg)' },
            { transform: 'rotate(-4deg)' },
            { transform: 'rotate(14deg)' },
            { transform: 'rotate(0deg)' }
          ],
          560
        )
        happyEyes()
        return
      }

      if (action === 'play') {
        // 玩耍：大幅蹦跳转体 + 尾巴快速狂摆
        animate(
          burst,
          [
            { transform: 'translateY(0) scale(1, 1) rotate(0deg)' },
            { transform: 'translateY(-26px) scale(.98, 1.04) rotate(-4deg)', offset: .32 },
            { transform: 'translateY(0) scale(1.08, .92) rotate(0deg)', offset: .62 },
            { transform: 'translateY(-12px) scale(.99, 1.02) rotate(3deg)', offset: .8 },
            { transform: 'translateY(0) scale(1, 1) rotate(0deg)' }
          ],
          780
        )
        animate(
          tail,
          [
            { transform: 'rotate(-16deg)' },
            { transform: 'rotate(20deg)' },
            { transform: 'rotate(-16deg)' },
            { transform: 'rotate(20deg)' },
            { transform: 'rotate(0deg)' }
          ],
          640
        )
        happyEyes()
        return
      }

      // 点击抚摸 / 其它正向互动：轻快起跳 + 歪头蹭 + 摇尾
      animate(
        burst,
        [
          { transform: 'translateY(0) scale(1, 1)' },
          { transform: 'translateY(-14px) scale(.985, 1.035)', offset: .34 },
          { transform: 'translateY(0) scale(1.075, .925)', offset: .68 },
          { transform: 'translateY(-3px) scale(.99, 1.015)', offset: .84 },
          { transform: 'translateY(0) scale(1, 1)' }
        ],
        620
      )
      animate(
        head,
        [
          { transform: 'rotate(0deg)' },
          { transform: 'rotate(-9deg)' },
          { transform: 'rotate(6deg)' },
          { transform: 'rotate(-4deg)' },
          { transform: 'rotate(0deg)' }
        ],
        620,
        'ease-in-out'
      )
      animate(
        tail,
        [
          { transform: 'rotate(-4deg)' },
          { transform: 'rotate(15deg)' },
          { transform: 'rotate(-2deg)' },
          { transform: 'rotate(12deg)' },
          { transform: 'rotate(0deg)' }
        ],
        600
      )
      happyEyes()
    },
    [cinematic, isPlant]
  )

  // 照顾按钮触发（nonce 变化时播放一次）
  useEffect(() => {
    if (!careTrigger || !careAction) return
    playReaction(careAction)
    // 只依赖 nonce：父级每次点击生成新 nonce，careAction 在该帧闭包中为最新
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nonce, playReaction])

  useEffect(() => {
    return () => window.clearTimeout(reactionTimerRef.current)
  }, [])

  // 成年狐狸待机时随机眨眼；互动开心或心情低落时交给对应表情层。
  useEffect(() => {
    if (!cinematic || prefersReducedMotion() || foxMood !== 'idle') {
      setBlinking(false)
      return
    }

    let blinkTimer = 0
    let hideTimer = 0
    const scheduleBlink = () => {
      blinkTimer = window.setTimeout(() => {
        setBlinking(true)
        hideTimer = window.setTimeout(() => {
          setBlinking(false)
          scheduleBlink()
        }, 150)
      }, 2300 + Math.random() * 2900)
    }
    scheduleBlink()

    return () => {
      window.clearTimeout(blinkTimer)
      window.clearTimeout(hideTimer)
    }
  }, [cinematic, foxMood])

  // 轻微指针视差放在独立层，避免和点击跳跃的 WAAPI transform 互相覆盖。
  useEffect(() => {
    if (!cinematic || prefersReducedMotion()) return
    const lookEl = lookRef.current
    const moveTarget = burstRef.current
    if (!lookEl || !moveTarget) return

    let frame = 0
    let targetRX = 0
    let targetRY = 0
    let currentRX = 0
    let currentRY = 0

    const onPointerMove = (event: PointerEvent) => {
      const rect = moveTarget.getBoundingClientRect()
      const nx = (event.clientX - rect.left) / rect.width - 0.5
      const ny = (event.clientY - rect.top) / rect.height - 0.5
      targetRY = nx * 4.2
      targetRX = -ny * 2.6
    }
    const onPointerLeave = () => {
      targetRX = 0
      targetRY = 0
    }
    const tick = () => {
      currentRX += (targetRX - currentRX) * 0.075
      currentRY += (targetRY - currentRY) * 0.075
      lookEl.style.transform =
        `rotateX(${currentRX.toFixed(2)}deg) rotateY(${currentRY.toFixed(2)}deg)`
      frame = requestAnimationFrame(tick)
    }

    moveTarget.addEventListener('pointermove', onPointerMove)
    moveTarget.addEventListener('pointerleave', onPointerLeave)
    frame = requestAnimationFrame(tick)

    return () => {
      cancelAnimationFrame(frame)
      moveTarget.removeEventListener('pointermove', onPointerMove)
      moveTarget.removeEventListener('pointerleave', onPointerLeave)
    }
  }, [cinematic])

  const actor = useMemo(() => {
    if (spriteUrl) {
      return (
        <PetSpriteImg
          stageUrl={spriteUrl}
          fallbackUrl={mainUrl}
          alt={species?.name ?? '养成物'}
          expressionLayers={expressionLayers}
          expressionSet={expressionSet}
          foxMood={foxMood}
          blinking={blinking}
          sleeping={foxMood === 'sleepy'}
        />
      )
    }
    return (
      <span className="pet2d-emoji" data-mood={stageMood} aria-hidden="true">
        {emoji}
      </span>
    )
  }, [
    spriteUrl,
    mainUrl,
    expressionLayers,
    expressionSet,
    foxMood,
    blinking,
    emoji,
    stageMood,
    species?.name
  ])

  const onStageKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault()
      playReaction('pet')
    }
  }

  return (
    <div
      className={`pet2d-stage is-${isPlant ? 'plant' : 'pet'}${spriteUrl ? ' is-bitmap' : ''}${
        cinematic ? ' is-expression-cinematic' : ''
      }`}
      data-mood={stageMood}
    >
      <img className="pet2d-room" src={PET_ROOM_URL} alt="" draggable={false} />

      <div className="pet2d-particles" aria-hidden="true">
        {particles.map((p) => (
          <span
            key={p.id}
            className={`pet2d-particle pet2d-particle--${p.kind}`}
            style={
              {
                '--dx': `${p.dx}px`,
                '--dy': `${p.dy}px`,
                '--size': `${p.size}px`,
                animationDelay: `${p.delay}s`
              } as CSSProperties
            }
          >
            {p.emoji}
          </span>
        ))}
      </div>

      <div className="pet2d-scale" style={{ transform: `scale(${scale})` }}>
        <div className="pet2d-look" ref={lookRef}>
          <div
            className="pet2d-burst"
            ref={burstRef}
            role="button"
            tabIndex={0}
            aria-label={isPlant ? '逗一逗盆栽' : '摸一摸小宠物'}
            title={isPlant ? '点我试试' : '点我摸摸头'}
            onClick={() => playReaction('pet')}
            onKeyDown={onStageKeyDown}
          >
            <div className="pet2d-idle">{actor}</div>
          </div>
        </div>
      </div>
    </div>
  )
}
