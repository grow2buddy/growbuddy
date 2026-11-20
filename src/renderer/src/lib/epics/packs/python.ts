import type {
  ChildStage,
  EpicGameSpec,
  EpicPack,
  EpicStage,
  EpicStageWork,
  Subject
} from '@shared/epic'

const UPPER: ChildStage[] = ['upper', 'junior']
const JUNIOR: ChildStage[] = ['junior']

interface StageSeed {
  id: string
  chapterId: string
  title: string
  emoji: string
  summary: string
  task: string
  hints: string[]
  blocks: string[]
  output?: string[]
  match?: 'exact' | 'contains' | 'lastLine'
  vars?: string[]
  input?: { prompt: string; stickers: string[]; maxLength: number; default: string }
  expectedTemplate?: string[]
  toolbox?: string
  symbols?: string[]
  world?: Record<string, number>
  kind?: EpicStage['kind']
  verify?: EpicStage['verify']
  ageBands?: ChildStage[]
  subjects?: Subject[]
  collectibleId?: string
  work?: EpicStageWork
  coPlay?: string
  optional?: boolean
  hidden?: boolean
  unlockAfter?: number
  requires?: string[]
  captureWork?: boolean
}

function codeStage(seed: StageSeed): EpicStage {
  const data: Record<string, unknown> = {
    toolbox: seed.toolbox ?? 'print',
    allowedBlocks: seed.blocks,
    expectedOutput: seed.output ?? [],
    runner: { actor: 'bit', action: 'speak' },
    timeoutMs: 3000
  }
  if (seed.match) data.outputMatch = seed.match
  if (seed.vars) data.vars = seed.vars
  if (seed.input) data.input = seed.input
  if (seed.expectedTemplate) data.expectedTemplate = seed.expectedTemplate
  if (seed.symbols) data.symbols = seed.symbols
  if (seed.world) data.world = seed.world
  if (seed.captureWork) data.captureWork = true

  const game: EpicGameSpec = {
    template: 'codeBlocks',
    skin: 'code',
    taskCard: seed.task,
    hints: seed.hints,
    data,
    win: { type: 'outputMatched' },
    fx: { success: 'rune-light' }
  }

  return {
    id: seed.id,
    chapterId: seed.chapterId,
    title: seed.title,
    emoji: seed.emoji,
    ageBands: seed.ageBands ?? [...UPPER],
    kind: seed.kind ?? 'game',
    verify: seed.verify ?? 'game',
    primarySubject: 'cs',
    subjects: seed.subjects,
    summary: seed.summary,
    collectibleId: seed.collectibleId,
    game,
    work: seed.work,
    coPlay: seed.coPlay,
    optional: seed.optional,
    hidden: seed.hidden,
    unlockAfter: seed.unlockAfter,
    requires: seed.requires
  }
}

const PRINT = [
  '你刚才说的话，就是 print 的功劳。',
  '文字要放进引号里，数字可以直接写。',
  '两行代码从上往下，一行一行执行。'
]

const IF_TASK =
  '先给盒子放进分数，再让条件决定闸门开还是不开。'

const LOOP_TASK = '把动作放进循环的凹槽里，让比特重复做事。'

/**
 * 史诗 06：Python 入门 · 代码魔法师
 * 代码岛九区：打印村 → 变量谷 → 判断岔路 → 循环森林 → 列表仓库 →
 * 函数城堡 → 项目港 → 学科工具箱 → 发布会。
 * 所有知识都藏在拼代码块、看执行动画里，没有填空与选项。
 */
