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
import { PET_ROOM_URL, petMainSpriteFile, petSpriteFile } from '../../lib/pets/sprites'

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

function prefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  )
}

/** 按互动类型生成粒子：喂食抛物入口、浇水下落、玩耍向四周爆发、其余上浮 */
function buildParticles(action: Reaction, seq: number, isPlant: boolean): Particle[] {
  const pool = EMOJI_POOL[action] ?? EMOJI_POOL.pet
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
  alt
}: {
  stageUrl: string
  fallbackUrl?: string | null
  alt: string
}) {
  const [src, setSrc] = useState(stageUrl)
  const [fallbackUsed, setFallbackUsed] = useState(false)

  useEffect(() => {
    setSrc(stageUrl)
    setFallbackUsed(false)
  }, [stageUrl])

  return (
    <img
      className="pet2d-sprite"
      src={src}
      alt={alt}
      draggable={false}
      onError={(event) => {
        if (!fallbackUsed && fallbackUrl && fallbackUrl !== src) {
          setFallbackUsed(true)
          setSrc(fallbackUrl)
        } else {
          event.currentTarget.style.visibility = 'hidden'
        }
      }}
    />
  )
}

export default function PetArt2D({ speciesId, exp, careTrigger, mood = 80 }: PetArt2DProps) {
  const burstRef = useRef<HTMLDivElement | null>(null)
  const seqRef = useRef(0)
  const [particles, setParticles] = useState<Particle[]>([])

  const species = getSpecies(speciesId)
  const stageIndex = species ? stageIndexOf(species, exp) : 0
  const isPlant = species?.kind === 'plant'
  // 位图立绘自身已控制构图与阶段比例，外层不再叠加成长缩放。
  const spriteUrl = petSpriteFile(speciesId, stageIndex)
  const mainUrl = petMainSpriteFile(speciesId)
  // 位图自身已通过头身比/构图表现成长，外层不再按阶段缩放。
  const scale = 1
  const emoji = species?.stages[stageIndex]?.emoji ?? '🐾'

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
            { transform: 'translateY(0)' },
            { transform: 'translateY(-7px)' },
            { transform: 'translateY(0)' },
            { transform: 'translateY(-4px)' },
            { transform: 'translateY(0)' }
          ],
          520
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
            { transform: 'translateY(0) rotate(0deg)' },
            { transform: 'translateY(-24px) rotate(-5deg)' },
            { transform: 'translateY(0) rotate(0deg)' },
            { transform: 'translateY(-11px) rotate(4deg)' },
            { transform: 'translateY(0) rotate(0deg)' }
          ],
          760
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
          { transform: 'translateY(0)' },
          { transform: 'translateY(-13px)' },
          { transform: 'translateY(0)' },
          { transform: 'translateY(-6px)' },
          { transform: 'translateY(0)' }
        ],
        560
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
    [isPlant]
  )

  // 照顾按钮触发（nonce 变化时播放一次）
  useEffect(() => {
    if (!careTrigger || !careAction) return
    playReaction(careAction)
    // 只依赖 nonce：父级每次点击生成新 nonce，careAction 在该帧闭包中为最新
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nonce, playReaction])

  const stageMood = mood < 35 ? 'low' : 'normal'

  const actor = useMemo(() => {
    if (spriteUrl) {
      return (
        <PetSpriteImg
          stageUrl={spriteUrl}
          fallbackUrl={mainUrl}
          alt={species?.name ?? '养成物'}
        />
      )
    }
    return (
      <span className="pet2d-emoji" data-mood={stageMood} aria-hidden="true">
        {emoji}
      </span>
    )
  }, [spriteUrl, mainUrl, emoji, stageMood, species?.name])

  const onStageKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault()
      playReaction('pet')
    }
  }

  return (
    <div
      className={`pet2d-stage is-${isPlant ? 'plant' : 'pet'}${spriteUrl ? ' is-bitmap' : ''}`}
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
  )
}
