import { idiomFullPinyin, idiomInitials } from '../pinyin'
import type {
  ChildStage,
  EpicGameData,
  EpicPack,
  EpicStage,
  EpicTypingItem,
  EpicTypingMode,
  EpicTypingPresenter,
  EpicDuetData,
  EpicLetterData,
  EpicStageWork,
  EpicWorkshopData,
  Subject
} from '@shared/epic'

const ALL: ChildStage[] = ['lower', 'middle', 'upper', 'junior']

/** 第一章已教的键：每一关只在前一关的键表上做加法，测试会盯着这条 */
const KEYS_HOME = 'fj'
const KEYS_EIGHT = 'asdfjkl;'
const KEYS_TOP = 'asdfjkl;qwertyuiop'
const KEYS_BOTTOM = 'asdfjkl;qwertyuiopzxcvbnm'
const KEYS_DIGITS = `${KEYS_BOTTOM}0123456789.`

interface StageSeed {
  id: string
  chapterId: string
  title: string
  emoji: string
  summary: string
  taskCard: string
  hints: string[]
  subject: Subject
  mode?: EpicTypingMode
  presenter?: EpicTypingPresenter
  items?: EpicTypingItem[]
  /** 疑难字工坊：给了它就不走打字 */
  workshop?: EpicWorkshopData
  keys?: string
  fingering?: 'always' | 'lag' | 'off'
  /** 开打前的听口令找手指（第一章 1-2） */
  warmup?: string[]
  /** 键位图随进度淡出（第一章） */
  fadeKeys?: boolean
  stream?: { cap: number; fallMs: number }
  ladder?: { first: number; length: number; meaning: number }
  /** 速度环（第 7 章）：给了它就走 duet 计时玩法 */
  duet?: EpicDuetData
  /** 一封信（第 8 章）：给了它就走 letterWrite 写作玩法 */
  letter?: EpicLetterData
  /** 关掉键位图（支线「闭眼挑战」） */
  keyboard?: boolean
  /** 零错模式（支线「慢就是快」）：打错一个键整关退回开头 */
  strict?: boolean
  /** 出题交给家人打（支线「给爸妈出题」） */
  pass?: { pick: number }
  /** 隐藏关：必做关完成到 unlockAfter 才出现（支线都挂在后面） */
  hidden?: boolean
  unlockAfter?: number
  /** 选做关：不计入「整部史诗完成」，也不挡后面的关 */
  optional?: boolean
  /** 覆盖通过判定：第 8 章最后一关要交作品 */
  verify?: 'game' | 'gameWork'
  work?: EpicStageWork
  verb?: '刻' | '打'
  tip: string
  coPlay?: string
  collectibleId?: string
}

function toStage(seed: StageSeed): EpicStage {
  const data: EpicGameData = seed.workshop
    ? { workshop: seed.workshop }
    : seed.letter
      ? { letter: seed.letter }
      : {
        typing: {
          mode: seed.mode ?? 'letters',
          presenter: seed.presenter ?? 'stack',
          items: seed.items ?? [],
          keyboard: seed.keyboard ?? true,
          fingering: seed.fingering ?? (seed.mode === 'letters' ? 'lag' : 'off'),
          keys: seed.keys,
          warmup: seed.warmup,
          fadeKeys: seed.fadeKeys,
          // 第 1 章是刻碑，用「已刻」；后面几章统一「已打」
          verb: seed.verb ?? (seed.chapterId === 'keys' ? '刻' : '打'),
          tip: seed.tip,
          stream: seed.stream,
          ladder: seed.ladder,
          duet: seed.duet,
          strict: seed.strict,
          pass: seed.pass
        }
      }
  return {
    id: seed.id,
    chapterId: seed.chapterId,
    title: seed.title,
    emoji: seed.emoji,
    ageBands: [...ALL],
    kind: 'game',
    verify: seed.verify ?? 'game',
    hidden: seed.hidden,
    unlockAfter: seed.unlockAfter,
    optional: seed.optional,
    primarySubject: seed.subject,
    summary: seed.summary,
    coPlay: seed.coPlay,
    collectibleId: seed.collectibleId,
    work: seed.work,
    game: {
      template: seed.workshop
        ? 'charWorkshop'
        : seed.letter
          ? 'letterWrite'
          : 'typeText',
      skin: 'keys',
      taskCard: seed.taskCard,
      hints: seed.hints,
      data,
      win: { type: seed.workshop ? 'allPlaced' : 'allTyped' }
    }
  }
}

/** 词流关统一参数：同时最多 5 个在飞，落到底就停在岸边排队 */
const STREAM = { cap: 5, fallMs: 5200 }
/** 应答关的提示阶梯：8 秒浮首字母，再 10 秒浮长度，再 10 秒浮中文 */
const LADDER = { first: 8000, length: 18000, meaning: 28000 }

/**
 * 成语关的题面：键序一律由答案算出来，不手写。
 * 手写过一次 'xycz' 就把「成」的首字母 ch 写丢了，孩子照着打反而是错的。
 */
function idiom(
  solution: string,
  extra: { label?: string; note?: string; rivals?: string[]; full?: boolean } = {}
): EpicTypingItem {
  return {
    solution,
    text: extra.full ? idiomFullPinyin(solution) : idiomInitials(solution),
    label: extra.label ?? solution,
    note: extra.note,
    rivals: extra.rivals
  }
}

/**
 * 史诗 06：指尖星球（打字练习 + 疑难字工坊）
 *
 * 已落八章（40 关）+ 支线 5 关（45 关）：
 * - 第 1 章 十指初醒：刻碑（stack），把键位练成肌肉记忆
 * - 第 2 章 字母飞行：词流（stream），练 Shift、标点与连续输入
 * - 第 3 章 拼音之门：堆叠 + 声韵双栏，把音节拆成两步动作
 * - 第 4 章 单词星球：应答（call），只给图/音/中文，三层提示阶梯兜底
 * - 第 5 章 成语方舟：四格点亮（puzzle），打首字母，字随键亮
 * - 第 6 章 疑难字工坊：拼部件（charWorkshop）+ 多音字/易错读音（typeText.pinyin）
 * - 第 7 章 速度环：环形跑道（duet），限时 / 连击 / 零错 / 双人接力
 * - 第 8 章 一封信：抄短笺 / 写心里话 / 装信封（letterWrite），全稿唯一接输入法的一章
 * - 支线 星球漫游（5 关，hidden + unlockAfter 39）：主线打满才浮现的五块浮岛
 *   · 键盘考古（读一段小史，打里面的词）
 *   · 闭眼挑战（关掉键位图与指法手）
 *   · 给爸妈出题（pass：孩子勾题，家人打）
 *   · 慢就是快（strict：错一个键整关退回开头）
 *   · 一封长信（letterWrite 抄写，约 100 字）
 *
 * 拼音与成语关都不接输入法：组件用 tabIndex 的 div 自维护 buffer，只认 event.key。
 */