export const pythonPack: EpicPack = {
  id: 'python',
  formatVersion: 2,
  version: '1.0.0',
  title: 'Python 入门 · 代码魔法师',
  subtitle: '在代码岛拼代码块、让比特动起来、打败调试怪兽',
  emoji: '🐍',
  skin: 'code',
  chapters: [
    {
      id: 'print',
      title: '打印村',
      emoji: '🖨️',
      summary: '让比特开口说第一句话。',
      stageIds: ['py_print_1', 'py_print_2', 'py_print_3', 'py_print_4', 'py_opt_bug', 'py_opt_art']
    },
    {
      id: 'var',
      title: '变量谷',
      emoji: '📦',
      summary: '把数字和名字装进盒子。',
      stageIds: ['py_var_1', 'py_var_2', 'py_var_3', 'py_input_1']
    },
    {
      id: 'branch',
      title: '判断岔路',
      emoji: '🔀',
      summary: '路口的条件决定走哪条路。',
      stageIds: ['py_if_1', 'py_if_2', 'py_if_3', 'py_if_4', 'py_opt_calc', 'py_opt_chat', 'py_opt_hidden']
    },
    {
      id: 'loop',
      title: '循环森林',
      emoji: '🌲',
      summary: '用循环把重复的事交出去。',
      stageIds: ['py_for_1', 'py_for_2', 'py_for_3', 'py_for_4', 'py_opt_turtle', 'py_opt_music']
    },
    {
      id: 'list',
      title: '列表仓库',
      emoji: '🏬',
      summary: '编号的仓库，索引从 0 开始。',
      stageIds: [
        'py_list_1',
        'py_list_2',
        'py_list_3',
        'py_list_4',
        'py_dict_1',
        'py_opt_wordcard',
        'py_opt_data',
        'py_opt_map'
      ]
    },
    {
      id: 'func',
      title: '函数城堡',
      emoji: '🏰',
      summary: '把步骤装进函数，随时再叫出来。',
      stageIds: ['py_func_1', 'py_func_2', 'py_func_3', 'py_func_4', 'py_while_1']
    },
    {
      id: 'project',
      title: '项目港',
      emoji: '⚓',
      summary: '港口上做出四个自己的小作品。',
      stageIds: ['py_project_1', 'py_project_2', 'py_project_3', 'py_project_4']
    },
    {
      id: 'toolbox',
      title: '学科工具箱',
      emoji: '🧰',
      summary: '把语文和数学装进同一个工具。',
      stageIds: ['py_fusion_1', 'py_fusion_2']
    },
    {
      id: 'show',
      title: '发布会',
      emoji: '🎤',
      summary: '站在舞台上讲自己的作品。',
      stageIds: ['py_boss_1', 'py_boss_2']
    }
  ],
  stages: [
    /* ------------------------------ 打印村 ------------------------------ */
    codeStage({
      id: 'py_print_1',
      chapterId: 'print',
      title: '和 Python 打招呼',
      emoji: '💬',
      summary: '拼一句 print，让比特开口打招呼。',
      task: '给比特拼一句话，让它开口说「你好，代码岛」。',
      hints: PRINT,
      blocks: ['text_print', 'text'],
      output: ['你好，代码岛'],
      collectibleId: 'py_rune_print',
      coPlay: '问问孩子：电脑怎么知道你想让它说什么？'
    }),
    codeStage({
      id: 'py_print_2',
      chapterId: 'print',
      title: '多行与符号',
      emoji: '✨',
      summary: '让比特说两行话，再把两段文字接起来。',
      task: '先让比特说「第一行」，再说「你好！」。',
      hints: ['放两个「说」积木，代码会从上往下执行。', '引号里的文字可以不一样长。'],
      blocks: ['text_print', 'text', 'text_join'],
      output: ['第一行', '你好！'],
      collectibleId: 'py_rune_quote'
    }),
    codeStage({
      id: 'py_print_3',
      chapterId: 'print',
      title: '数字与文字',
      emoji: '🔢',
      summary: '让比特说数字，也算一道算式。',
      task: '先说数字 3，再说出 3 + 4 的结果。',
      hints: ['数字积木不用引号。', '算式积木会把两个数字算成一个。'],
      blocks: ['text_print', 'math_number', 'math_arithmetic', 'text'],
      output: ['3', '7'],
      collectibleId: 'py_rune_number',
      subjects: ['math']
    }),
    codeStage({
      id: 'py_print_4',
      chapterId: 'print',
      title: '字符路牌',
      emoji: '🪧',
      summary: '用三行 print 拼出一个小三角。',
      task: '用三行「说 拼一行」拼出小小的三角路牌。',
      hints: [
        '第一行前面要有空格，三角才会居中。',
        '每一行都是独立的「说 拼一行」。',
        '把「空格」和「*」拖进「说 拼一行」的方格里，就能拼出缩进。',
        '目标是三行：␣␣* 、␣*** 、*****（␣ 表示空格）。'
      ],
      blocks: ['text_print', 'bit_line', 'text'],
      symbols: [' ', '*'],
      output: ['  *', ' ***', '*****'],
      collectibleId: 'py_rune_layout',
      subjects: ['art']
    }),

    /* ------------------------------ 变量谷 ------------------------------ */
    codeStage({
      id: 'py_var_1',
      chapterId: 'var',
      title: '变量盒子',
      emoji: '📦',
      summary: '把 10 放进叫 score 的盒子里，再让比特说出来。',
      task: '把 10 放进名字叫 score 的盒子，再让比特把它说出来。',
      hints: ['先放「设置盒子」积木，再放「读取盒子」。', '盒子的名字要前后一致。'],
      blocks: ['variables_set', 'variables_get', 'math_number', 'text', 'text_print'],
      vars: ['score'],
      output: ['10'],
      collectibleId: 'py_rune_var'
    }),
    codeStage({
      id: 'py_var_2',
      chapterId: 'var',
      title: '会变的盒子',
      emoji: '🔁',
      summary: '盒子先放 0，再让它自己加 1。',
      task: '让盒子先装 0，再把自己加 1，最后说出盒子里的数。',
      hints: ['「盒子 = 盒子 + 1」就是让它长大一点。', '最后再读取盒子，才会看到新数字。'],
      blocks: ['variables_set', 'variables_get', 'math_number', 'math_arithmetic', 'text_print'],
      vars: ['count'],
      output: ['1'],
      collectibleId: 'py_rune_update',
      subjects: ['math']
    }),
    codeStage({
      id: 'py_var_3',
      chapterId: 'var',
      title: '算术小卖部',
      emoji: '🧮',
      summary: '价格 × 数量，算出小卖部要收多少钱。',
      task: '每样 3 元，买 4 个，算出总价让比特报出来。',
      hints: ['总价 = 价格 × 数量。', '把三个盒子放好，再依次赋值。'],
      blocks: ['math_arithmetic', 'math_number', 'variables_set', 'variables_get', 'text_print'],
      vars: ['price', 'count', 'total'],
      output: ['12'],
      collectibleId: 'py_rune_math',
      subjects: ['math']
    }),
    codeStage({
      id: 'py_input_1',
      chapterId: 'var',
      title: '会问话的比特',
      emoji: '🎈',
      summary: '先问名字，再把名字接在「你好，」后面。',
      task: '让比特先问名字，再把名字接在「你好，」后面说出来。',
      hints: ['input 积木会把孩子的回答装进盒子。', '用拼接积木把「你好，」和名字连起来。'],
      blocks: ['text_prompt_ext', 'variables_set', 'text_join', 'text_print', 'text'],
      vars: ['name'],
      input: {
        prompt: '给比特起个名字吧？',
        stickers: ['小星', '阿码', '比特'],
        maxLength: 12,
        default: '比特的朋友'
      },
      expectedTemplate: ['你好，{input}'],
      collectibleId: 'py_rune_input',
      subjects: ['chinese']
    }),

    /* ------------------------------ 判断岔路 ------------------------------ */
    {
      id: 'py_if_1',
      chapterId: 'branch',
      title: '岔路口',
      emoji: '🚪',
      ageBands: [...UPPER],
      kind: 'game',
      verify: 'game',
      primarySubject: 'cs',
      subjects: ['math'],
      summary: '把「是」和「不是」接到两扇门上，让比特走对路。',
      game: {
        template: 'flowWire',
        skin: 'code',
        taskCard: '分数够 60 才能走大门。把「是」和「不是」接到两扇门上。',
        hints: ['先看条件问的是什么。', '条件成立走亮着的大门，不成立走侧门。'],
        data: {
          nodes: [
            { id: 'start', label: '出发' },
            { id: 'cond', label: '分数 ≥ 60？' },
            { id: 'yes', label: '开大门', emoji: '🚪' },
            { id: 'no', label: '走侧门', emoji: '🚶' }
          ],
          ports: [
            { id: 'cond-yes', node: 'cond', label: '是' },
            { id: 'cond-no', node: 'cond', label: '不是' }
          ],
          wires: [
            ['cond-yes', 'yes'],
            ['cond-no', 'no']
          ],
          codeSnippet: ['if 分数 >= 60:', '    bit.openGate()', 'else:', '    bit.walk("侧门")']
        },
        win: { type: 'flowComplete' },
        fx: { success: 'rune-light' }
      },
      collectibleId: 'py_rune_if',
      coPlay: '和孩子一起想想：还有哪些事要先看条件再做？'
    } as EpicStage,
    codeStage({
      id: 'py_if_2',
      chapterId: 'branch',
      title: '开门的条件',
      emoji: '🔑',
      summary: '让比较积木控制闸门，分数够才开门。',
      task: '把分数放进 75，满 60 就让比特说「大门开了」。',
      hints: ['先用比较积木问一句：分数 ≥ 60？', '把「说」积木放进 if 的凹槽里。'],
      blocks: [
        'variables_set',
        'variables_get',
        'math_number',
        'logic_compare',
        'controls_if',
        'text',
        'text_print'
      ],
      vars: ['score'],
      output: ['大门开了'],
      collectibleId: 'py_rune_compare',
      subjects: ['math']
    }),
    codeStage({
      id: 'py_if_3',
      chapterId: 'branch',
      title: '多岔路口',
      emoji: '🛤️',
      summary: '三档分数走三条路，用 elif 依次判断。',
      task: '分数 75：90 以上说「优秀」，60 以上说「良好」，否则说「加油」。',
      hints: ['一个 if 可以接好几个「否则如果」。', '条件从上往下判断，先满足的先走。'],
      blocks: [
        'variables_set',
        'variables_get',
        'math_number',
        'logic_compare',
        'logic_boolean',
        'controls_if',
        'text',
        'text_print'
      ],
      vars: ['score'],
      output: ['良好'],
      collectibleId: 'py_rune_elif',
      subjects: ['math']
    }),
    codeStage({
      id: 'py_if_4',
      chapterId: 'branch',
      title: '两个条件',
      emoji: '☀️',
      summary: '晴天并且是周末，两个条件都成立才出门。',
      task: '把「晴天」和「周末」都设成成立，再让比特说「可以去公园」。',
      hints: ['「并且」要两边都成立。', '布尔积木可以直接选 True 或 False。'],
      blocks: [
        'variables_set',
        'variables_get',
        'logic_operation',
        'logic_compare',
        'logic_boolean',
        'controls_if',
        'text',
        'text_print'
      ],
      vars: ['sunny', 'weekend'],
      output: ['可以去公园'],
      collectibleId: 'py_rune_logic',
      subjects: ['math']
    }),

    /* ------------------------------ 循环森林 ------------------------------ */
    codeStage({
      id: 'py_for_1',
      chapterId: 'loop',
      title: '刷墙机器人',
      emoji: '🧱',
      summary: '用循环让比特把五面墙一次刷完。',
      task: '把刷墙和走路两个动作都放进循环里，重复 5 次。',
      hints: ['循环缺了口，动作要嵌进凹槽。', '两个动作都要在循环里面。'],
      blocks: [
        'controls_repeat_ext',
        'math_number',
        'text_print',
        'text',
        'bit_paint',
        'bit_walk',
        'controls_whileUntil'
      ],
      output: ['刷好啦', '刷好啦', '刷好啦', '刷好啦', '刷好啦'],
      toolbox: 'for',
      world: { walls: 5 },
      collectibleId: 'py_rune_for'
    }),
    codeStage({
      id: 'py_for_2',
      chapterId: 'loop',
      title: '星星图案',
      emoji: '⭐',
      summary: '用带计数的循环，让比特画出五颗星。',
      task: '用「i 从 1 到 5」的循环，每轮画一颗星并说出 i。',
      hints: ['这个循环自带计数的盒子 i。', '每转一圈，i 会自己长大。'],
      blocks: ['controls_for', 'math_number', 'variables_get', 'text_print', 'bit_draw_star'],
      output: ['1', '2', '3', '4', '5'],
      toolbox: 'for',
      vars: ['i'],
      world: { stars: 5 },
      collectibleId: 'py_rune_pattern',
      subjects: ['art']
    }),
    codeStage({
      id: 'py_for_3',
      chapterId: 'loop',
      title: '格子图案',
      emoji: '▦',
      summary: '两层循环画出 3 × 3 的格子。',
      task: '外层管行、内层管列，把九格都点亮。',
      hints: ['外层 3 次，内层也 3 次。', '内层别忘了走一步，不然会在原地重复。'],
      blocks: ['controls_repeat_ext', 'math_number', 'text_print', 'text', 'bit_paint', 'bit_walk'],
      output: ['格子', '格子', '格子', '格子', '格子', '格子', '格子', '格子', '格子'],
      toolbox: 'for',
      world: { walls: 9 },
      collectibleId: 'py_rune_nesting'
    }),
    codeStage({
      id: 'py_for_4',
      chapterId: 'loop',
      title: '存钱罐',
      emoji: '🐖',
      summary: '用循环把 1 到 10 天存的钱加起来。',
      task: '从第 1 天到第 10 天，每天存当天的天数，最后报出总数。',
      hints: ['存钱罐 total 先设为 0。', '在循环里 total = total + day。'],
      blocks: [
        'controls_for',
        'variables_set',
        'variables_get',
        'math_number',
        'math_arithmetic',
        'text_print'
      ],
      vars: ['total', 'day'],
      output: ['55'],
      toolbox: 'for',
      collectibleId: 'py_rune_sum',
      subjects: ['math']
    }),
    codeStage({
      id: 'py_opt_turtle',
      chapterId: 'loop',
      title: '海龟绘图',
      emoji: '🐢',
      summary: '用循环让比特画三颗星星。',
      task: '用循环让比特画三颗星，并说出第几次。',
      hints: ['计数循环能告诉你现在是第几颗。', '画星和说话都放进循环里。'],
      blocks: ['controls_for', 'math_number', 'variables_get', 'text_print', 'bit_draw_star'],
      output: ['1', '2', '3'],
      toolbox: 'for',
      vars: ['i'],
      collectibleId: 'py_card_turtle',
      optional: true,
      requires: ['py_for_1'],
      subjects: ['art']
    }),
    {
      id: 'py_opt_music',
      chapterId: 'loop',
      title: '代码节拍',
      emoji: '🎵',
      ageBands: [...UPPER],
      kind: 'game',
      verify: 'game',
      primarySubject: 'cs',
      subjects: ['music'],
      summary: '按 do re mi fa sol 的顺序点亮音符。',
      game: {
        template: 'rhythmTap',
        skin: 'code',
        taskCard: '按 do → re → mi → fa → sol 的顺序点亮音符。',
        hints: ['先听一遍节奏，再跟着点。', '点错了从头来，不扣星。'],
        data: {
          sequence: ['do', 're', 'mi', 'fa', 'sol'],
          bpm: 92
        },
        win: { type: 'comboReached', value: 5 },
        fx: { success: 'rune-light' }
      },
      collectibleId: 'py_card_music',
      optional: true,
      requires: ['py_for_2']
    } as EpicStage,

    /* ------------------------------ 列表仓库 ------------------------------ */
    {
      id: 'py_list_1',
      chapterId: 'list',
      title: '编号仓库',
      emoji: '🏬',
      ageBands: [...UPPER],
      kind: 'game',
      verify: 'game',
      primarySubject: 'cs',
      subjects: ['math'],
      summary: '把水果放进 0–4 号箱子，索引从 0 开始。',
      game: {
        template: 'buildMap',
        skin: 'code',
        taskCard: '仓库的箱子从 0 号开始编号。把每个水果放进对应号码的箱子。',
        hints: ['第一个箱子是 0 号，不是 1 号。', '代码里的 fruits[0] 就是第一格。'],
        data: {
          cells: 5,
          slots: [
            { id: 'c1', accept: 'p0', label: '0 号箱 · fruits[0]' },
            { id: 'c2', accept: 'p1', label: '1 号箱 · fruits[1]' },
            { id: 'c3', accept: 'p2', label: '2 号箱 · fruits[2]' },
            { id: 'c4', accept: 'p3', label: '3 号箱 · fruits[3]' },
            { id: 'c5', accept: 'p4', label: '4 号箱 · fruits[4]' }
          ],
          pieces: [
            { id: 'p0', label: '苹果', emoji: '🍎' },
            { id: 'p1', label: '香蕉', emoji: '🍌' },
            { id: 'p2', label: '梨', emoji: '🍐' },
            { id: 'p3', label: '葡萄', emoji: '🍇' },
            { id: 'p4', label: '桃', emoji: '🍑' }
          ]
        },
        win: { type: 'allPlaced' },
        fx: { success: 'rune-light' }
      },
      collectibleId: 'py_rune_list'
    } as EpicStage,
    codeStage({
      id: 'py_list_2',
      chapterId: 'list',
      title: '仓库点名',
      emoji: '📋',
      summary: '用索引取出列表里的第一项和最后一项。',
      task: '把水果列表放进盒子，说出第 0 项、第 2 项和列表长度。',
      hints: ['列表的第 0 项是第一个。', 'len 积木会数一共有几项。'],
      blocks: [
        'variables_set',
        'variables_get',
        'lists_create_with',
        'lists_getIndex',
        'lists_length',
        'text_print',
        'text'
      ],
      vars: ['fruits'],
      output: ['苹果', '梨', '3'],
      toolbox: 'list',
      collectibleId: 'py_rune_index'
    }),
    codeStage({
      id: 'py_list_3',
      chapterId: 'list',
      title: '逐个检查',
      emoji: '🔍',
      summary: '用 for each 把列表里的每一项都说一遍。',
      task: '按顺序把每个水果都说出来。',
      hints: ['for each 每次会从列表拿一项。', '拿到的项放进自己的临时盒子。'],
      blocks: [
        'variables_set',
        'variables_get',
        'lists_create_with',
        'controls_forEach',
        'text_print'
      ],
      vars: ['fruits'],
      output: ['苹果', '香蕉', '梨'],
      toolbox: 'list',
      collectibleId: 'py_rune_each'
    }),
    codeStage({
      id: 'py_list_4',
      chapterId: 'list',
      title: '找最大值',
      emoji: '🏆',
      summary: '循环比较，找出最高分。',
      task: '分数是 [12, 18, 7]。先拿第一项当冠军，再逐个比较。',
      hints: ['先把 best 设为 scores[0]。', '遇到更大的，就把 best 换成它。'],
      blocks: [
        'variables_set',
        'variables_get',
        'lists_create_with',
        'lists_getIndex',
        'controls_forEach',
        'controls_if',
        'logic_compare',
        'math_number',
        'text_print'
      ],
      vars: ['scores', 'best'],
      output: ['18'],
      toolbox: 'list',
      ageBands: [...JUNIOR],
      collectibleId: 'py_rune_max',
      subjects: ['math']
    }),
    {
      id: 'py_dict_1',
      chapterId: 'list',
      title: '单词卡字典',
      emoji: '🗂️',
      ageBands: [...JUNIOR],
      kind: 'game',
      verify: 'game',
      primarySubject: 'cs',
      subjects: ['chinese'],
      summary: '把英文单词和中文意思配成对，认识键和值。',
      game: {
        template: 'matchScene',
        skin: 'code',
        taskCard: '字典里，单词是钥匙，意思是值。把钥匙和值配对。',
        hints: ['apple 是苹果。', '一个钥匙只开一个值。'],
        data: {
          left: [
            { id: 'apple', label: 'apple' },
            { id: 'pear', label: 'pear' },
            { id: 'banana', label: 'banana' }
          ],
          right: [
            { id: 'v-apple', label: '苹果' },
            { id: 'v-pear', label: '梨' },
            { id: 'v-banana', label: '香蕉' }
          ],
          pairs: [
            { left: 'apple', right: 'v-apple' },
            { left: 'pear', right: 'v-pear' },
            { left: 'banana', right: 'v-banana' }
          ],
          codeSnippet: ['card = {"apple": "苹果", "pear": "梨"}']
        },
        win: { type: 'allMatched' },
        fx: { success: 'rune-light' }
      },
      collectibleId: 'py_rune_dict'
    } as EpicStage,
    {
      id: 'py_opt_wordcard',
      chapterId: 'list',
      title: '单词卡',
      emoji: '🎴',
      ageBands: [...JUNIOR],
      kind: 'game',
      verify: 'gameWork',
      primarySubject: 'cs',
      subjects: ['chinese', 'art'],
      summary: '做一张可以翻看的单词卡。',
      game: {
        template: 'puzzleArt',
        skin: 'code',
        taskCard: '把单词卡画出来：写一个单词，配一张小图。',
        hints: ['先选一个你喜欢的单词。', '画上它的意思，再贴一个贴纸。'],
        data: {
          background: 'paper',
          palette: ['#2f6f5f', '#c9a227', '#d97757', '#3b6ea5'],
          stickers: ['🍎', '🍐', '🍌', '✨'],
          minStrokes: 6
        },
        win: { type: 'artSaved' },
        fx: { success: 'rune-light' }
      },
      work: { minImages: 1 },
      collectibleId: 'py_card_word',
      optional: true,
      requires: ['py_dict_1']
    } as EpicStage,
    codeStage({
      id: 'py_opt_data',
      chapterId: 'list',
      title: '数据小侦探',
      emoji: '🕵️',
      summary: '从一组数据里找出最大值。',
      task: '分数是 [12, 18, 7]，用循环比较找出最高分并说出来。',
      hints: ['先让 best 等于第一项。', '比 best 大才替换。'],
      blocks: [
        'variables_set',
        'variables_get',
        'lists_create_with',
        'lists_getIndex',
        'controls_forEach',
        'controls_if',
        'logic_compare',
        'math_number',
        'text_print'
      ],
      vars: ['scores', 'best'],
      output: ['18'],
      toolbox: 'list',
      ageBands: [...JUNIOR],
      collectibleId: 'py_card_data',
      optional: true,
      requires: ['py_list_3'],
      subjects: ['math']
    }),
    {
      id: 'py_opt_hidden',
      chapterId: 'branch',
      title: '代码彩蛋',
      emoji: '🥚',
      ageBands: [...UPPER],
      kind: 'game',
      verify: 'game',
      primarySubject: 'cs',
      summary: '在代码岛上找隐藏符文。',
      game: {
        template: 'findHidden',
        skin: 'code',
        taskCard: '代码岛的角落里藏着两枚符文，点一点把它们找出来。',
        hints: ['注意代码行之间的空隙。', '符文会闪一下。'],
        data: {
          scene: 'code',
          targetCount: 2,
          hotspots: [
            { id: 'h1', label: '隐藏符文', x: 26, y: 34 },
            { id: 'h2', label: '彩蛋符文', x: 72, y: 66 }
          ]
        },
        win: { type: 'allFound' },
        fx: { success: 'rune-light' }
      },
      collectibleId: 'py_secret_rune',
      optional: true,
      hidden: true,
      unlockAfter: 10
    } as EpicStage,
    {
      id: 'py_opt_map',
      chapterId: 'list',
      title: '代码岛寻宝',
      emoji: '🗺️',
      ageBands: [...UPPER],
      kind: 'game',
      verify: 'game',
      primarySubject: 'cs',
      summary: '拿寻宝图找出岛上的三个宝箱。',
      game: {
        template: 'findHidden',
        skin: 'code',
        taskCard: '寻宝图上标了三个宝箱，点一点把它们都打开。',
        hints: ['宝箱藏在代码行旁边。', '三个都找到才算通过。'],
        data: {
          scene: 'code',
          targetCount: 3,
          hotspots: [
            { id: 't1', label: '宝箱', x: 18, y: 28 },
            { id: 't2', label: '宝箱', x: 52, y: 48 },
            { id: 't3', label: '宝箱', x: 80, y: 72 }
          ]
        },
        win: { type: 'allFound' },
        fx: { success: 'rune-light' }
      },
      collectibleId: 'py_treasure_map',
      optional: true,
      hidden: true,
      unlockAfter: 20
    } as EpicStage,
    {
      id: 'py_opt_bug',
      chapterId: 'print',
      title: '调试怪兽',
      emoji: '👾',
      ageBands: [...UPPER],
      kind: 'game',
      verify: 'game',
      primarySubject: 'cs',
      summary: '点出代码里写错的三处，把调试怪兽修好。',
      game: {
        template: 'findHidden',
        skin: 'code',
        taskCard: '调试怪兽的代码里写错了三处，点一点把它们找出来。',
        hints: ['看看哪一行不对劲，点一下行末的闪光。', '引号、缩进和循环，都可能被怪兽动过手脚。'],
        data: {
          scene: 'code',
          targetCount: 3,
          codeLines: [
            'print(“你好，代码岛”)',
            'score = 10',
            '    bit.paint()',
            'for i in range(5):',
            'if score >= 60:',
            '    bit.openGate()'
          ],
          hotspots: [
            { id: 'bug1', label: '拼错的引号', line: 0 },
            { id: 'bug2', label: '多出来的空块', line: 2 },
            { id: 'bug3', label: '少了一块的循环', line: 3 }
          ]
        },
        win: { type: 'allFound' },
        fx: { success: 'rune-light' }
      },
      collectibleId: 'py_card_monster',
      optional: true,
      requires: ['py_print_1']
    } as EpicStage,
    codeStage({
      id: 'py_opt_calc',
      chapterId: 'branch',
      title: '天气小工具',
      emoji: '🌦️',
      summary: '根据天气决定出门带什么。',
      task: '把 rainy 设成成立，如果下雨就说出「带伞」。',
      hints: ['布尔盒子可以直接放 True。', '把「带伞」放进 if 的凹槽。'],
      blocks: [
        'variables_set',
        'variables_get',
        'logic_boolean',
        'logic_compare',
        'controls_if',
        'text',
        'text_print'
      ],
      vars: ['rainy'],
      output: ['带伞'],
      collectibleId: 'py_card_weather',
      optional: true,
      requires: ['py_if_1']
    }),
    codeStage({
      id: 'py_opt_chat',
      chapterId: 'branch',
      title: '问答机器人',
      emoji: '💭',
      summary: '用 if / else 做一句简单对话。',
      task: '把 greeting 设成「你好」，如果它等于「你好」就回答「你好，比特」。',
      hints: ['比较两块文字要用等号。', '条件成立走 if，不成立走 else。'],
      blocks: [
        'variables_set',
        'variables_get',
        'logic_compare',
        'controls_if',
        'text',
        'text_print'
      ],
      vars: ['greeting'],
      output: ['你好，比特'],
      ageBands: [...JUNIOR],
      collectibleId: 'py_card_chat',
      optional: true,
      requires: ['py_if_3'],
      subjects: ['chinese']
    }),
    codeStage({
      id: 'py_opt_art',
      chapterId: 'print',
      title: '字符画',
      emoji: '🎨',
      summary: '用 print 拼一幅字符画。',
      task: '用三行「说 拼一行」拼出一颗小星星。',
      hints: [
        '每一行都是独立的「说 拼一行」。',
        '空格能让图案居中。',
        '把「空格」和「★」拖进「说 拼一行」的方格里。',
        '目标是三行：␣␣★ 、␣★★ 、★★★（␣ 表示空格）。'
      ],
      blocks: ['text_print', 'bit_line', 'text'],
      symbols: [' ', '★'],
      output: ['  ★', ' ★★', '★★★'],
      collectibleId: 'py_card_art',
      optional: true,
      requires: ['py_print_4'],
      subjects: ['art']
    }),

    /* ------------------------------ 函数城堡 ------------------------------ */
    codeStage({
      id: 'py_func_1',
      chapterId: 'func',
      title: '问候机器',
      emoji: '🤖',
      summary: '把问候步骤装进函数，再叫它一次。',
      task: '做一个 greet 函数，带一个 name 参数，调用它说出「你好，代码岛」。',
      hints: ['函数积木要先装参数，再放步骤。', '调用时把名字放进参数槽。'],
      blocks: [
        'procedures_defnoreturn',
        'procedures_callnoreturn',
        'variables_get',
        'text',
        'text_join',
        'text_print'
      ],
      vars: ['name'],
      output: ['你好，代码岛'],
      toolbox: 'func',
      collectibleId: 'py_rune_def',
      coPlay: '一起想想：生活中还有哪些步骤可以装进「函数」？'
    }),
    codeStage({
      id: 'py_func_2',
      chapterId: 'func',
      title: '会还东西的函数',
      emoji: '↩️',
      summary: '函数算出结果，再把结果还回来。',
      task: '做一个 double 函数，把数字变成两倍；分别算出 3 和 5 的两倍。',
      hints: ['函数最后要放「返回」积木。', '调用函数时，把数字放进参数槽。'],
      blocks: [
        'procedures_defreturn',
        'procedures_callreturn',
        'math_number',
        'math_arithmetic',
        'text_print'
      ],
      output: ['6', '10'],
      toolbox: 'func',
      collectibleId: 'py_rune_return',
      subjects: ['math']
    }),
    codeStage({
      id: 'py_func_3',
      chapterId: 'func',
      title: '带参数的机器',
      emoji: '🏷️',
      summary: '两个参数一起做一张标签。',
      task: '做一个 label 函数，接收名字和分数，返回「名字:分数」。',
      hints: [
        '函数可以装两个参数。',
        '拼接积木能把文字和数字连起来。',
        '「符号」工具箱里有冒号，拖进拼接积木，不用自己打。'
      ],
      blocks: [
        'procedures_defreturn',
        'procedures_callreturn',
        'variables_get',
        'text',
        'text_join',
        'math_number',
        'text_print'
      ],
      vars: ['name', 'score'],
      symbols: [':'],
      output: ['比特:90'],
      toolbox: 'func',
      collectibleId: 'py_rune_param'
    }),
    codeStage({
      id: 'py_func_4',
      chapterId: 'func',
      title: '函数的收纳盒',
      emoji: '🧰',
      summary: '函数里的盒子外面看不见。',
      task: '外面 score 是 10，函数里 score 是 5。先调用函数，再在外面说出自己的 score。',
      hints: ['函数里的 score 是另一个盒子。', '函数结束后，外面的 score 还是 10。'],
      blocks: [
        'variables_set',
        'variables_get',
        'math_number',
        'procedures_defnoreturn',
        'procedures_callnoreturn',
        'text_print'
      ],
      vars: ['score'],
      output: ['5', '10'],
      toolbox: 'func',
      ageBands: [...JUNIOR],
      collectibleId: 'py_rune_scope'
    }),
    codeStage({
      id: 'py_while_1',
      chapterId: 'func',
      title: '猜数字',
      emoji: '🎯',
      summary: '循环到猜中为止，条件一变就停下。',
      task: '猜测序列是 [50, 75, 62]，答案是 62。用 while 一直取下一个猜测，猜中时说出来。',
      hints: ['每个猜测用 index 从列表里取。', '猜中后循环条件不再成立，就会停。'],
      blocks: [
        'variables_set',
        'variables_get',
        'math_number',
        'lists_create_with',
        'lists_getIndex',
        'controls_whileUntil',
        'logic_compare',
        'math_arithmetic',
        'text_print',
        'controls_flow_statements',
        'text'
      ],
      vars: ['guesses', 'index', 'guess', 'target'],
      output: ['猜中了！'],
      toolbox: 'while',
      ageBands: [...JUNIOR],
      collectibleId: 'py_rune_while'
    }),

    /* ------------------------------ 项目港 ------------------------------ */
    codeStage({
      id: 'py_project_1',
      chapterId: 'project',
      title: '猜数字小游戏',
      emoji: '🎮',
      summary: '用 while 和 if 做一个会猜数字的小游戏。',
      task: '让比特用 while 反复猜，猜中时说出「猜中了！」。',
      hints: ['每猜一次，范围要变小。', '猜中时要停下来。'],
      blocks: [
        'variables_set',
        'variables_get',
        'math_number',
        'logic_compare',
        'logic_operation',
        'controls_if',
        'controls_whileUntil',
        'text',
        'text_print',
        'math_arithmetic'
      ],
      vars: ['target', 'guess'],
      output: ['猜中了！'],
      match: 'lastLine',
      toolbox: 'project',
      kind: 'project',
      verify: 'gameWork',
      work: { allowCode: true, minImages: 1 },
      captureWork: true,
      collectibleId: 'py_badge_guess',
      coPlay: '你想给这个小游戏加什么新规则？'
    }),
    codeStage({
      id: 'py_project_2',
      chapterId: 'project',
      title: '零花钱计算器',
      emoji: '🧾',
      summary: '把加法装进函数，做一台计算器。',
      task: '做一个 total 函数，接收两个数并返回和；用它算出 3 + 9。',
      hints: ['函数返回结果，再打印出来。', '参数顺序不影响加法。'],
      blocks: [
        'variables_set',
        'variables_get',
        'math_number',
        'math_arithmetic',
        'procedures_defreturn',
        'procedures_callreturn',
        'text_print'
      ],
      vars: ['a', 'b'],
      output: ['12'],
      toolbox: 'project',
      kind: 'project',
      verify: 'gameWork',
      ageBands: [...JUNIOR],
      work: { allowCode: true, minImages: 1 },
      captureWork: true,
      collectibleId: 'py_badge_calc',
      subjects: ['math']
    }),
    codeStage({
      id: 'py_project_3',
      chapterId: 'project',
      title: '成绩报告单',
      emoji: '📊',
      summary: '列表、条件与函数一起生成成绩报告。',
      task: '分数是 [95, 82, 58]。做一个 grade 函数：90 以上 A，60 以上 B，否则 C；依次打印每人的等级。',
      hints: ['函数里用 if / elif / else 分三档。', '用 for each 把每个分数交给函数。'],
      blocks: [
        'variables_set',
        'variables_get',
        'lists_create_with',
        'controls_forEach',
        'controls_if',
        'logic_compare',
        'math_number',
        'text',
        'procedures_defreturn',
        'procedures_callreturn',
        'text_print'
      ],
      vars: ['scores', 'score'],
      output: ['A', 'B', 'C'],
      toolbox: 'project',
      kind: 'project',
      verify: 'gameWork',
      ageBands: [...JUNIOR],
      work: { allowCode: true, minImages: 1 },
      captureWork: true,
      collectibleId: 'py_badge_report',
      subjects: ['math', 'chinese']
    }),
    codeStage({
      id: 'py_project_4',
      chapterId: 'project',
      title: '零花钱账本分析',
      emoji: '📒',
      summary: '用列表和循环给账本做一次结算。',
      task: '账本金额是 [8, 12, 15, 20]，用循环把总额算出来。',
      hints: ['总额先设为 0。', '每读一笔，就加到总额里。'],
      blocks: [
        'variables_set',
        'variables_get',
        'lists_create_with',
        'controls_forEach',
        'math_arithmetic',
        'math_number',
        'text_print'
      ],
      vars: ['prices', 'total', 'price'],
      output: ['55'],
      toolbox: 'project',
      kind: 'project',
      verify: 'gameWork',
      work: { allowCode: true, minImages: 1 },
      captureWork: true,
      collectibleId: 'py_badge_ledger',
      subjects: ['math', 'social']
    }),

    /* ------------------------------ 学科工具箱 ------------------------------ */
    codeStage({
      id: 'py_fusion_1',
      chapterId: 'toolbox',
      title: '诗词字数统计器',
      emoji: '📏',
      summary: '用循环和 len 统计每句诗的字数。',
      task: '把四句诗放进列表，用 for each 和 len 说出每句的字数。',
      hints: ['len 会数一句话有几个字。', '标点也算一个字，先原样放着。'],
      blocks: [
        'variables_set',
        'variables_get',
        'lists_create_with',
        'lists_length',
        'controls_forEach',
        'controls_if',
        'logic_compare',
        'text_print'
      ],
      vars: ['lines', 'line'],
      output: ['4', '5', '5', '5'],
      toolbox: 'project',
      kind: 'fusion',
      subjects: ['math', 'chinese'],
      collectibleId: 'py_part_stats',
      coPlay: '让孩子当产品经理：这个统计器还能加点什么？'
    }),
    {
      id: 'py_fusion_2',
      chapterId: 'toolbox',
      title: '小工具发布',
      emoji: '🖼️',
      ageBands: [...UPPER],
      kind: 'fusion',
      verify: 'gameWork',
      primarySubject: 'cs',
      subjects: ['math', 'chinese', 'art'],
      summary: '给统计器做一张发布海报。',
      game: {
        template: 'puzzleArt',
        skin: 'code',
        taskCard: '给「诗词字数统计器」做一张发布海报：写上名字，画上图标。',
        hints: ['先画一个大大的工具图标。', '再写上工具的名字和一句话说明。'],
        data: {
          background: 'paper',
          palette: ['#2f6f5f', '#c9a227', '#d97757', '#3b6ea5', '#3b3227'],
          stickers: ['🛠️', '📊', '📝', '✨', '🔍'],
          minStrokes: 8
        },
        win: { type: 'artSaved' },
        fx: { success: 'rune-light' }
      },
      work: { minImages: 1 },
      collectibleId: 'py_part_publish'
    } as EpicStage,

    /* ------------------------------ 发布会 ------------------------------ */
    {
      id: 'py_boss_1',
      chapterId: 'show',
      title: '作品演示',
      emoji: '🎤',
      ageBands: [...UPPER],
      kind: 'boss',
      verify: 'gameWork',
      primarySubject: 'cs',
      subjects: ['chinese'],
      summary: '先在港口彩排一遍，再拍一张作品展示照。',
      game: {
        template: 'story',
        skin: 'code',
        taskCard: '跟着比特走一遍发布会彩排，看完后拍一张你的作品展示照。',
        hints: ['先想好第一句话。', '把作品放在镜头中间。'],
        data: {
          scenes: [
            {
              scene: '港口彩排',
              lines: [
                { speaker: '比特', text: '发布会要开始啦！先说说你的作品叫什么名字。', pose: 'wave' },
                { speaker: '小括号', text: '别忘了告诉大家：它是做什么的。', pose: 'point' }
              ]
            },
            {
              scene: '上台演示',
              lines: [
                { speaker: '比特', text: '按下运行，让大家看看它真的能动起来。', pose: 'wave' },
                { speaker: '小括号', text: '如果它卡住了，就说一说你修过什么 bug。', pose: 'think' }
              ]
            },
            {
              scene: '收尾',
              lines: [{ speaker: '比特', text: '最后说一句：我还想给它加什么新功能？', pose: 'wave' }]
            }
          ]
        },
        win: { type: 'storySeen' },
        fx: { success: 'rune-light' }
      },
      work: { allowCode: true, minImages: 1 },
      collectibleId: 'py_pass_demo',
      coPlay: '当孩子的小观众，听完后问一个好奇的问题。'
    } as EpicStage,
    {
      id: 'py_boss_2',
      chapterId: 'show',
      title: '代码岛发布会',
      emoji: '🏆',
      ageBands: [...UPPER],
      kind: 'boss',
      verify: 'gameWork',
      primarySubject: 'cs',
      subjects: ['chinese', 'social'],
      summary: '把作品集讲给大家听，领取代码魔法师徽章。',
      game: {
        template: 'story',
        skin: 'code',
        taskCard: '把四件作品排成一排，讲一讲你最喜欢哪一件，再拍一张全家福。',
        hints: ['从第一件作品讲到最后一件。', '可以说说自己最得意的一次修改。'],
        data: {
          scenes: [
            {
              scene: '作品墙',
              lines: [
                { speaker: '比特', text: '四件作品都上墙啦！它们是你一路走来的脚印。', pose: 'wave' },
                { speaker: '小括号', text: '挑一件最喜欢的，说说为什么。', pose: 'point' }
              ]
            },
            {
              scene: '证书升起',
              lines: [
                { speaker: '比特', text: '代码魔法师的徽章，现在属于你。', pose: 'wave' },
                { speaker: '调试怪兽', text: '谢谢你把我修好，我要变成卡片住进收集册啦。', pose: 'wave' }
              ]
            }
          ]
        },
        win: { type: 'storySeen' },
        fx: { success: 'rune-light' }
      },
      work: { allowCode: true, minImages: 1 },
      collectibleId: 'py_badge_mage',
      coPlay: '和孩子一起回顾：从第一关到现在，最大的变化是什么？'
    } as EpicStage
  ],
  titles: [
    {
      id: 'py_title_apprentice',
      name: '代码学徒',
      emoji: '🌱',
      description: '完成 3 关，代码岛的灯开始亮起。',
      condition: { type: 'stageCount', value: 3 }
    },
    {
      id: 'py_title_resident',
      name: '代码岛居民',
      emoji: '🏝️',
      description: '完成 17 关，成为代码岛的正式居民。',
      condition: { type: 'stageCount', value: 17 }
    },
    {
      id: 'py_title_looper',
      name: '循环探索者',
      emoji: '🔁',
      description: '走完循环森林。',
      condition: { type: 'chapterDone', chapterId: 'loop' }
    },
    {
      id: 'py_title_func',
      name: '函数工匠',
      emoji: '🛠️',
      description: '走完函数城堡。',
      condition: { type: 'chapterDone', chapterId: 'func' }
    },
    {
      id: 'py_title_project',
      name: '项目主理人',
      emoji: '⚓',
      description: '走完项目港，做出四件作品。',
      condition: { type: 'chapterDone', chapterId: 'project' }
    },
    {
      id: 'py_title_maker',
      name: '工具制造者',
      emoji: '🧰',
      description: '完成学科工具箱融合章。',
      condition: { type: 'fusionDone' }
    },
    {
      id: 'py_title_mage',
      name: '代码魔法师',
      emoji: '🪄',
      description: '完成整首 Python 史诗。',
      condition: { type: 'epicDone' }
    }
  ],
  license: '原创内容；积木编辑器 Blockly（Apache-2.0）、Python 运行时 Skulpt（MIT）',
  sources: [
    { name: 'Blockly', license: 'Apache-2.0', url: 'https://github.com/google/blockly' },
    { name: 'Skulpt', license: 'MIT', url: 'https://github.com/skulpt/skulpt' }
  ],
  badge: { id: 'py_badge_mage', name: '代码魔法师', emoji: '🪄' }
}
