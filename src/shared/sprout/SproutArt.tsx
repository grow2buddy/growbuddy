import { useEffect, useState, type ReactElement } from 'react'
import type { SproutFace, SproutPose } from './types'
import {
  BODY_PATH,
  CALYX,
  FACE_ANCHOR,
  HEAD_BOX,
  HEAD_PATH,
  LEAF_HAND_LEFT,
  LEAF_HAND_LEFT_VEIN,
  LEAF_TOP_LEFT,
  LEAF_TOP_LEFT_VEINS,
  LEAF_TOP_ROTATE,
  ROOTS,
  SPROUT_COLORS as C,
  SPROUT_VIEWBOX,
  STEM
} from './art'

/**
 * 小芽：一张内联 SVG，分层画。桌面端与手机端共用这一份，造型不会两头走样。
 *
 * 造型按《小芽形象基准》1536×1536 原图逐像素量出来的坐标还原（换算见 art.ts 顶部），
 * 质感照"水彩绘本"做：每块颜色是渐变不是平涂，边缘有 feTurbulence 位移做出来的
 * 毛边，整只芽上再压一层纸纹颗粒（clip 到芽的剪影里，不糊到画布外）。
 * 表情换眼睛和嘴，动作只改外层 g 的 transform，说话时嘴跟着开合。
 *
 * 眨眼放在这里做：空闲表情每几秒眨一下，不用惊动状态机。
 */

export interface SproutArtProps {
  face: SproutFace
  pose: SproutPose
  /** 轻量模式：不呼吸、不眨眼、不出纸纹 */
  reduceMotion?: boolean
  className?: string
  /**
   * 水彩绘本稿地址。给了就用水彩稿当本体、只把五官用矢量重画上去，
   * 观感和设计稿一模一样；不给则走纯矢量（可换色、可透明、能分叶摆动）。
   */
  baseUrl?: string
}

const L = FACE_ANCHOR.eyeLeft
const R = FACE_ANCHOR.eyeRight
const MIRROR = 'translate(200 0) scale(-1 1)'
/** 会眨眼的表情：表情本身没在做别的事时才眨 */
const BLINKY: SproutFace[] = ['idle', 'calm', 'think', 'listen']

/** 短茎：上圆下方的一小截，顶端被两片叶的基部夹住 */
const STEM_PATH = `M${STEM.x - STEM.width / 2} ${STEM.bottom} V ${STEM.top + 4} C ${STEM.x - STEM.width / 2} ${STEM.top} ${STEM.x + STEM.width / 2} ${STEM.top} ${STEM.x + STEM.width / 2} ${STEM.top + 4} V ${STEM.bottom} Z`

function Brows({ face }: { face: SproutFace }): ReactElement | null {
  if (face === 'sleepy' || face === 'blink') return null
  const lift = face === 'surprised' ? -3.2 : face === 'listen' ? -1.2 : 0
  const dim = face === 'calm' ? 0.55 : 1
  return (
    <g stroke={C.brow} strokeWidth={1.9} strokeLinecap="round" fill="none" opacity={dim}>
      {face === 'sad' ? (
        <>
          <path d="M71.8 106.6 Q 75 111.6 80.8 112.4" />
          <path d="M128.2 106.6 Q 125 111.6 119.2 112.4" />
        </>
      ) : (
        <g transform={`translate(0 ${lift})`}>
          <path d={FACE_ANCHOR.browLeft} />
          <path d={FACE_ANCHOR.browRight} />
        </g>
      )}
    </g>
  )
}