export const typingPack: EpicPack = {
  id: 'typing',
  formatVersion: 2,
  version: '0.6.0',
  title: '指尖星球',
  subtitle: '让十根手指在键盘上种出一颗星球',
  emoji: '⌨️',
  skin: 'keys',
  license: '本内容包文字与关卡为本项目原创；仅借鉴开源打字软件的教学规则与统计口径，未复制其代码与题库',
  sources: [
    {
      name: 'Monkeytype（统计口径：准确率=正确字符/总击键，速度=正确字符/5/分钟）',
      license: 'GPL-3.0',
      url: 'https://github.com/monkeytypegame/monkeytype'
    },
    {
      name: 'GNU Typist（逐级解锁键位：未学过的键不出现在题面里）',
      license: 'GPL-3.0',
      url: 'https://www.gnu.org/software/gtypist/'
    },
    {
      name: 'Tux Typing（只有「图 + 音 + 字」同屏出现的教学组合方式）',
      license: 'GPL-2.0',
      url: 'https://github.com/tux4kids/tuxtype'
    }
  ],
  badge: { id: 'epic_typing', name: '指尖星人', emoji: '⌨️' },
  chapters: [
    {
      id: 'keys',
      title: '十指初醒',
      emoji: '🖐',
      summary: '先让手指记住家，再让它们去找别的键。',
      stageIds: ['type_keys_1', 'type_keys_2', 'type_keys_3', 'type_keys_4', 'type_keys_5']
    },
    {
      id: 'letters',
      title: '字母飞行',
      emoji: '🔤',
      summary: '字母像萤火虫从上面飘下来，打一个就落一颗。',
      stageIds: [
        'type_letters_1',
        'type_letters_2',
        'type_letters_3',
        'type_letters_4',
        'type_letters_5'
      ]
    },
    {
      id: 'pinyin',
      title: '拼音之门',
      emoji: '🈺',
      summary: '一个音节就是一扇门：左边声母，右边韵母，拼上才开。',
      stageIds: [
        'type_pinyin_1',
        'type_pinyin_2',
        'type_pinyin_3',
        'type_pinyin_4',
        'type_pinyin_5',
        'type_pinyin_6'
      ]
    },
    {
      id: 'words',
      title: '单词星球',
      emoji: '📖',
      summary: '看图、听音、读中文，把英文单词一个一个种进星球。',
      stageIds: [
        'type_words_1',
        'type_words_2',
        'type_words_3',
        'type_words_4',
        'type_words_5',
        'type_words_6'
      ]
    },
    {
      id: 'idiom',
      title: '成语方舟',
      emoji: '🀄',
      summary: '四个字四个首字母，打完四块砖就飞进船舱。',
      stageIds: [
        'type_idiom_1',
        'type_idiom_2',
        'type_idiom_3',
        'type_idiom_4',
        'type_idiom_5',
        'type_idiom_6'
      ]
    },
    {
      id: 'chars',
      title: '疑难字工坊',
      emoji: '🔍',
      summary: '字坏了缺个偏旁，把它找回来装上，再念一遍。',
      stageIds: [
        'type_chars_1',
        'type_chars_2',
        'type_chars_3',
        'type_chars_4',
        'type_chars_5'
      ]
    },
    {
      id: 'speed',
      title: '速度环',
      emoji: '⚡',
      summary: '节拍器像心跳：把准确度跑成流畅度，计时只管这一轮什么时候结束。',
      stageIds: ['type_speed_1', 'type_speed_2', 'type_speed_3', 'type_speed_4']
    },
    {
      id: 'letter',
      title: '一封信',
      emoji: '💌',
      summary: '打字最后是为了说一句话：抄一封短笺，写一句心里话，装进信封。',
      stageIds: ['type_letter_1', 'type_letter_2', 'type_letter_3']
    },
    {
      id: 'side',
      title: '星球漫游',
      emoji: '🧭',
      summary: '主线打满之后才出现的五块浮岛：盲打、出题、零错、读史、写长信。',
      stageIds: [
        'type_side_1',
        'type_side_2',
        'type_side_3',
        'type_side_4',
        'type_side_5',
        'type_side_6'
      ]
    }
  ],
  stages: [
    /* ---------- 第一章 十指初醒 ---------- */
    toStage({
      id: 'type_keys_1',
      chapterId: 'keys',
      title: '找到家',
      emoji: '🏠',
      summary: '左手食指按 f，右手食指按 j，两个小凸点就是家的门牌。',
      taskCard: '只打 f 和 j，来回交替，把这两个键变成手指的家。',
      hints: ['摸一下键上的小凸点。', '左手食指在 f，右手食指在 j，其余手指挨着放。'],
      subject: 'cs',
      mode: 'letters',
      keys: KEYS_HOME,
      fingering: 'always',
      fadeKeys: true,
      tip: 'f 和 j 上各有一个小凸点，闭着眼也能摸到。',
      coPlay: '让孩子闭眼摸出 f 和 j，摸对了再开始。',
      items: [{ text: 'fj' }, { text: 'jf' }, { text: 'fj' }, { text: 'jf' }, { text: 'fj' }, { text: 'jf' }]
    }),
    toStage({
      id: 'type_keys_2',
      chapterId: 'keys',
      title: '八键归位',
      emoji: '🖐',
      summary: '把八个基准键走一遍：a s d f 和 j k l ;。',
      taskCard: '从左走到右，再从右走回左，手指别离开基准排。',
      hints: ['打完 f 就停在 f，不要抬手。', '; 是右手小指下面那个键。'],
      subject: 'cs',
      mode: 'letters',
      keys: KEYS_EIGHT,
      fingering: 'always',
      fadeKeys: true,
      // 开打前先听口令找手指：八个基准键各来一次，顺序打乱，孩子得自己想「这根手指管哪个键」
      warmup: ['j', 's', 'k', 'a', 'l', 'd', ';', 'f'],
      tip: '八根手指各管一个键，这叫「基准排」。',
      items: [
        { text: 'asdf' },
        { text: 'jkl;' },
        { text: 'fdsa' },
        { text: ';lkj' },
        { text: 'asdf' },
        { text: 'jkl;' }
      ]
    }),
    toStage({
      id: 'type_keys_3',
      chapterId: 'keys',
      title: '上排起飞',
      emoji: '🚀',
      summary: '手指往上够一排，用已经学过的键拼出真正的英文词。',
      taskCard: '打出来的每一个词都是真词，打完一个手指回一次基准排。',
      hints: ['打完就回家：手指回到 asdf / jkl;。', '先从 as、add 这种短词开始。'],
      subject: 'cs',
      mode: 'letters',
      keys: KEYS_TOP,
      fingering: 'always',
      fadeKeys: true,
      tip: '上排键打完要回基准排，手指跑不远才打得快。',
      items: [
        { text: 'as', label: 'as' },
        { text: 'add', label: 'add' },
        { text: 'fall', label: 'fall' },
        { text: 'ask', label: 'ask' },
        { text: 'lad', label: 'lad' },
        { text: 'led', label: 'led' }
      ]
    }),
    toStage({
      id: 'type_keys_4',
      chapterId: 'keys',
      title: '下排落地',
      emoji: '🌱',
      summary: '手指往下走一排，依然只拼已经学过的键能拼出的词。',
      taskCard: '下排的键更靠里，用小指和无名指轻轻往下探。',
      hints: ['先打 van 这种三个字母的词。', 'x 和 c 是左手下的邻居，别用错手指。'],
      subject: 'cs',
      mode: 'letters',
      keys: KEYS_BOTTOM,
      fingering: 'always',
      fadeKeys: true,
      tip: '下排键最容易按错手指，慢一点没关系。',
      items: [
        { text: 'van', label: 'van' },
        { text: 'can', label: 'can' },
        { text: 'man', label: 'man' },
        { text: 'cab', label: 'cab' },
        { text: 'box', label: 'box' },
        { text: 'vex', label: 'vex' }
      ]
    }),
    toStage({
      id: 'type_keys_5',
      chapterId: 'keys',
      title: '数字行',
      emoji: '🔢',
      summary: '数字和句点也在键盘上：日期、价格、圆周率都是它们的家。',
      taskCard: '把数字当成词来打，小数点用右手无名指。',
      hints: ['2026 是今年。', '小数点就在右边，别按成逗号。'],
      subject: 'math',
      mode: 'letters',
      keys: KEYS_DIGITS,
      fingering: 'always',
      fadeKeys: true,
      tip: '数字键也要回到基准排再出发。',
      collectibleId: 'typing_frag_keys',
      items: [
        { text: '3.14', label: '圆周率', note: '3.14' },
        { text: '2026', label: '今年', note: '2026 年' },
        { text: '18', label: '十八', note: '18' },
        { text: '100', label: '一百', note: '100' },
        { text: '7.5', label: '七点五', note: '7.5' }
      ]
    }),

    /* ---------- 第二章 字母飞行 ---------- */
    toStage({
      id: 'type_letters_1',
      chapterId: 'letters',
      title: '一大一小',
      emoji: '🔠',
      summary: '大写字母不是另一个键：按住 Shift，再按同一个字母。',
      taskCard: 'Shift 用离字母远的那只手的小指按，别两只手一起够。',
      hints: ['打 A 时右手小指按 Shift，左手小指按 a。', '松开 Shift 再打小写，就不会一直是大写。'],
      subject: 'cs',
      mode: 'letters',
      presenter: 'stream',
      stream: STREAM,
      fingering: 'lag',
      tip: 'Shift 是「临时换声音」的键，按住才算数。',
      coPlay: '家长说「大写 B」，孩子打出来，再说「小写 b」。',
      items: [
        { text: 'Aa', label: '大写 A' },
        { text: 'Bb', label: '大写 B' },
        { text: 'Cc', label: '大写 C' },
        { text: 'Dd', label: '大写 D' },
        { text: 'Ee', label: '大写 E' },
        { text: 'Ff', label: '大写 F' },
        { text: 'Gg', label: '大写 G' },
        { text: 'Hh', label: '大写 H' },
        { text: 'Ii', label: '大写 I' },
        { text: 'Jj', label: '大写 J' }
      ]
    }),
    toStage({
      id: 'type_letters_2',
      chapterId: 'letters',
      title: '十个字母',
      emoji: '✨',
      summary: '字母一个一个飘下来，看到哪个就打哪个。',
      taskCard: '不用找词，只管一个字母一个字母地打。',
      hints: ['眼睛看屏幕，手指凭感觉找键。', '打错了停一下，别急着往下按。'],
      subject: 'cs',
      mode: 'letters',
      presenter: 'stream',
      stream: STREAM,
      fingering: 'lag',
      tip: '一个字母也是一次完整的「看—找—按」。',
      items: [
        { text: 's' },
        { text: 'd' },
        { text: 'f' },
        { text: 'j' },
        { text: 'k' },
        { text: 'l' },
        { text: 'a' },
        { text: 'g' },
        { text: 'h' },
        { text: 'e' },
        { text: 'r' },
        { text: 'u' },
        { text: 'i' },
        { text: 'o' },
        { text: 't' }
      ]
    }),
    toStage({
      id: 'type_letters_3',
      chapterId: 'letters',
      title: '真词',
      emoji: '🐾',
      summary: '三个字母的英文词，都是你身边的东西。',
      taskCard: '一个词打完再打下一个，中间不用停。',
      hints: ['sun 是太阳，cat 是猫。', '词与词之间不用打空格。'],
      subject: 'english',
      mode: 'word',
      presenter: 'stream',
      stream: STREAM,
      tip: '连着打真词，比打散字母更像在「写字」。',
      items: [
        { text: 'sun', label: '太阳' },
        { text: 'cat', label: '猫' },
        { text: 'dog', label: '狗' },
        { text: 'bed', label: '床' },
        { text: 'map', label: '地图' },
        { text: 'hat', label: '帽子' },
        { text: 'pen', label: '笔' },
        { text: 'bus', label: '公交车' },
        { text: 'cup', label: '杯子' },
        { text: 'fox', label: '狐狸' },
        { text: 'jam', label: '果酱' },
        { text: 'box', label: '盒子' },
        { text: 'man', label: '男人' },
        { text: 'van', label: '货车' },
        { text: 'ask', label: '问' }
      ]
    }),
    toStage({
      id: 'type_letters_4',
      chapterId: 'letters',
      title: '说话的语气',
      emoji: '❗',
      summary: '同一个句子，结尾的标点不一样，语气就不一样。',
      taskCard: '句号、逗号在下排；问号和感叹号要按住 Shift。',
      hints: ['? 是 Shift + /，! 是 Shift + 1。', '逗号后面有一个空格，别忘了打。'],
      subject: 'english',
      mode: 'sentence',
      presenter: 'stream',
      stream: STREAM,
      tip: '标点也是键盘的一部分，它决定这句话怎么被读出来。',
      coPlay: '家长读一句，孩子打完问一句：「这句是问还是感叹？」',
      items: [
        { text: 'hello!', label: '你好！' },
        { text: 'how are you?', label: '你好吗？' },
        { text: 'i am fine.', label: '我很好。' },
        { text: 'see you.', label: '再见。' },
        { text: 'thank you!', label: '谢谢你！' },
        { text: 'good night.', label: '晚安。' }
      ]
    }),
    toStage({
      id: 'type_letters_5',
      chapterId: 'letters',
      title: '小芽的密码',
      emoji: '🔐',
      summary: '字母和数字混在一起，就像一串给小芽的密码。',
      taskCard: '数字行在最上面，手要往上够，够完记得回家。',
      hints: ['一个密码四位，打错一位就重打这一位。', '数字和字母之间不用停顿。'],
      subject: 'cs',
      mode: 'letters',
      presenter: 'stream',
      stream: STREAM,
      collectibleId: 'typing_frag_letters',
      tip: '字母和数字混打，是以后输密码、填表的基础。',
      items: [
        { text: 'x7k2' },
        { text: 'b3d9' },
        { text: 'm8p1' },
        { text: 'q4w6' },
        { text: 'z5n0' },
        { text: 'k9c3' },
        { text: 'r2t8' },
        { text: 'y6u4' },
        { text: 'h1j7' },
        { text: 's0a5' },
        { text: 'd6f2' },
        { text: 'p3l8' }
      ]
    }),

    /* ---------- 第三章 拼音之门 ---------- */
    toStage({
      id: 'type_pinyin_1',
      chapterId: 'pinyin',
      title: '二十三个声母',
      emoji: '🅱️',
      summary: '拼音的声母一共 23 个，先按顺序把它们敲一遍。',
      taskCard: 'zh、ch、sh 是两个字母，先打 z 再打 h。',
      hints: ['b p m f 在最前面。', '最后一个声母是 w。'],
      subject: 'chinese',
      mode: 'pinyin',
      tip: '声母是音节的开头，共 23 个。',
      items: [
        { text: 'b', note: '爸爸 bà ba 的 b' },
        { text: 'p', note: '婆婆 pó po 的 p' },
        { text: 'm', note: '妈妈 mā ma 的 m' },
        { text: 'f', note: '风 fēng 的 f' },
        { text: 'd', note: '大 dà 的 d' },
        { text: 't', note: '天 tiān 的 t' },
        { text: 'n', note: '你 nǐ 的 n' },
        { text: 'l', note: '来 lái 的 l' },
        { text: 'g', note: '高 gāo 的 g' },
        { text: 'k', note: '口 kǒu 的 k' },
        { text: 'h', note: '好 hǎo 的 h' },
        { text: 'j', note: '金 jīn 的 j' },
        { text: 'q', note: '青 qīng 的 q' },
        { text: 'x', note: '小 xiǎo 的 x' },
        { text: 'zh', note: '知 zhī 的 zh，两个字母' },
        { text: 'ch', note: '吃 chī 的 ch，两个字母' },
        { text: 'sh', note: '山 shān 的 sh，两个字母' },
        { text: 'r', note: '日 rì 的 r' },
        { text: 'z', note: '字 zì 的 z' },
        { text: 'c', note: '草 cǎo 的 c' },
        { text: 's', note: '三 sān 的 s' },
        { text: 'y', note: '月 yuè 的 y' },
        { text: 'w', note: '我 wǒ 的 w' }
      ]
    }),
    toStage({
      id: 'type_pinyin_2',
      chapterId: 'pinyin',
      title: '韵母院子',
      emoji: '🅰️',
      summary: '24 个韵母，从单韵母走到鼻韵母。ü 在键盘上用 v 键打。',
      taskCard: 'ü 打 v，üe 打 ve，ün 打 vn——这三个是约定，不是错。',
      hints: ['先打 a o e i u 五个单韵母。', '最后四个都是带 ng 的鼻韵母。'],
      subject: 'chinese',
      mode: 'pinyin',
      tip: 'ü 在键盘上没有键，用 v 代替。',
      coPlay: '问孩子：ü 为什么要用 v 打？因为键盘上没这个字母。',
      items: [
        { text: 'a', note: '例：啊 ā' },
        { text: 'o', note: '例：哦 ó' },
        { text: 'e', note: '例：鹅 é' },
        { text: 'i', note: '例：衣 yī' },
        { text: 'u', note: '例：乌 wū' },
        { text: 'v', label: 'ü', note: 'ü 按 v 键，例：鱼 yú' },
        { text: 'ai', note: '例：爱 ài' },
        { text: 'ei', note: '例：黑 hēi' },
        { text: 'ui', note: '例：水 shuǐ' },
        { text: 'ao', note: '例：好 hǎo' },
        { text: 'ou', note: '例：口 kǒu' },
        { text: 'iu', note: '例：六 liù' },
        { text: 'ie', note: '例：谢 xiè' },
        { text: 've', label: 'üe', note: 'üe 按 v e，例：月 yuè' },
        { text: 'er', note: '例：儿 ér' },
        { text: 'an', note: '例：山 shān' },
        { text: 'en', note: '例：门 mén' },
        { text: 'in', note: '例：金 jīn' },
        { text: 'un', note: '例：村 cūn' },
        { text: 'vn', label: 'ün', note: 'ün 按 v n，例：云 yún' },
        { text: 'ang', note: '例：光 guāng' },
        { text: 'eng', note: '例：风 fēng' },
        { text: 'ing', note: '例：星 xīng' },
        { text: 'ong', note: '例：红 hóng' }
      ]
    }),
    toStage({
      id: 'type_pinyin_3',
      chapterId: 'pinyin',
      title: '前后鼻音',
      emoji: '👂',
      summary: '金 jīn 和 京 jīng 只差一个字母，耳朵和手指都要分得清。',
      taskCard: '先看右边那个「对照字」，记住嘴型差别再打。',
      hints: ['in 是前鼻音，舌头往前抵。', 'ing 是后鼻音，声音往鼻腔走。'],
      subject: 'chinese',
      mode: 'pinyin',
      tip: '前鼻音收在 n，后鼻音收在 ng。',
      coPlay: '家长念「金」，孩子打 jin；再念「京」，孩子打 jing。',
      items: [
        { text: 'jin', label: '金', pinyin: 'jīn', contrast: { label: '京', pinyin: 'jīng' } },
        { text: 'jing', label: '京', pinyin: 'jīng', contrast: { label: '金', pinyin: 'jīn' } },
        { text: 'xin', label: '心', pinyin: 'xīn', contrast: { label: '星', pinyin: 'xīng' } },
        { text: 'xing', label: '星', pinyin: 'xīng', contrast: { label: '心', pinyin: 'xīn' } },
        { text: 'qin', label: '亲', pinyin: 'qīn', contrast: { label: '青', pinyin: 'qīng' } },
        { text: 'qing', label: '青', pinyin: 'qīng', contrast: { label: '亲', pinyin: 'qīn' } },
        { text: 'min', label: '民', pinyin: 'mín', contrast: { label: '明', pinyin: 'míng' } },
        { text: 'ming', label: '明', pinyin: 'míng', contrast: { label: '民', pinyin: 'mín' } },
        { text: 'san', label: '三', pinyin: 'sān', contrast: { label: '桑', pinyin: 'sāng' } },
        { text: 'sang', label: '桑', pinyin: 'sāng', contrast: { label: '三', pinyin: 'sān' } },
        { text: 'ban', label: '班', pinyin: 'bān', contrast: { label: '帮', pinyin: 'bāng' } },
        { text: 'bang', label: '帮', pinyin: 'bāng', contrast: { label: '班', pinyin: 'bān' } },
        { text: 'shan', label: '山', pinyin: 'shān', contrast: { label: '伤', pinyin: 'shāng' } },
        { text: 'shang', label: '伤', pinyin: 'shāng', contrast: { label: '山', pinyin: 'shān' } },
        { text: 'fen', label: '分', pinyin: 'fēn', contrast: { label: '风', pinyin: 'fēng' } },
        { text: 'feng', label: '风', pinyin: 'fēng', contrast: { label: '分', pinyin: 'fēn' } },
        { text: 'chuan', label: '船', pinyin: 'chuán', contrast: { label: '床', pinyin: 'chuáng' } },
        { text: 'chuang', label: '床', pinyin: 'chuáng', contrast: { label: '船', pinyin: 'chuán' } }
      ]
    }),
    toStage({
      id: 'type_pinyin_4',
      chapterId: 'pinyin',
      title: '整体认读',
      emoji: '🔤',
      summary: 'zhi chi shi ri zi ci si yi wu yu——这十个不用拼，直接读。',
      taskCard: '整体认读音节整块记住，打字时也是整块敲出来。',
      hints: ['zhi 不是 z + hi，是一个整体。', '最后三个都以 y 开头，除了 wu。'],
      subject: 'chinese',
      mode: 'pinyin',
      tip: '整体认读音节共 16 个，这一关先练前 10 个。',
      items: [
        { text: 'zhi', note: '例：知 zhī' },
        { text: 'chi', note: '例：吃 chī' },
        { text: 'shi', note: '例：诗 shī' },
        { text: 'ri', note: '例：日 rì' },
        { text: 'zi', note: '例：字 zì' },
        { text: 'ci', note: '例：词 cí' },
        { text: 'si', note: '例：四 sì' },
        { text: 'yi', note: '例：一 yī' },
        { text: 'wu', note: '例：五 wǔ' },
        { text: 'yu', note: '例：鱼 yú' }
      ]
    }),
    toStage({
      id: 'type_pinyin_5',
      chapterId: 'pinyin',
      title: '看字打拼音',
      emoji: '🖼',
      summary: '看着汉字把整个音节打出来：山、水、火、木、田……',
      taskCard: '声调可打可不打；打了声调的数字键，会多收一颗星。',
      hints: ['sh 是两个字母，先打 s 再打 h。', 'shui 是 s-h-u-i 四个键。'],
      subject: 'chinese',
      mode: 'pinyin',
      tip: '一个汉字的读音，就是声母 + 韵母 + 声调。',
      items: [
        { text: 'shan', label: '山', pinyin: 'shān' },
        { text: 'shui', label: '水', pinyin: 'shuǐ' },
        { text: 'huo', label: '火', pinyin: 'huǒ' },
        { text: 'mu', label: '木', pinyin: 'mù' },
        { text: 'tian', label: '田', pinyin: 'tián' },
        { text: 'da', label: '大', pinyin: 'dà' },
        { text: 'xiao', label: '小', pinyin: 'xiǎo' },
        { text: 'ren', label: '人', pinyin: 'rén' },
        { text: 'kou', label: '口', pinyin: 'kǒu' },
        { text: 'shou', label: '手', pinyin: 'shǒu' },
        { text: 'ri', label: '日', pinyin: 'rì' },
        { text: 'yue', label: '月', pinyin: 'yuè' },
        { text: 'xing', label: '星', pinyin: 'xīng' },
        { text: 'yun', label: '云', pinyin: 'yún' },
        { text: 'yu', label: '雨', pinyin: 'yǔ' }
      ]
    }),
    toStage({
      id: 'type_pinyin_6',
      chapterId: 'pinyin',
      title: '一字两音',
      emoji: '🎭',
      summary: '同一个字，放进不同的词里就读不同的音：长、乐、行、种……',
      taskCard: '先看它出现在哪个词里，再决定打哪个音。',
      hints: ['「长大」的 长 读 zhǎng。', '「音乐」的 乐 读 yuè。'],
      subject: 'chinese',
      mode: 'pinyin',
      collectibleId: 'typing_frag_pinyin',
      tip: '多音字的读音要靠词来决定，这叫「据词定音」。',
      coPlay: '家长说词，孩子说读音，再一起打出来。',
      items: [
        { text: 'zhang', label: '长', pinyin: 'zhǎng', note: '在「长大」里读 zhǎng' },
        { text: 'chang', label: '长', pinyin: 'cháng', note: '在「长城」里读 cháng' },
        { text: 'le', label: '乐', pinyin: 'lè', note: '在「快乐」里读 lè' },
        { text: 'yue', label: '乐', pinyin: 'yuè', note: '在「音乐」里读 yuè' },
        { text: 'hang', label: '行', pinyin: 'háng', note: '在「银行」里读 háng' },
        { text: 'xing', label: '行', pinyin: 'xíng', note: '在「行走」里读 xíng' },
        { text: 'fa', label: '发', pinyin: 'fà', note: '在「头发」里读 fà' },
        { text: 'fa', label: '发', pinyin: 'fā', note: '在「发现」里读 fā' },
        { text: 'zhong', label: '种', pinyin: 'zhǒng', note: '在「种子」里读 zhǒng' },
        { text: 'zhong', label: '种', pinyin: 'zhòng', note: '在「种地」里读 zhòng' },
        { text: 'jiao', label: '教', pinyin: 'jiāo', note: '在「教书」里读 jiāo' },
        { text: 'jiao', label: '教', pinyin: 'jiào', note: '在「教师」里读 jiào' }
      ]
    }),

    /* ---------- 第四章 单词星球 ---------- */
    toStage({
      id: 'type_words_1',
      chapterId: 'words',
      title: '看图打词',
      emoji: '🖼',
      summary: '图上是什么，就用英文把它拼出来。',
      taskCard: '先看图和中文，想好了再打，不用抢时间。',
      hints: ['cat 是猫，dog 是狗。', '打错了就往回删一位，不用从头来。'],
      subject: 'english',
      mode: 'word',
      presenter: 'call',
      ladder: LADDER,
      tip: '看图 → 想英文 → 拼出来，这三步就是「输出」。',
      items: [
        { text: 'cat', label: '猫', emoji: '🐱' },
        { text: 'dog', label: '狗', emoji: '🐶' },
        { text: 'sun', label: '太阳', emoji: '☀️' },
        { text: 'tree', label: '树', emoji: '🌳' },
        { text: 'book', label: '书', emoji: '📖' },
        { text: 'milk', label: '牛奶', emoji: '🥛' },
        { text: 'fish', label: '鱼', emoji: '🐟' },
        { text: 'bird', label: '鸟', emoji: '🐦' },
        { text: 'rain', label: '雨', emoji: '🌧' },
        { text: 'star', label: '星星', emoji: '⭐' },
        { text: 'moon', label: '月亮', emoji: '🌙' },
        { text: 'hand', label: '手', emoji: '✋' }
      ]
    }),
    toStage({
      id: 'type_words_2',
      chapterId: 'words',
      title: '听音打词',
      emoji: '🔊',
      summary: '只放声音不给字，听清楚再拼。这是最像「听写」的一关。',
      taskCard: '没听清就点喇叭再放一遍，听多少遍都不算错。',
      hints: ['点右上角的喇叭可以反复听。', '先听整词，再一个音一个音地拼。'],
      subject: 'english',
      mode: 'word',
      presenter: 'call',
      ladder: LADDER,
      tip: '听写靠的是「声音 → 字母」的映射，比看着抄难一个台阶。',
      coPlay: '家长念一个词，孩子先说出来，再打出来。',
      items: [
        { text: 'apple', label: '苹果' },
        { text: 'water', label: '水' },
        { text: 'happy', label: '开心' },
        { text: 'school', label: '学校' },
        { text: 'friend', label: '朋友' },
        { text: 'family', label: '家庭' },
        { text: 'orange', label: '橙子' },
        { text: 'pencil', label: '铅笔' },
        { text: 'window', label: '窗户' },
        { text: 'garden', label: '花园' }
      ]
    }),
    toStage({
      id: 'type_words_3',
      chapterId: 'words',
      title: '易错拼写',
      emoji: '⚠️',
      summary: '双写、ie 还是 ei、-ight、-tion，这几个地方最容易错。',
      taskCard: '打完回头看一眼：这里的字母是不是多了一个或少了一个。',
      hints: ['letter 有两个 t，happy 有两个 p。', 'believe 是 ie，receive 是 ei。'],
      subject: 'english',
      mode: 'word',
      presenter: 'call',
      ladder: LADDER,
      tip: '记住规律比记住单词更省力：-tion 几乎都是名词。',
      items: [
        { text: 'letter', label: '信', note: '两个 t' },
        { text: 'happy', label: '开心', note: '两个 p' },
        { text: 'believe', label: '相信', note: 'ie 不是 ei' },
        { text: 'receive', label: '收到', note: 'ei 不是 ie' },
        { text: 'night', label: '夜晚', note: 'ght 三个字母一起' },
        { text: 'light', label: '光', note: '和 night 一个家族' },
        { text: 'right', label: '右边', note: 'ght 结尾' },
        { text: 'nation', label: '国家', note: '-tion 结尾' },
        { text: 'action', label: '行动', note: '-tion 结尾' },
        { text: 'question', label: '问题', note: '-stion 结尾' }
      ]
    }),
    toStage({
      id: 'type_words_4',
      chapterId: 'words',
      title: '短语',
      emoji: '🧩',
      summary: '英文的短语中间有空格，空格也是要打的键。',
      taskCard: '短语里的空格用大拇指，两个词之间只空一格。',
      hints: ['in front of 是三个词，两个空格。', '空格打多了会发现，往后退一位就能改。'],
      subject: 'english',
      mode: 'word',
      presenter: 'call',
      ladder: LADDER,
      tip: '短语是一个整体意思，别一个词一个词地背。',
      items: [
        { text: 'in front of', label: '在……前面', note: '三个词，两个空格' },
        { text: 'look after', label: '照顾', note: '两个词，一个空格' },
        { text: 'take care of', label: '照料', note: '三个词' },
        { text: 'a lot of', label: '很多', note: '三个词' },
        { text: 'get up', label: '起床', note: '两个词' },
        { text: 'look for', label: '寻找', note: '两个词' }
      ]
    }),
    toStage({
      id: 'type_words_5',
      chapterId: 'words',
      title: '整句',
      emoji: '📝',
      summary: '一句话有开头大写、中间空格、结尾标点。',
      taskCard: '句首大写、词间空格、句尾标点，这三件事一件都别落下。',
      hints: ['第一个字母要按 Shift 打大写。', '句号后面不用再打空格。'],
      subject: 'english',
      mode: 'sentence',
      presenter: 'call',
      ladder: LADDER,
      tip: '整句是「打字」和「英语」第一次真正合在一起。',
      items: [
        { text: 'i like to read books.', label: '我喜欢读书。' },
        { text: 'the sun is very bright.', label: '太阳很亮。' },
        { text: 'my mother makes good food.', label: '我妈妈做的饭很好吃。' },
        { text: 'we go to school by bus.', label: '我们坐公交车上学。' }
      ]
    }),
    toStage({
      id: 'type_words_6',
      chapterId: 'words',
      title: '星球播种',
      emoji: '🪐',
      summary: '前面五关的词混在一起往下飘，打对一个长一颗种子。',
      taskCard: '飘下来的词都能打，打不完会停在岸边，不用慌。',
      hints: ['先打最下面那个，它离岸边最近。', '长的词可以慢慢拼，岸边会等你。'],
      subject: 'english',
      mode: 'word',
      presenter: 'stream',
      stream: STREAM,
      collectibleId: 'typing_frag_words',
      tip: '混合复习比单练一种更能记住。',
      items: [
        { text: 'sun', label: '太阳' },
        { text: 'cat', label: '猫' },
        { text: 'dog', label: '狗' },
        { text: 'book', label: '书' },
        { text: 'milk', label: '牛奶' },
        { text: 'fish', label: '鱼' },
        { text: 'bird', label: '鸟' },
        { text: 'rain', label: '雨' },
        { text: 'star', label: '星星' },
        { text: 'moon', label: '月亮' },
        { text: 'hand', label: '手' },
        { text: 'tree', label: '树' },
        { text: 'apple', label: '苹果' },
        { text: 'water', label: '水' },
        { text: 'happy', label: '开心' },
        { text: 'school', label: '学校' },
        { text: 'friend', label: '朋友' },
        { text: 'letter', label: '信' },
        { text: 'night', label: '夜晚' },
        { text: 'action', label: '行动' }
      ]
    }),

    /* ---------- 第五章 成语方舟 ---------- */
    toStage({
      id: 'type_idiom_1',
      chapterId: 'idiom',
      title: '首字母连打',
      emoji: '🅰️',
      summary: '四个字，四个首字母：胸有成竹就是 x y c z。',
      taskCard: '看成语，把四个字的首字母一口气打出来。',
      hints: ['胸是 x，有是 y，成是 c，竹是 z。', '打对一个字母，对应的字就亮一格。'],
      subject: 'chinese',
      mode: 'idiom',
      presenter: 'puzzle',
      tip: '拼音输入法就是这么工作的：先想首字母，再选字。',
      items: [
        idiom('胸有成竹', { note: '比喻做事之前已经有了全面的考虑' }),
        idiom('一帆风顺', { note: '比喻事情进行得很顺利' }),
        idiom('万紫千红', { note: '形容百花齐放，色彩艳丽' }),
        idiom('大器晚成', { note: '指有才能的人成名比较晚' }),
        idiom('画蛇添足', { note: '比喻做了多余的事，反而不好' }),
        idiom('井底之蛙', { note: '比喻见识短浅的人' }),
        idiom('一鸣惊人', { note: '平时不出众，一下子做出惊人的成绩' }),
        idiom('亡羊补牢', { note: '出了问题及时补救，还不算晚' })
      ]
    }),
    toStage({
      id: 'type_idiom_2',
      chapterId: 'idiom',
      title: '全拼连打',
      emoji: '⌨️',
      summary: '这次不只打首字母，把每个字的拼音整段打出来。',
      taskCard: '字与字之间打一个空格，别连成一串。',
      hints: ['xiong you cheng zhu，四段拼音三个空格。', 'zh、ch、sh 都是两个字母。'],
      subject: 'chinese',
      mode: 'idiom',
      presenter: 'puzzle',
      tip: '全拼比首字母慢，但选字更准。',
      items: [
        idiom('胸有成竹', { full: true }),
        idiom('一帆风顺', { full: true }),
        idiom('万紫千红', { full: true }),
        idiom('大器晚成', { full: true }),
        idiom('画蛇添足', { full: true }),
        idiom('井底之蛙', { full: true })
      ]
    }),
    toStage({
      id: 'type_idiom_3',
      chapterId: 'idiom',
      title: '看释义猜',
      emoji: '🔍',
      summary: '只给意思，不给成语。猜出来，打它的首字母。',
      taskCard: '先在心里想出是哪四个字，再打首字母。',
      hints: ['每个字母对应一个字，打对一个亮一格。', '想不起来可以等提示阶梯。'],
      subject: 'chinese',
      mode: 'idiom',
      presenter: 'puzzle',
      ladder: LADDER,
      tip: '释义 → 成语 → 首字母，这条路走通了，阅读理解也顺了。',
      items: [
        idiom('胸有成竹', { label: '比喻做事之前已经有了全面的考虑' }),
        idiom('万紫千红', { label: '形容百花齐放，色彩艳丽' }),
        idiom('画蛇添足', { label: '比喻做了多余的事，反而不好' }),
        idiom('井底之蛙', { label: '比喻见识短浅的人' }),
        idiom('一鸣惊人', { label: '平时不出众，一下子做出惊人的成绩' }),
        idiom('亡羊补牢', { label: '出了问题及时补救，还不算晚' }),
        idiom('一帆风顺', { label: '比喻事情进行得很顺利' }),
        idiom('大器晚成', { label: '指有才能的人成名比较晚' })
      ]
    }),
    toStage({
      id: 'type_idiom_4',
      chapterId: 'idiom',
      title: '近义辨析',
      emoji: '⚖️',
      summary: '两个成语意思很像，只有一个对得上这句释义。',
      taskCard: '看清释义说的是哪一个，别顺手打了旁边那个。',
      hints: ['打错不算通关失败，只是会记一次错。', '释义里的关键词往往就在成语里。'],
      subject: 'chinese',
      mode: 'idiom',
      presenter: 'puzzle',
      ladder: LADDER,
      tip: '近义成语的差别，往往就差在一个字上。',
      items: [
        idiom('兴高采烈', { label: '形容非常高兴', rivals: ['欢天喜地'] }),
        idiom('小心翼翼', { label: '形容说话做事非常谨慎', rivals: ['谨小慎微'] }),
        idiom('山清水秀', { label: '形容风景优美', rivals: ['鸟语花香'] }),
        idiom('势单力薄', { label: '形容力量弱小', rivals: ['孤军奋战'] }),
        idiom('夜以继日', { label: '形容日夜不停地工作或学习', rivals: ['废寝忘食'] }),
        idiom('千钧一发', { label: '形容情况非常危险', rivals: ['危在旦夕'] })
      ]
    }),
    toStage({
      id: 'type_idiom_5',
      chapterId: 'idiom',
      title: '改错字',
      emoji: '🔧',
      summary: '成语里有一个字写错了，把它改对，再打正确成语的首字母。',
      taskCard: '先找出错的那个字，想清楚正确写法，再打首字母。',
      hints: ['「穿流不息」错在「穿」，应该是「川」。', '「再接再励」错在「励」，应该是「厉」。'],
      subject: 'chinese',
      mode: 'idiom',
      presenter: 'puzzle',
      ladder: LADDER,
      tip: '错字题不是挑错，是让孩子记住正确的那一个。',
      items: [
        idiom('川流不息', { label: '穿流不息', note: '「穿」应为「川」' }),
        idiom('再接再厉', { label: '再接再励', note: '「励」应为「厉」' }),
        idiom('迫不及待', { label: '迫不急待', note: '「急」应为「及」' }),
        idiom('一如既往', { label: '一如继往', note: '「继」应为「既」' }),
        idiom('委曲求全', { label: '委屈求全', note: '「屈」应为「曲」' }),
        idiom('病入膏肓', { label: '病入膏盲', note: '「盲」应为「肓」' })
      ]
    }),
    toStage({
      id: 'type_idiom_6',
      chapterId: 'idiom',
      title: '成语接龙',
      emoji: '🔗',
      summary: '上一个成语的最后一个字，就是下一个成语的开头。',
      taskCard: '接龙有固定答案，打不出来就等提示阶梯。',
      hints: ['「一心一意」后面接「意气风发」。', '接龙靠的是同一个字，不是同一个意思。'],
      subject: 'chinese',
      mode: 'idiom',
      presenter: 'puzzle',
      ladder: LADDER,
      collectibleId: 'typing_frag_idiom',
      tip: '接龙是成语最古老的玩法，也是最省力的记忆法。',
      coPlay: '家长出一个成语，孩子接下一个，再一起打出来。',
      items: [
        idiom('意气风发', { label: '一心一意' }),
        idiom('发扬光大', { label: '意气风发' }),
        idiom('大器晚成', { label: '发扬光大' }),
        idiom('成千上万', { label: '大器晚成' }),
        idiom('万紫千红', { label: '成千上万' }),
        idiom('红光满面', { label: '万紫千红' })
      ]
    }),

    /* ---------- 第六章 疑难字工坊 ---------- */
    toStage({
      id: 'type_chars_1',
      chapterId: 'chars',
      title: '己已巳',
      emoji: '🔍',
      summary: '三个字长得几乎一样，区别只在上面封不封口。',
      taskCard: '听读音，把对的那个字拖进格子。',
      hints: ['上面开口是己，开一半是已，封满是巳。', '先看读音第几声，再看上面那道口子。'],
      subject: 'chinese',
      tip: '「己已巳」这三个字，考试里最容易被扣分。',
      coPlay: '让孩子在纸上各写三个，写完再拼一遍。',
      workshop: {
        items: [
          { char: '己', pinyin: 'jǐ', parts: ['己'], decoys: ['已', '巳'], cue: 'jǐ', note: '自己 zì jǐ：上面不封口，留个口子。' },
          { char: '已', pinyin: 'yǐ', parts: ['已'], decoys: ['己', '巳'], cue: 'yǐ', note: '已经 yǐ jīng：上面开一半。' },
          { char: '巳', pinyin: 'sì', parts: ['巳'], decoys: ['己', '已'], cue: 'sì', note: '巳时 sì shí：上午九点到十一点，封满。' },
          { char: '己', pinyin: 'jǐ', parts: ['己'], decoys: ['已', '巳'], cue: 'jǐ', note: '己方 jǐ fāng：自己的阵地。' },
          { char: '已', pinyin: 'yǐ', parts: ['已'], decoys: ['己', '巳'], cue: 'yǐ', note: '早已 zǎo yǐ：很早就这样了。' },
          { char: '巳', pinyin: 'sì', parts: ['巳'], decoys: ['己', '已'], cue: 'sì', note: '巳蛇 sì shé：十二生肖里蛇叫巳。' }
        ]
      }
    }),
    toStage({
      id: 'type_chars_2',
      chapterId: 'chars',
      title: '拼部件',
      emoji: '🧩',
      summary: '「青」这个部件能长出十几个字，就看旁边配上谁。',
      taskCard: '把两个字块拼成一个字，拼对会自动念给你听。',
      hints: ['先看词例挖掉的是哪个字。', '氵配青是清，讠配青是请，日配青是晴。'],
      subject: 'chinese',
      tip: '同一个部件配不同偏旁，读音往往只差一个字母。',
      coPlay: '家长说偏旁、孩子说字，再换过来考家长。',
      workshop: {
        items: [
          { char: '清', pinyin: 'qīng', parts: ['氵', '青'], decoys: ['讠', '日'], layout: 'lr', cue: '＿水', note: '三点水，水才清。' },
          { char: '请', pinyin: 'qǐng', parts: ['讠', '青'], decoys: ['氵', '日'], layout: 'lr', cue: '＿你', note: '言字旁，说话才请。' },
          { char: '晴', pinyin: 'qíng', parts: ['日', '青'], decoys: ['氵', '目'], layout: 'lr', cue: '＿天', note: '日字旁，有太阳才晴。' },
          { char: '睛', pinyin: 'jīng', parts: ['目', '青'], decoys: ['日', '氵'], layout: 'lr', cue: '眼＿', note: '目字旁，眼睛的睛。' },
          { char: '情', pinyin: 'qíng', parts: ['忄', '青'], decoys: ['讠', '米'], layout: 'lr', cue: '心＿', note: '竖心旁，心里才有情。' },
          { char: '精', pinyin: 'jīng', parts: ['米', '青'], decoys: ['忄', '目'], layout: 'lr', cue: '＿神', note: '米字旁，精是细米筛出来的。' },
          { char: '静', pinyin: 'jìng', parts: ['青', '争'], decoys: ['日', '忄'], layout: 'lr', cue: '安＿', note: '青在左，争在右。' },
          { char: '猜', pinyin: 'cāi', parts: ['犭', '青'], decoys: ['氵', '讠'], layout: 'lr', cue: '＿一猜', note: '反犬旁，猜是兽性里的机灵。' }
        ]
      }
    }),
    toStage({
      id: 'type_chars_3',
      chapterId: 'chars',
      title: '结构位置',
      emoji: '🏗',
      summary: '部件一样，摆的位置不同，字就不一样。',
      taskCard: '看它是左右、上下还是包围结构，把部件摆到对的位置。',
      hints: ['左右结构从左往右放，上下结构从上往下放。', '包围结构是大件先放，再把小的装进去。'],
      subject: 'chinese',
      tip: '写字先看结构，再动笔，字才不会散。',
      coPlay: '让孩子用手指在桌上先比划结构，再拼。',
      workshop: {
        items: [
          { char: '好', pinyin: 'hǎo', parts: ['女', '子'], decoys: ['日', '月'], layout: 'lr', cue: '＿朋友', note: '女在左，子在右。' },
          { char: '明', pinyin: 'míng', parts: ['日', '月'], decoys: ['女', '子'], layout: 'lr', cue: '＿天', note: '日加月，光就亮了。' },
          { char: '尖', pinyin: 'jiān', parts: ['小', '大'], decoys: ['日', '十'], layout: 'tb', cue: '笔＿', note: '上小下大，才是尖。' },
          { char: '早', pinyin: 'zǎo', parts: ['日', '十'], decoys: ['小', '大'], layout: 'tb', cue: '＿上', note: '日在下，十在上。' },
          { char: '床', pinyin: 'chuáng', parts: ['广', '木'], decoys: ['疒', '冬'], layout: 'wrap', cue: '＿铺', note: '广字头罩住木。' },
          { char: '病', pinyin: 'bìng', parts: ['疒', '丙'], decoys: ['广', '木'], layout: 'wrap', cue: '生＿', note: '病字旁，两点是躺着的汗。' },
          { char: '座', pinyin: 'zuò', parts: ['广', '坐'], decoys: ['疒', '丙'], layout: 'wrap', cue: '一＿山', note: '广字头罩住坐。' },
          { char: '疼', pinyin: 'téng', parts: ['疒', '冬'], decoys: ['广', '坐'], layout: 'wrap', cue: '头＿', note: '病字旁配冬，疼得直哆嗦。' }
        ]
      }
    }),
    toStage({
      id: 'type_chars_4',
      chapterId: 'chars',
      title: '多音字',
      emoji: '🎭',
      subject: 'chinese',
      summary: '同一个字，放进不同的词，读音就变了。',
      taskCard: '看语境打拼音，只打声母韵母，不用打声调。',
      hints: ['「长大」的「长」是 zhǎng。', '「音乐」的「乐」是 yuè。'],
      mode: 'pinyin',
      presenter: 'stack',
      tip: '多音字没有规律时，就记词不记字。',
      coPlay: '家长说词、孩子说读音，一人一句轮着来。',
      items: [
        { text: 'zhang', label: '长', pinyin: 'zhǎng', note: '长大 zhǎng dà' },
        { text: 'chang', label: '长', pinyin: 'cháng', note: '长短 cháng duǎn' },
        { text: 'chong', label: '重', pinyin: 'chóng', note: '重复 chóng fù' },
        { text: 'zhong', label: '重', pinyin: 'zhòng', note: '重量 zhòng liàng' },
        { text: 'yue', label: '乐', pinyin: 'yuè', note: '音乐 yīn yuè' },
        { text: 'le', label: '乐', pinyin: 'lè', note: '快乐 kuài lè' },
        { text: 'hang', label: '行', pinyin: 'háng', note: '银行 yín háng' },
        { text: 'xing', label: '行', pinyin: 'xíng', note: '行走 xíng zǒu' },
        { text: 'jue', label: '觉', pinyin: 'jué', note: '觉得 jué de' },
        { text: 'jiao', label: '觉', pinyin: 'jiào', note: '睡觉 shuì jiào' }
      ]
    }),
    toStage({
      id: 'type_chars_5',
      chapterId: 'chars',
      title: '易错读音',
      emoji: '⚠️',
      subject: 'chinese',
      summary: '这十个音，大人也常常读错。',
      taskCard: '看词打拼音，打完对照上面的正确读音。',
      hints: ['「氛围」读 fēn，不读 fèn。', '「入场券」读 quàn，不读 juàn。'],
      mode: 'pinyin',
      presenter: 'stack',
      collectibleId: 'typing_frag_chars',
      tip: '读错一次不要紧，记住词例比记住规则管用。',
      coPlay: '一起念一遍这十个词，谁读错了谁请喝水。',
      items: [
        { text: 'fen', label: '氛', pinyin: 'fēn', note: '氛围 fēn wéi，不是 fèn' },
        { text: 'quan', label: '券', pinyin: 'quàn', note: '入场券 rù chǎng quàn，不是 juàn' },
        { text: 'xue', label: '血', pinyin: 'xuè', note: '血液 xuè yè，书面语读 xuè' },
        { text: 'ji', label: '给', pinyin: 'jǐ', note: '给予 jǐ yǔ，不是 gěi' },
        { text: 'bao', label: '薄', pinyin: 'báo', note: '薄饼 báo bǐng，单用读 báo' },
        { text: 'ke', label: '壳', pinyin: 'ké', note: '贝壳 bèi ké' },
        { text: 'lu', label: '露', pinyin: 'lù', note: '露水 lù shuǐ' },
        { text: 'mi', label: '秘', pinyin: 'mì', note: '秘密 mì mì' },
        { text: 'zeng', label: '憎', pinyin: 'zēng', note: '憎恨 zēng hèn，不是 zèng' },
        { text: 'su', label: '塑', pinyin: 'sù', note: '塑料 sù liào，不是 suò' }
      ]
    }),

    /* ---------- 第七章 速度环（全稿唯一有计时的地方） ---------- */
    toStage({
      id: 'type_speed_1',
      chapterId: 'speed',
      title: '六十秒',
      emoji: '⏱',
      subject: 'english',
      summary: '一分钟，看能跑多少个高频词。',
      taskCard: '60 秒里打对 15 个词就算过；打不完也只是这一轮结束，随时重跑。',
      hints: ['先求稳，再求快：手不离开基准排。', '词打完自动换下一个，不用按空格。'],
      mode: 'letters',
      presenter: 'duet',
      duet: { mode: 'clock', seconds: 60, goal: 15 },
      tip: '计时只管这一轮什么时候结束，不决定你能不能过。',
      coPlay: '一个人数节拍，一个人打；60 秒到了换手。',
      items: [
        { text: 'the', label: '这个' },
        { text: 'and', label: '和' },
        { text: 'you', label: '你' },
        { text: 'was', label: '曾是' },
        { text: 'for', label: '为了' },
        { text: 'her', label: '她的' },
        { text: 'his', label: '他的' },
        { text: 'not', label: '不' },
        { text: 'but', label: '但是' },
        { text: 'all', label: '全部' },
        { text: 'one', label: '一' },
        { text: 'two', label: '二' },
        { text: 'day', label: '一天' },
        { text: 'man', label: '男人' },
        { text: 'new', label: '新的' },
        { text: 'now', label: '现在' },
        { text: 'our', label: '我们的' },
        { text: 'out', label: '外面' },
        { text: 'see', label: '看见' },
        { text: 'way', label: '路' }
      ]
    }),
    toStage({
      id: 'type_speed_2',
      chapterId: 'speed',
      title: '连击二十',
      emoji: '🔥',
      subject: 'english',
      summary: '一口气连对 20 个词，中间断一次连击就从头数。',
      taskCard: '打错不用慌：这个词留在原地重打，连击归零但进度不掉。',
      hints: ['连击数就是节奏表，越到后面越要呼吸均匀。', '眼睛看下一个词，别盯着手指。'],
      mode: 'letters',
      presenter: 'duet',
      duet: { mode: 'combo', goal: 20, combo: 20 },
      tip: '这一关不限时，急的是手不是脑子。',
      coPlay: '一个词一个词报出来，让孩子跟读再打。',
      items: [
        { text: 'cat', label: '猫' },
        { text: 'dog', label: '狗' },
        { text: 'sun', label: '太阳' },
        { text: 'bed', label: '床' },
        { text: 'cup', label: '杯子' },
        { text: 'map', label: '地图' },
        { text: 'box', label: '盒子' },
        { text: 'key', label: '钥匙' },
        { text: 'hat', label: '帽子' },
        { text: 'pen', label: '笔' },
        { text: 'bag', label: '书包' },
        { text: 'egg', label: '蛋' },
        { text: 'ice', label: '冰' },
        { text: 'jam', label: '果酱' },
        { text: 'leg', label: '腿' },
        { text: 'mud', label: '泥' },
        { text: 'net', label: '网' },
        { text: 'oil', label: '油' },
        { text: 'pot', label: '锅' },
        { text: 'rat', label: '老鼠' }
      ]
    }),
    toStage({
      id: 'type_speed_3',
      chapterId: 'speed',
      title: '一圈无错',
      emoji: '🎯',
      subject: 'english',
      summary: '沿着跑道打 30 个词，允许错 3 次以内。',
      taskCard: '手稳比手快重要：错一次继续跑，只要总数不超过 3 次。',
      hints: ['错两次以后就放慢，稳下来比补回来容易。', '每打完一个词，手指回基准排。'],
      mode: 'letters',
      presenter: 'duet',
      duet: { mode: 'clean', goal: 30, maxMiss: 3 },
      tip: '零错不是不准错，是不许慌。',
      coPlay: '家长当记分员，专门记错几次，念出来给孩子听。',
      items: [
        { text: 'run', label: '跑' },
        { text: 'top', label: '顶部' },
        { text: 'yes', label: '是' },
        { text: 'six', label: '六' },
        { text: 'ten', label: '十' },
        { text: 'red', label: '红的' },
        { text: 'big', label: '大的' },
        { text: 'fun', label: '好玩' },
        { text: 'hop', label: '跳' },
        { text: 'mix', label: '混合' },
        { text: 'zip', label: '拉链' },
        { text: 'wet', label: '湿的' },        { text: 'dry', label: '干的' },
        { text: 'fox', label: '狐狸' },
        { text: 'gum', label: '口香糖' },
        { text: 'hug', label: '拥抱' },
        { text: 'ink', label: '墨水' },
        { text: 'jet', label: '喷气机' },
        { text: 'kid', label: '小孩' },
        { text: 'lad', label: '小伙子' },
        { text: 'mop', label: '拖把' },
        { text: 'nap', label: '小睡' },
        { text: 'oak', label: '橡树' },
        { text: 'paw', label: '爪子' },
        { text: 'rag', label: '抹布' },
        { text: 'sip', label: '抿一口' },
        { text: 'tin', label: '罐头' },
        { text: 'van', label: '货车' },
        { text: 'wig', label: '假发' },
        { text: 'zap', label: '一下打掉' }
      ]
    }),
    toStage({
      id: 'type_speed_4',
      chapterId: 'speed',
      title: '双人接力',
      emoji: '🤝',
      subject: 'english',
      summary: '同一台电脑，哥哥 30 秒、弟弟 30 秒，合起来够 40 个就亮。',
      taskCard: '30 秒一到屏幕会喊换手，把键盘交给下一个人再继续。',
      hints: ['交接时别急着按，坐稳了再点继续。', '两个人打的是同一条跑道，进度是一起攒的。'],
      mode: 'letters',
      presenter: 'duet',
      duet: { mode: 'relay', seconds: 60, swapAt: 30, goal: 40 },
      collectibleId: 'typing_frag_speed',
      tip: '接力不是比赛：两个人的数加在一起才算数。',
      coPlay: '计时的人喊「换手」，另一个人负责把键盘推过去。',
      items: [
        { text: 'go', label: '走' },
        { text: 'up', label: '上' },
        { text: 'we', label: '我们' },
        { text: 'my', label: '我的' },
        { text: 'it', label: '它' },
        { text: 'at', label: '在' },
        { text: 'in', label: '里面' },
        { text: 'on', label: '上面' },
        { text: 'so', label: '所以' },
        { text: 'no', label: '不' },
        { text: 'he', label: '他' },
        { text: 'me', label: '我' },
        { text: 'be', label: '是' },
        { text: 'do', label: '做' },
        { text: 'as', label: '如同' },
        { text: 'or', label: '或者' },
        { text: 'if', label: '如果' },
        { text: 'of', label: '的' },
        { text: 'to', label: '到' },
        { text: 'is', label: '是' },
        { text: 'am', label: '是' },
        { text: 'an', label: '一个' },
        { text: 'by', label: '由' },
        { text: 'hi', label: '嗨' },
        { text: 'us', label: '我们' },
        { text: 'ok', label: '好的' },
        { text: 'ha', label: '哈' },
        { text: 'ah', label: '啊' },
        { text: 'eh', label: '嗯' },
        { text: 'oh', label: '哦' },
        { text: 'yo', label: '哟' },
        { text: 'la', label: '啦' },
        { text: 'ma', label: '妈' },
        { text: 'pa', label: '爸' },
        { text: 'ta', label: '谢' },
        { text: 'da', label: '爸' },
        { text: 'ba', label: '咩' },
        { text: 'ka', label: '咔' },
        { text: 'na', label: '呐' },
        { text: 'wa', label: '哇' }
      ]
    }),

    /* ---------- 第八章 一封信（全稿唯一接输入法的地方） ---------- */
    toStage({
      id: 'type_letter_1',
      chapterId: 'letter',
      title: '抄一封短笺',
      emoji: '✉️',
      subject: 'chinese',
      summary: '三十个字的一封短笺，照着打一遍，一字不差就交上去。',
      taskCard: '照着范文打，打错了直接改；换行和空格不算错。',
      hints: ['一句一句打，打完一句按回车换行。', '拿不准的字，回到范文那行对一眼。'],
      letter: {
        scene: 'copy',
        prompt: '照着下面这封短笺打一遍，写完就不一样了。',
        copy: '妈妈：今天放学我自己走回家，路上看见一只麻雀在跳。明天想和你一起做蛋炒饭。',
        placeholder: '从「妈妈：」开始打…'
      },
      tip: '抄不是抄作业，是把别人的话说成自己的手感。',
      coPlay: '你念一句，孩子打一句，像以前的电报房。'
    }),
    toStage({
      id: 'type_letter_2',
      chapterId: 'letter',
      title: '写一句心里话',
      emoji: '💭',
      subject: 'chinese',
      summary: '这一关不判分：想说的一句话，写出来就行。',
      taskCard: '至少写 8 个字，然后按「把这封信交上去」。',
      hints: ['不知道写什么，就写今天最想说的那件小事。', '一句也行，两三句也行。'],
      letter: {
        scene: 'free',
        minChars: 8,
        prompt: '不用给谁看，先写给你自己。',
        placeholder: '今天我最想说的一句话是…'
      },
      tip: '打字练到最后，是为了把心里的话写下来。',
      coPlay: '家长也写一句，两个人一起交。'
    }),
    toStage({
      id: 'type_letter_3',
      chapterId: 'letter',
      title: '装信封',
      emoji: '📮',
      subject: 'chinese',
      summary: '挑一张信纸、盖一枚你收集到的邮票，把这封信存进作品里。',
      taskCard: '选信纸、选邮票，点「装进信封」，作品会进「我的作品」。',
      hints: ['信纸有三张：云笺、夜航、薄荷。', '邮票是你这趟旅程收到的星球碎片。'],
      verify: 'gameWork',
      work: { required: true, minImages: 1 },
      letter: {
        scene: 'envelope',
        minChars: 8,
        prompt: '信写完了，现在给它挑一张纸、盖一枚邮票。',
        body: '我想对你说：谢谢你每天陪我写字。',
        signature: '—— 指尖星球 · 一颗小星',
        placeholder: '信的内容还可以改…'
      },
      tip: '这封信会留在「我的作品」里，家长在今日动态能看到。',
      coPlay: '让孩子念一遍信封上的落款，再自己按「装进信封」。',
      collectibleId: 'typing_frag_letter'
    }),

    /* ---------- 支线 星球漫游（hidden：主线 40 关全打过才浮现） ---------- */
    toStage({
      id: 'type_side_1',
      chapterId: 'side',
      title: '键盘考古',
      emoji: '⌨️',
      subject: 'cs',
      summary: '一百多年前的键位是从打字机搬来的：打完一排，杆子会卡住。',
      taskCard: '读一句小史，把里面那个词打出来。',
      hints: ['typing 打错了不用删，直接接着打。', '打字机上的 shift 是为了让字杆换位置。'],
      hidden: true,
      optional: true,
      unlockAfter: 39,
      mode: 'word',
      presenter: 'stack',
      keys: KEYS_BOTTOM,
      items: [
        { text: 'typewriter', label: '打字机', note: '1868 年的打字机只有一排一排的杆，按快了会卡。' },
        { text: 'keys', label: '按键', note: '最早的键是圆的，白底黑字，按下去有声音。' },
        { text: 'shift', label: '上档键', note: '打字机用它把整套字杆抬起来，换到另一个字符。' },
        { text: 'space', label: '空格', note: '空格键反而是最长的那个键，一百多年没变。' },
        { text: 'return', label: '回车', note: '回车原来是「把纸架推回左边」的手摇杆。' },
        { text: 'paper', label: '纸', note: '一卷纸夹在滚筒上，打完一行就得转一格。' }
      ],
      tip: '现在的键盘长成这样，是被一百多年的手感选出来的。',
      coPlay: '拿一张纸卷成筒，让孩子摇一摇「回车」。'
    }),
    toStage({
      id: 'type_side_2',
      chapterId: 'side',
      title: '闭眼挑战',
      emoji: '🙈',
      subject: 'cs',
      summary: '键位图和指法手都收起来了：这次只靠手指记。',
      taskCard: '打十二个三字母的小词，不看键盘也不看提示。',
      hints: ['先摸一下 f 和 j 上的凸点，把手放对。', '打错不要紧，站住再按一次就好。'],
      hidden: true,
      optional: true,
      unlockAfter: 39,
      keyboard: false,
      fingering: 'off',
      mode: 'letters',
      keys: KEYS_BOTTOM,
      items: [
        { text: 'ask' },
        { text: 'sad' },
        { text: 'dad' },
        { text: 'fad' },
        { text: 'lad' },
        { text: 'had' },
        { text: 'gas' },
        { text: 'has' },
        { text: 'jag' },
        { text: 'sag' },
        { text: 'kad' },
        { text: 'fas' }
      ],
      tip: '键位提示只是拐杖，扔掉才能跑。',
      coPlay: '家长读词，孩子不看屏幕打，看能对几个。'
    }),
    toStage({
      id: 'type_side_3',
      chapterId: 'side',
      title: '给爸妈出题',
      emoji: '🎤',
      subject: 'english',
      summary: '这次换你出题：挑六个词，把键盘交给爸爸或妈妈。',
      taskCard: '从十二个词里勾六个，交给家长打；你当裁判。',
      hints: ['可以挑自己打过的，也可以挑最难的。', '家长打错不要提醒，让他自己发现。'],
      hidden: true,
      optional: true,
      unlockAfter: 39,
      mode: 'word',
      presenter: 'pass',
      pass: { pick: 6 },
      keys: KEYS_BOTTOM,
      items: [
        { text: 'cat', label: '猫' },
        { text: 'dog', label: '狗' },
        { text: 'sun', label: '太阳' },
        { text: 'moon', label: '月亮' },
        { text: 'star', label: '星星' },
        { text: 'fish', label: '鱼' },
        { text: 'milk', label: '牛奶' },
        { text: 'cake', label: '蛋糕' },
        { text: 'bed', label: '床' },
        { text: 'bus', label: '公交车' },
        { text: 'egg', label: '鸡蛋' },
        { text: 'cup', label: '杯子' }
      ],
      tip: '出题的人比答题的人更懂题。',
      coPlay: '家长打的时候故意慢一点，让孩子体会「催人」是什么感觉。'
    }),
    toStage({
      id: 'type_side_4',
      chapterId: 'side',
      title: '慢就是快',
      emoji: '🐢',
      subject: 'cs',
      summary: '零错模式：按错一个键，整关退回第一个字重来。',
      taskCard: '把八个三字母词一个不错地打完，中途错一次就从头上。',
      hints: ['先看清下一个字母再按，不要凭感觉冲。', '手指放低一点，按下去再抬起来。'],
      hidden: true,
      optional: true,
      unlockAfter: 39,
      strict: true,
      mode: 'letters',
      keys: KEYS_BOTTOM,
      items: [
        { text: 'and' },
        { text: 'the' },
        { text: 'you' },
        { text: 'for' },
        { text: 'was' },
        { text: 'his' },
        { text: 'all' },
        { text: 'can' }
      ],
      tip: '准确率是练出来的，速度是自己长出来的。',
      coPlay: '家长计时，看孩子第几次才能一把过。'
    }),
    toStage({
      id: 'type_side_5',
      chapterId: 'side',
      title: '一封长信',
      emoji: '📜',
      subject: 'chinese',
      summary: '把 8-1 那封短笺写长：一百来字，一个字都不许少。',
      taskCard: '照着这封信打完，一字不差就自动交卷。',
      hints: ['长句可以先打半句，停一下再看后半句。', '打错了就退格改，空格和换行不算错。'],
      hidden: true,
      optional: true,
      unlockAfter: 39,
      letter: {
        scene: 'copy',
        prompt: '这是整趟旅程最长的一封信，慢慢打。',
        copy:
          '爸爸、妈妈：这一年我在键盘上学会打自己的名字，也学会用拼音写出想说的话。谢谢你们每天陪我写作业，也谢谢你们没有催我打得更快。我知道我还会打错字，但我会一个字一个字改过来。等我打完这封信，我们一起去楼下骑车，好不好？',
        placeholder: '从「爸爸、妈妈：」开始打…'
      },
      tip: '一封信写完，这一趟就算走完了。',
      coPlay: '家长念，孩子打，念到句号停一下。'
    }),
    toStage({
      id: 'type_side_6',
      chapterId: 'side',
      title: '错字回访',
      emoji: '🔁',
      subject: 'cs',
      summary: '这一关的题是你自己出的：只打你在前面按错过的键。',
      taskCard: '每个键打两遍，按错了不算失败，站住再按一次。',
      hints: ['这几个键是你在前面几关真的按错过的。', '还没攒够错字时，先用最常错的一排热身。'],
      hidden: true,
      optional: true,
      unlockAfter: 39,
      mode: 'letters',
      presenter: 'revisit',
      keys: KEYS_BOTTOM,
      items: [
        { text: 'a' },
        { text: 's' },
        { text: 'd' },
        { text: 'f' },
        { text: 'j' },
        { text: 'k' },
        { text: 'l' },
        { text: ';' }
      ],
      tip: '错过的键修好了，整颗星球才算真的亮。',
      coPlay: '让孩子说说每个键是哪根手指的，说对了再按。'
    })
  ],
  titles: [
    {
      id: 'typing_wake',
      name: '十指初醒',
      emoji: '🖐',
      description: '第一章全部打通，手指已经记住自己的家。',
      condition: { type: 'chapterDone', chapterId: 'keys' }
    },
    {
      id: 'typing_fly',
      name: '字母飞手',
      emoji: '🔤',
      description: '第二章全部打通，字母会连成一串往下落了。',
      condition: { type: 'chapterDone', chapterId: 'letters' }
    },
    {
      id: 'typing_pinyin',
      name: '声韵门徒',
      emoji: '🈺',
      description: '第三章全部打通，声母韵母分得清。',
      condition: { type: 'chapterDone', chapterId: 'pinyin' }
    },
    {
      id: 'typing_words',
      name: '单词农夫',
      emoji: '📖',
      description: '第四章全部打通，单词已经种了满星球。',
      condition: { type: 'chapterDone', chapterId: 'words' }
    },
    {
      id: 'typing_ark',
      name: '方舟船长',
      emoji: '🀄',
      description: '第五章全部打通，成语砖块装满了整条船。',
      condition: { type: 'chapterDone', chapterId: 'idiom' }
    },
    {
      id: 'typing_chars',
      name: '修字匠',
      emoji: '🔧',
      description: '第六章全部打通，缺的偏旁都会自己找回来了。',
      condition: { type: 'chapterDone', chapterId: 'chars' }
    },
    {
      id: 'typing_speed',
      name: '节拍手',
      emoji: '⚡',
      description: '第七章全部打通，计时器已经追不上你的手指。',
      condition: { type: 'chapterDone', chapterId: 'speed' }
    },
    {
      id: 'typing_letter',
      name: '写信人',
      emoji: '💌',
      description: '第八章全部打通，打字终于变成了一件能送出去的东西。',
      condition: { type: 'chapterDone', chapterId: 'letter' }
    },
    {
      id: 'typing_ten',
      name: '键盘小芽',
      emoji: '🌱',
      description: '点亮 10 个关卡，打字开始变成习惯。',
      condition: { type: 'stageCount', value: 10 }
    },
    {
      id: 'typing_roam',
      name: '漫游者',
      emoji: '🧭',
      description: '支线五块浮岛都走过了：盲打、出题、零错、读史、写长信。',
      condition: {
        type: 'stageSet',
        stageIds: ['type_side_1', 'type_side_2', 'type_side_3', 'type_side_4', 'type_side_5', 'type_side_6']
      }
    }
  ],
  collectibles: [
    { id: 'typing_frag_keys', name: '键位之石', emoji: '🧱', hint: '第一章最后一关' },
    { id: 'typing_frag_letters', name: '萤火之石', emoji: '✨', hint: '第二章最后一关' },
    { id: 'typing_frag_pinyin', name: '声韵之石', emoji: '🔔', hint: '第三章最后一关' },
    { id: 'typing_frag_words', name: '种子之石', emoji: '🌱', hint: '第四章最后一关' },
    { id: 'typing_frag_idiom', name: '成语之石', emoji: '🧱', hint: '第五章最后一关' },
    { id: 'typing_frag_chars', name: '匠心之石', emoji: '🔧', hint: '第六章最后一关' },
    { id: 'typing_frag_speed', name: '节拍之石', emoji: '⚡', hint: '第七章最后一关' },
    { id: 'typing_frag_letter', name: '星核之石', emoji: '💌', hint: '第八章最后一关' }
  ]
}
