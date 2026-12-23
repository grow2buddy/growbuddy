/**
 * 指法手：两只手掌摊开，当前该按的那根手指亮起来。
 *
 * 为什么不用一排小竖条：孩子看竖条根本不知道那是「手」。这里画出掌心、五指、
 * 指肚上的基准键（a s d f / j k l ;），亮起来的那根手指套一圈光、往下沉一下，
 * 右边再写一句「哪只手 · 哪根指头 · 按哪个键」——三处说同一件事才看得明白。
 *
 * 坐标：左手占 8–140，右手是左手关于 x=150 的镜像，画布 300×152。
 */

type Props = {
  /** l4 小指 / l3 无名指 / l2 中指 / l1 食指 / r1–r4 右手，thumb 大拇指 */
  finger: string
  /** 这一下要按的键，显示成键帽 */
  targetChar: string
}

type FingerShape = {
  id: string
  x: number
  y: number
  w: number
  h: number
  /** 指肚上标的基准键 */
  home: string
  /** 指肚文字坐标 */
  tip: [number, number]
}

/** 左手：小指→食指从左往右，拇指斜在右侧（俯视手背，拇指朝内） */
const LEFT_FINGERS: FingerShape[] = [
  { id: 'l4', x: 36, y: 52, w: 13, h: 66, home: 'a', tip: [42.5, 72] },
  { id: 'l3', x: 57, y: 36, w: 13, h: 82, home: 's', tip: [63.5, 56] },
  { id: 'l2', x: 78, y: 28, w: 13, h: 90, home: 'd', tip: [84.5, 48] },
  { id: 'l1', x: 99, y: 40, w: 13, h: 78, home: 'f', tip: [105.5, 60] }
]

/** 右手：把左手坐标关于 x=150 镜像（x' = 300 - x - w） */
const RIGHT_FINGERS: FingerShape[] = [
  { id: 'r4', x: 251, y: 52, w: 13, h: 66, home: ';', tip: [257.5, 72] },
  { id: 'r3', x: 230, y: 36, w: 13, h: 82, home: 'l', tip: [236.5, 56] },
  { id: 'r2', x: 209, y: 28, w: 13, h: 90, home: 'k', tip: [215.5, 48] },
  { id: 'r1', x: 188, y: 40, w: 13, h: 78, home: 'j', tip: [194.5, 60] }
]

const NAME: Record<string, string> = {
  l4: '小指',
  l3: '无名指',
  l2: '中指',
  l1: '食指',
  r1: '食指',
  r2: '中指',
  r3: '无名指',
  r4: '小指',
  thumb: '大拇指'
}

const HOME: Record<string, string> = {
  l4: 'a',
  l3: 's',
  l2: 'd',
  l1: 'f',
  r1: 'j',
  r2: 'k',
  r3: 'l',
  r4: ';'
}

function Finger({ shape, active }: { shape: FingerShape; active: boolean }) {
  const state = active ? ' is-active' : ''
  return (
    <g>
      <rect
        className={`hand-finger${state}`}
        x={shape.x}
        y={shape.y}
        width={shape.w}
        height={shape.h}
        rx={shape.w / 2}
      />
      {/* 指肚上的基准键，顺便当指甲看 */}
      <text className={`hand-key${state}`} x={shape.tip[0]} y={shape.tip[1]} textAnchor="middle">
        {shape.home}
      </text>
    </g>
  )
}

export default function TypingHands({ finger, targetChar }: Props) {
  // 大拇指（空格）两只手一起亮，其余只亮对应的那一根
  const both = finger === 'thumb'
  const isLeft = finger.startsWith('l') || both
  const isRight = finger.startsWith('r') || both
  const sideLabel = both ? '两只手' : isLeft ? '左手' : '右手'

  return (
    <div
      className="typing-hand"
      data-testid="typing-hand"
      data-side={both ? 'both' : isLeft ? 'left' : 'right'}
    >
      <svg
        className="typing-hand-svg"
        viewBox="0 0 300 152"
        role="img"
        aria-label={`${sideLabel}${NAME[finger] ?? ''}按 ${targetChar}`}
      >
        {/* 左手 */}
        <g className={`hand${isLeft ? ' is-live' : ''}`}>
          {/* 手指先画、掌心后画：指根被掌心压住，看上去是长在手上的 */}
          {LEFT_FINGERS.map((shape) => (
            <Finger key={shape.id} shape={shape} active={shape.id === finger} />
          ))}
          <rect className="hand-palm" x={32} y={96} width={76} height={46} rx={18} />
          <rect
            className={`hand-finger hand-thumb${both ? ' is-active' : ''}`}
            x={-8}
            y={-42}
            width={16}
            height={44}
            rx={8}
            transform="translate(104 106) rotate(42)"
          />
        </g>

        {/* 右手：坐标已经是镜像好的，指肚文字不会被翻过来 */}
        <g className={`hand${isRight ? ' is-live' : ''}`}>
          {RIGHT_FINGERS.map((shape) => (
            <Finger key={shape.id} shape={shape} active={shape.id === finger} />
          ))}
          <rect className="hand-palm" x={192} y={96} width={76} height={46} rx={18} />
          <rect
            className={`hand-finger hand-thumb${both ? ' is-active' : ''}`}
            x={-8}
            y={-42}
            width={16}
            height={44}
            rx={8}
            transform="translate(196 106) rotate(-42)"
          />
        </g>
      </svg>

      <div className="typing-hand-say">
        <div className="typing-hand-row">
          <span className="typing-hand-side">{sideLabel}</span>
          <strong className="typing-hand-finger">{NAME[finger] ?? ''}</strong>
          <span className="typing-hand-arrow" aria-hidden="true">
            →
          </span>
          <kbd className="typing-hand-key">{targetChar === ' ' ? '空格' : targetChar}</kbd>
        </div>
        <em className="typing-hand-home">
          {HOME[finger] ? (
            <>
              这根手指平时停在 <b>{HOME[finger]}</b> 上，打完就回来
            </>
          ) : (
            '两根大拇指一起按，轻轻一点就好'
          )}
        </em>
      </div>
    </div>
  )
}