function Eyes({ face }: { face: SproutFace }): ReactElement {
  if (face === 'blink' || face === 'sleepy') {
    return (
      <g stroke={C.eye} strokeWidth={3.2} strokeLinecap="round" fill="none">
        <path d={`M${L.cx - 6.2} ${L.cy + 0.8} q 6.2 5.6 12.4 0`} />
        <path d={`M${R.cx - 6.2} ${R.cy + 0.8} q 6.2 5.6 12.4 0`} />
      </g>
    )
  }

  if (face === 'happy') {
    return (
      <g stroke={C.eye} strokeWidth={3.6} strokeLinecap="round" fill="none">
        <path d={`M${L.cx - 6.8} ${L.cy + 3.2} q 6.8 -9.2 13.6 0`} />
        <path d={`M${R.cx - 6.8} ${R.cy + 3.2} q 6.8 -9.2 13.6 0`} />
      </g>
    )
  }

  const dy = face === 'think' ? -2.4 : 0
  const scale = face === 'surprised' ? 1.14 : face === 'listen' ? 1.08 : 1
  const squash = face === 'calm' ? 0.52 : 1
  const rx = L.rx * scale
  const ry = L.ry * scale * squash

  return (
    <g>
      <ellipse cx={L.cx} cy={L.cy + dy} rx={rx} ry={ry} fill={C.eye} />
      <ellipse cx={R.cx} cy={R.cy + dy} rx={rx} ry={ry} fill={C.eye} />
      {/* 基准稿的高光在眼球右上（不是左上），下面再落一小块灰蓝反光，豆眼才透 */}
      <ellipse
        cx={L.cx + 1.6}
        cy={L.cy - 3.4 * squash + dy}
        rx={1.35 * (face === 'calm' ? 0.7 : 1)}
        ry={1.55 * (face === 'calm' ? 0.7 : 1)}
        fill="#fff"
      />
      <ellipse
        cx={R.cx + 1.6}
        cy={R.cy - 3.4 * squash + dy}
        rx={1.35 * (face === 'calm' ? 0.7 : 1)}
        ry={1.55 * (face === 'calm' ? 0.7 : 1)}
        fill="#fff"
      />
      <ellipse cx={L.cx + 2.4} cy={L.cy + 3.5 * squash + dy} rx={1.5} ry={1.1} fill="#93a4c6" opacity={0.45} />
      <ellipse cx={R.cx + 2.4} cy={R.cy + 3.5 * squash + dy} rx={1.5} ry={1.1} fill="#93a4c6" opacity={0.45} />
      {/* 上眼睑的一点压边，眼睛才像长在脸上而不是贴上去 */}
      <g stroke={C.headLow} strokeWidth={2.2} fill="none" opacity={0.18} strokeLinecap="round">
        <path d={`M${L.cx - 6.6} ${L.cy - 2.8 + dy} Q ${L.cx} ${L.cy - 10.4 + dy} ${L.cx + 6.6} ${L.cy - 2.8 + dy}`} />
        <path d={`M${R.cx - 6.6} ${R.cy - 2.8 + dy} Q ${R.cx} ${R.cy - 10.4 + dy} ${R.cx + 6.6} ${R.cy - 2.8 + dy}`} />
      </g>
      {face === 'sad' && (
        <path
          d={`M${R.cx + 5} ${R.cy + 7} q 3 4.6 0.6 6.2 q -2.8 -1.6 -0.6 -6.2`}
          fill="#9fd4f5"
          opacity={0.85}
        />
      )}
    </g>
  )
}

function Mouth({ face, talking }: { face: SproutFace; talking: boolean }): ReactElement {
  const { x, y, width } = FACE_ANCHOR.mouth
  const mid = x + width / 2

  const inner = (() => {
    if (face === 'happy') {
      // 笑得张开：上唇平、下唇圆，露出一点口腔色
      return (
        <path
          d={`M${x - 2.4} ${y - 1.4} h ${width + 4.8} q -2.2 9 -${width / 2 + 2.4} 9.6 q -${width / 2 + 2.4} -0.6 -${width / 2 + 2.4} -9.6 Z`}
          fill={C.mouthFill}
          stroke={C.mouth}
          strokeWidth={1.7}
          strokeLinejoin="round"
        />
      )
    }
    if (face === 'sad') {
      return (
        <path
          d={`M${x} ${y + 4} q ${width / 2} -4.6 ${width} 0`}
          stroke={C.mouth}
          strokeWidth={2.9}
          strokeLinecap="round"
          fill="none"
        />
      )
    }
    if (face === 'surprised') {
      return <ellipse cx={mid} cy={y + 1.6} rx={3.6} ry={4.6} fill={C.mouthFill} stroke={C.mouth} strokeWidth={1.5} />
    }
    if (face === 'sleepy') {
      return <ellipse cx={mid} cy={y + 1} rx={2.3} ry={2.7} fill={C.mouthFill} opacity={0.85} />
    }
    if (face === 'listen') {
      return <ellipse cx={mid} cy={y + 1} rx={2.9} ry={3.6} fill={C.mouthFill} opacity={0.9} />
    }
    if (face === 'think') {
      return <path d={`M${x + 2} ${y + 1.4} h ${width - 4}`} stroke={C.mouth} strokeWidth={2.6} strokeLinecap="round" />
    }
    // 默认：小 U 形微笑；calm 收成更浅的一弯
    const inset = face === 'calm' ? 2.2 : 0
    const deep = face === 'calm' ? 1.9 : 3.2
    return (
      <path
        d={`M${x + inset} ${y - 0.2} C ${x + inset + 2.4} ${y + deep} ${x + width - inset - 2.4} ${y + deep} ${x + width - inset} ${y - 0.2}`}
        stroke={C.mouth}
        strokeWidth={2.9}
        strokeLinecap="round"
        fill="none"
      />
    )
  })()

  // 说话时嘴开合：单独一层 g，靠 CSS 做 scaleY
  return <g className={talking ? 'sprout-mouth sprout-mouth--talk' : 'sprout-mouth'}>{inner}</g>
}

