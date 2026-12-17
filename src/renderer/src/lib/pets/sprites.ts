/**
 * 养成 2D 位图资源映射（治愈绘本 Q 版）。
 *
 * 资源位于 src/renderer/public/pets2d/，运行时按 BASE_URL 拼接，
 * 与渲染端静态资源地址规则一致（桌面打包后由 file:// + BASE_URL 加载）。
 *
 * 命名约定：
 * - 每个物种一张成年/成熟主形态 `{speciesId}.webp`；
 * - 阶段专属图命名 `{speciesId}-{stageIndex}.webp`（如狐狸幼年 fox-0、羁绊 fox-5）；
 * - 宠物 6 阶（0~5）、植物 4 阶（0~3）。相邻数值阶段复用同一关键形态，
 *   复用关系直接写在 STAGE_SPRITES；未登记的阶段回退主形态。
 *
 * 新增某张阶段图后，在 STAGE_SPRITES 对应物种下补一行即可，无需改组件；
 * <PetSpriteImg> 还会在图片加载失败时自动回退到主形态，避免破图。
 */

const base = (import.meta.env.BASE_URL || '/').replace(/\/$/, '')

function asset(file: string): string {
  return `${base}/pets2d/${file}`
}

/** 各物种主形态（透明底立绘，成年/成熟） */
const MAIN_SPRITES: Record<string, string> = {
  fox: 'fox.webp',
  cat: 'cat.webp',
  dog: 'dog.webp',
  bunny: 'bunny.webp',
  cabbage: 'cabbage.webp',
  carrot: 'carrot.webp',
  wheat: 'wheat.webp'
}

/**
 * 关键阶段立绘与数值阶段的映射。
 * 成长曲线拉长后相邻阶段外观差异很小，按 3 档关键形态复用：
 * - 宠物：幼年(0,1) / 成长(2,3) / 成年与羁绊(4,5 用主形态或 fox-5)；
 * - 植物：幼苗(0) / 成长前期(1) / 成长后期(2)，成熟(3) 用主形态。
 */
const STAGE_SPRITES: Record<string, Partial<Record<number, string>>> = {
  fox: {
    0: 'fox-0.webp',
    1: 'fox-0.webp',
    2: 'fox-2.webp',
    3: 'fox-2.webp',
    4: 'fox-5.webp',
    5: 'fox-5.webp'
  },
  cat: {
    0: 'cat-0.webp',
    1: 'cat-0.webp',
    2: 'cat-2.webp',
    3: 'cat-2.webp'
    // 4/5 回退主形态 cat.webp
  },
  dog: {
    0: 'dog-0.webp',
    1: 'dog-0.webp',
    2: 'dog-2.webp',
    3: 'dog-2.webp'
  },
  bunny: {
    0: 'bunny-0.webp',
    1: 'bunny-0.webp',
    2: 'bunny-2.webp',
    3: 'bunny-2.webp'
  },
  cabbage: {
    0: 'cabbage-0.webp',
    1: 'cabbage-1.webp',
    2: 'cabbage-2.webp'
    // 3 回退主形态 cabbage.webp
  },
  carrot: {
    0: 'carrot-0.webp',
    1: 'carrot-1.webp',
    2: 'carrot-2.webp'
  },
  wheat: {
    0: 'wheat-0.webp',
    1: 'wheat-1.webp',
    2: 'wheat-2.webp'
  }
}

/** 宠物可叠加的面部表情层类型；具体哪些形态有资源由 EXPRESSION_SETS 控制。 */
export type PetExpression = 'blink' | 'happy' | 'sleepy'

/** 已制作对齐表情层的立绘资源名（不含扩展名）。 */
const EXPRESSION_SETS = new Set([
  'fox-0',
  'fox-2',
  'fox-5',
  'cat-0',
  'cat-2',
  'cat',
  'dog-0',
  'dog-2',
  'dog',
  'bunny-0',
  'bunny-2',
  'bunny',
  'cabbage-0',
  'cabbage-1',
  'cabbage-2',
  'cabbage',
  'carrot-0',
  'carrot-1',
  'carrot-2',
  'carrot',
  'wheat-0',
  'wheat-1',
  'wheat-2',
  'wheat'
])

/** 指定阶段对应的实际位图文件名；该阶段无专属图时回退主形态。 */
function spriteFileName(speciesId: string, stageIndex?: number): string | null {
  const stageFile =
    typeof stageIndex === 'number' ? STAGE_SPRITES[speciesId]?.[stageIndex] : undefined
  return stageFile ?? MAIN_SPRITES[speciesId] ?? null
}

/** 指定阶段立绘 URL；该阶段无专属图时回退主形态；未知物种返回 null。 */
export function petSpriteFile(speciesId: string, stageIndex?: number): string | null {
  const file = spriteFileName(speciesId, stageIndex)
  return file ? asset(file) : null
}

/** 主形态 URL（用于阶段图加载失败时兜底）。 */
export function petMainSpriteFile(speciesId: string): string | null {
  const file = MAIN_SPRITES[speciesId]
  return file ? asset(file) : null
}

/** 当前阶段可使用的表情集 key；没有对齐表情资源时返回 null。 */
export function petExpressionSetKey(speciesId: string, stageIndex: number): string | null {
  const file = spriteFileName(speciesId, stageIndex)
  if (!file) return null
  const key = file.replace(/\.webp$/, '')
  return EXPRESSION_SETS.has(key) ? key : null
}

/**
 * 与某一阶段立绘对齐的表情覆盖层 URL。
 * 仅返回已制作资源的组合；组件应把表情层叠在基础立绘上方并只露出面部。
 */
export function petExpressionFile(
  speciesId: string,
  stageIndex: number,
  expression: PetExpression
): string | null {
  const key = petExpressionSetKey(speciesId, stageIndex)
  return key ? asset(`${key}-${expression}.webp`) : null
}

/** 养成舞台沉浸式背景：阳光儿童房 */
export const PET_ROOM_URL = asset('room.webp')