function TopLeaf({ className }: { className: string }): ReactElement {
  // 叶形画在局部坐标（叶柄在原点、叶尖在 +x），外层 g 负责转到左上；
  // 摆动动画落在内层，支点就是叶柄，不依赖任何 rotate 属性
  return (
    <g transform={LEAF_TOP_ROTATE}>
      <g className={className} style={{ transformBox: 'view-box', transformOrigin: '100px 63px' }}>
        <path
          d={LEAF_TOP_LEFT}
          fill="url(#sproutLeaf)"
          stroke={C.line}
          strokeWidth={2.8}
          strokeLinejoin="round"
        />
        {/* 叶面明暗：上缘一条窄高光、叶尖更黄、叶基压深 */}


        <ellipse cx="10" cy="-1" rx="12" ry="7" fill={C.leafDeep} opacity={0.13} />
        <g className="sprout-veins">
          {LEAF_TOP_LEFT_VEINS.map((vein) => (
            <path
              key={vein.d}
              d={vein.d}
              stroke={C.vein}
              strokeWidth={vein.width}
              fill="none"
              opacity={0.62}
              strokeLinecap="round"
            />
          ))}
        </g>
      </g>
    </g>
  )
}

export function SproutArt({ face, pose, reduceMotion, className, baseUrl }: SproutArtProps): ReactElement {
  const [blinking, setBlinking] = useState(false)

  useEffect(() => {
    if (reduceMotion || !BLINKY.includes(face)) {
      setBlinking(false)
      return
    }
    let timer = 0
    const schedule = () => {
      timer = window.setTimeout(() => {
        setBlinking(true)
        timer = window.setTimeout(() => {
          setBlinking(false)
          schedule()
        }, 130)
      }, 2800 + Math.random() * 3200)
    }
    schedule()
    return () => window.clearTimeout(timer)
  }, [face, reduceMotion])

  const shown: SproutFace = blinking ? 'blink' : face
  const blushStrong = shown === 'happy' || shown === 'surprised'
  const talking = pose === 'speak'

  const rootClass = [
    'sprout-art',
    `sprout-art--${pose}`,
    `sprout-art--face-${shown}`,
    reduceMotion ? 'sprout-art--still' : '',
    baseUrl ? 'sprout-art--watercolor' : '',
    className ?? ''
  ]
    .filter(Boolean)
    .join(' ')

  // 水彩稿模式：本体直接用绘本原稿，五官另画，所以皮肤、笔触、纸纹全和设计稿一致
  if (baseUrl) {
    return (
      <svg viewBox={SPROUT_VIEWBOX} className={rootClass} role="img" aria-label="小芽">
        <defs>
          <clipPath id="sproutWcClip">
            <rect x="-10" y="-10" width="220" height="262" />
          </clipPath>
          <radialGradient id="sproutCheekW" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor={C.blush} stopOpacity="0.55" />
            <stop offset="100%" stopColor={C.blush} stopOpacity="0" />
          </radialGradient>
        </defs>
        <g clipPath="url(#sproutWcClip)">
          <g className="sprout-body-group">
            {/*
              原稿是 1536 见方、5px 折 1 单位，左上角落在 (-53.2, -30)。
              用 foreignObject 而不是 <image>：file:// 下 <image> 走 CORS 会被挡成空白，
              foreignObject 里的 <img> 走普通图片加载，桌面打包和手机离线都稳。
            */}
            <foreignObject x={-53.2} y={-30} width={307.2} height={307.2}>
              <img
                src={baseUrl}
                alt=""
                draggable={false}
                style={{ width: '100%', height: '100%', display: 'block', pointerEvents: 'none' }}
              />
            </foreignObject>
            {blushStrong && (
              <g>
                <ellipse
                  cx={FACE_ANCHOR.blushLeft.cx}
                  cy={FACE_ANCHOR.blushLeft.cy}
                  rx={FACE_ANCHOR.blushLeft.rx * 1.35}
                  ry={FACE_ANCHOR.blushLeft.ry * 1.3}
                  fill="url(#sproutCheekW)"
                />
                <ellipse
                  cx={FACE_ANCHOR.blushRight.cx}
                  cy={FACE_ANCHOR.blushRight.cy}
                  rx={FACE_ANCHOR.blushRight.rx * 1.35}
                  ry={FACE_ANCHOR.blushRight.ry * 1.3}
                  fill="url(#sproutCheekW)"
                />
              </g>
            )}
            <Brows face={shown} />
            <Eyes face={shown} />
            <Mouth face={shown} talking={talking} />
          </g>
        </g>
      </svg>
    )
  }

  return (
    <svg
      viewBox={SPROUT_VIEWBOX}
      className={rootClass}
      role="img"
      aria-label="小芽"
    >
      <defs>
        {/* 头：高光偏左上，中间黄绿，底部压深 */}
        <radialGradient id="sproutHead" cx="42%" cy="24%" r="80%">
          <stop offset="0%" stopColor={C.headHigh} />
          <stop offset="38%" stopColor={C.headMid} />
          <stop offset="84%" stopColor={C.headLow} />
          <stop offset="100%" stopColor={C.leafDeep} />
        </radialGradient>
        {/* 身体：上亮下暗 */}
        <radialGradient id="sproutBody" cx="40%" cy="26%" r="82%">
          <stop offset="0%" stopColor={C.bodyHigh} />
          <stop offset="36%" stopColor={C.bodyMid} />
          <stop offset="86%" stopColor={C.bodyLow} />
          <stop offset="100%" stopColor={C.leafDeep} />
        </radialGradient>
        {/* 叶：叶尖浅黄绿、叶基中绿 */}
        <linearGradient id="sproutLeaf" x1="104" y1="0" x2="2" y2="0" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor={C.leafLight} />
          <stop offset="44%" stopColor={C.leafMid} />
          <stop offset="100%" stopColor={C.leafDeep} />
        </linearGradient>
        <linearGradient id="sproutHand" x1="80" y1="182" x2="46" y2="199" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor={C.handHigh} />
          <stop offset="100%" stopColor={C.handLow} />
        </linearGradient>
        <linearGradient id="sproutCalyx" x1="100" y1="200" x2="100" y2="224" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor={C.leafMid} />
          <stop offset="100%" stopColor={C.leafDeep} />
        </linearGradient>
        {/* 头的描边：上沿正常、到底部淡出去，头和身子才浑然一体 */}
        <linearGradient id="sproutHeadLine" x1="0" y1="79" x2="0" y2="163" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor={C.line} stopOpacity="1" />
          <stop offset="100%" stopColor={C.line} stopOpacity="0.5" />
        </linearGradient>
        <linearGradient id="sproutStem" x1="93" y1="0" x2="107" y2="0" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor={C.stem} />
          <stop offset="62%" stopColor="#c3dc63" />
          <stop offset="100%" stopColor={C.stemDark} />
        </linearGradient>
        <radialGradient id="sproutShine" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#ffffff" stopOpacity="0.78" />
          <stop offset="100%" stopColor="#ffffff" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="sproutCheek" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor={C.blush} stopOpacity="0.92" />
          <stop offset="56%" stopColor={C.blush} stopOpacity="0.5" />
          <stop offset="100%" stopColor={C.blush} stopOpacity="0" />
        </radialGradient>
        <radialGradient id="sproutUnderShade" cx="54%" cy="10%" r="84%">
          <stop offset="0%" stopColor={C.headLow} stopOpacity="0" />
          <stop offset="100%" stopColor={C.headLow} stopOpacity="0.52" />
        </radialGradient>

        {/* 水彩毛边：轻微位移，边缘不再像刀切的 */}
        <filter id="sproutEdge" x="-14%" y="-14%" width="128%" height="128%">
          <feTurbulence type="fractalNoise" baseFrequency="0.042" numOctaves="3" seed="5" result="warp" />
          <feDisplacementMap in="SourceGraphic" in2="warp" scale="2.2" xChannelSelector="R" yChannelSelector="G" />
        </filter>
        {/* 纸纹颗粒：盖在芽身上 */}
        <filter id="sproutGrain" x="0" y="0" width="200" height="250" filterUnits="userSpaceOnUse">
          <feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="4" seed="11" />
          <feColorMatrix type="saturate" values="0" />
          <feComponentTransfer>
            <feFuncA type="linear" slope="0.52" intercept="0" />
          </feComponentTransfer>
        </filter>
        {/* 颗料只落在芽身上：用剪影裁一下，画布别的地方保持透明 */}
        <clipPath id="sproutSilhouette" clipPathUnits="userSpaceOnUse">
          <path d={HEAD_PATH} />
          <path d={BODY_PATH} />
          <path d={LEAF_TOP_LEFT} transform={LEAF_TOP_ROTATE} />
          <path d={LEAF_TOP_LEFT} transform={`${MIRROR} ${LEAF_TOP_ROTATE}`} />
          <path d={LEAF_HAND_LEFT} />
          <path d={LEAF_HAND_LEFT} transform={MIRROR} />
          {CALYX.map((leaf) => (
            <path key={`sil-${leaf.cx}`} d={leaf.d} />
          ))}
          <path d={STEM_PATH} />
        </clipPath>
        <clipPath id="sproutLeafClip">
          <path d={LEAF_TOP_LEFT} />
        </clipPath>
        <clipPath id="sproutHeadClip">
          <path d={HEAD_PATH} />
        </clipPath>
        <clipPath id="sproutBodyClip">
          <path d={BODY_PATH} />
        </clipPath>
      </defs>

      {/* 影子：不跟着跳，落地感靠它 */}
      <ellipse cx="100" cy="247" rx="31" ry="5" fill="#4a5a3a" opacity="0.13" />

      <g className="sprout-body-group">
        {/* 根须 */}
        <g stroke={C.root} strokeWidth="2.1" strokeLinecap="round" fill="none" opacity="0.95">
          {ROOTS.map((d) => (
            <path key={d} d={d} />
          ))}
        </g>

        {/* 身体 */}
        <g>
          <path
            d={BODY_PATH}
            fill="url(#sproutBody)"
            stroke={C.line}
            strokeWidth={2.5}
            strokeLinejoin="round"
            filter="url(#sproutEdge)"
          />
          <g clipPath="url(#sproutBodyClip)">
            {/* 左侧高光竖条 + 右侧暗部：基准图右边明显更深 */}
            <ellipse cx="82" cy="196" rx="12" ry="24" transform="rotate(-5 82 196)" fill="url(#sproutShine)" />
            <ellipse cx="131" cy="205" rx="19" ry="28" fill={C.bodyLow} opacity="0.42" />
            {/* 头压在身上投下的暗弧 */}
            <ellipse cx="100" cy="162" rx="31" ry="7" fill={C.bodyLow} opacity="0.22" />
          </g>
        </g>

        {/* 两侧手叶：右叶镜像 */}
        <g>
          <path d={LEAF_HAND_LEFT} fill="url(#sproutHand)" stroke={C.line} strokeWidth={2.1} strokeLinejoin="round" />
          <path d={LEAF_HAND_LEFT_VEIN} stroke={C.leafDeep} strokeWidth={1.1} fill="none" opacity={0.42} />
        </g>
        <g transform={MIRROR}>
          <path d={LEAF_HAND_LEFT} fill="url(#sproutHand)" stroke={C.line} strokeWidth={2.1} strokeLinejoin="round" />
          <path d={LEAF_HAND_LEFT_VEIN} stroke={C.leafDeep} strokeWidth={1.1} fill="none" opacity={0.42} />
        </g>

        {/* 底部叶垫：三片尖叶 */}
        <g>
          {CALYX.map((leaf) => (
            <path
              key={`calyx-${leaf.cx}`}
              d={leaf.d}
              fill="url(#sproutCalyx)"
              stroke={C.line}
              strokeWidth={1.9}
              strokeLinejoin="round"
            />
          ))}
        </g>

        {/* 头顶两片大叶：右叶整体镜像 */}
        <TopLeaf className="sprout-leaf sprout-leaf--left" />
        <g transform={MIRROR}>
          <TopLeaf className="sprout-leaf sprout-leaf--right" />
        </g>

        {/* 短茎：压在叶基之上，两片叶把它夹在中间 */}
        <g>
          <path d={STEM_PATH} fill="url(#sproutStem)" stroke={C.stemDark} strokeWidth={1.2} strokeLinejoin="round" />
          <g stroke={C.stemDark} strokeWidth="0.8" opacity="0.5" strokeLinecap="round">
            <path d={`M${STEM.x - 4} ${STEM.top + 7} h 8`} />
            <path d={`M${STEM.x - 4} ${STEM.top + 10.5} h 8`} />
            <path d={`M${STEM.x - 4} ${STEM.top + 14} h 8`} />
          </g>
        </g>

        {/* 头 */}
        <g>
          <path
            d={HEAD_PATH}
            fill="url(#sproutHead)"
            stroke="url(#sproutHeadLine)"
            strokeWidth={2.5}
            strokeLinejoin="round"
            filter="url(#sproutEdge)"
          />
          <g clipPath="url(#sproutHeadClip)">
            {/* 右下暗部 */}
            <ellipse cx="122" cy="142" rx="46" ry="33" fill="url(#sproutUnderShade)" />
            {/* 左上大高光：基准图那一大块月牙 */}
            <ellipse cx="70" cy="108" rx="27" ry="15" transform="rotate(-20 70 108)" fill="url(#sproutShine)" />
            {/* 顶部顶光 */}
            <ellipse cx="99" cy="92" rx="25" ry="7" fill="#ffffff" opacity={0.2} />
            {/* 左侧轮廓亮边：顺着头的实际轮廓走一圈 */}
            <path
              d={HEAD_PATH}
              fill="none"
              stroke="#ffffff"
              strokeWidth="5"
              opacity={0.09}
              transform="translate(-1 -1)"
            />
            {/* 下巴下的暗弧，让头"坐"在身上 */}
            <ellipse cx="100" cy="153" rx="33" ry="8" fill={C.headLow} opacity={0.22} />
          </g>
        </g>

        {/* 腮红 */}
        <ellipse
          cx={FACE_ANCHOR.blushLeft.cx}
          cy={FACE_ANCHOR.blushLeft.cy}
          rx={FACE_ANCHOR.blushLeft.rx}
          ry={FACE_ANCHOR.blushLeft.ry}
          fill="url(#sproutCheek)"
          opacity={blushStrong ? 1 : 0.92}
        />
        <ellipse
          cx={FACE_ANCHOR.blushRight.cx}
          cy={FACE_ANCHOR.blushRight.cy}
          rx={FACE_ANCHOR.blushRight.rx}
          ry={FACE_ANCHOR.blushRight.ry}
          fill="url(#sproutCheek)"
          opacity={blushStrong ? 1 : 0.92}
        />

        <Brows face={shown} />
        <Eyes face={shown} />
        <Mouth face={shown} talking={talking} />
      </g>

      {/* 纸纹：只在芽的剪影里，轻轻打一层，水彩纸的颗粒感 */}
      {!reduceMotion && (
        <rect
          x="0"
          y="0"
          width="200"
          height="250"
          filter="url(#sproutGrain)"
          clipPath="url(#sproutSilhouette)"
          opacity="0.24"
          style={{ mixBlendMode: 'multiply' }}
          pointerEvents="none"
        />
      )}
    </svg>
  )
}















