import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { WorkImage } from '@shared/types'
import { prepareImage, persistWorkImage } from '../../lib/image'
import { diagnoseOutput, outputMatches } from '../../lib/epics/codeOutput'
import { loadSkulpt, skulptErrorHint } from '../../lib/skulpt'
import { playEpicPlaceSound, playEpicRetrySound, playEpicSuccessSound } from '../../lib/sound'
import type { EpicGameProps } from './games'

const BIT_BLOCKS = [
  {
    type: 'bit_say',
    message0: '让比特说 %1',
    args0: [{ type: 'input_value', name: 'TEXT' }],
    previousStatement: null,
    nextStatement: null,
    colour: 160,
    tooltip: '比特会说出这句话'
  },
  {
    type: 'bit_walk',
    message0: '向前走 %1 步',
    args0: [{ type: 'input_value', name: 'STEPS', check: 'Number' }],
    previousStatement: null,
    nextStatement: null,
    colour: 160,
    tooltip: '比特向前走'
  },
  {
    type: 'bit_paint',
    message0: '刷一面墙',
    previousStatement: null,
    nextStatement: null,
    colour: 160,
    tooltip: '刷亮一面墙'
  },
  {
    type: 'bit_draw_star',
    message0: '画 %1 颗星',
    args0: [{ type: 'input_value', name: 'COUNT', check: 'Number' }],
    previousStatement: null,
    nextStatement: null,
    colour: 160,
    tooltip: '画星星'
  },
  {
    type: 'bit_line',
    message0: '说 拼一行\n%1 %2 %3 %4 %5',
    args0: [
      { type: 'input_value', name: 'PART1', check: 'String' },
      { type: 'input_value', name: 'PART2', check: 'String' },
      { type: 'input_value', name: 'PART3', check: 'String' },
      { type: 'input_value', name: 'PART4', check: 'String' },
      { type: 'input_value', name: 'PART5', check: 'String' }
    ],
    previousStatement: null,
    nextStatement: null,
    colour: 160,
    tooltip: '把空格和符号放进方格里，拼成一行再说出来'
  },
  {
    type: 'bit_open_gate',
    message0: '打开大门',
    previousStatement: null,
    nextStatement: null,
    colour: 160,
    tooltip: '打开大门'
  }
]

const SYMBOLS: { type: string; label: string; value: string }[] = [
  { type: 'text_symbol_space', label: '空格', value: ' ' },
  { type: 'text_symbol_star', label: '*', value: '*' },
  { type: 'text_symbol_star_solid', label: '★', value: '★' },
  { type: 'text_symbol_star_hollow', label: '☆', value: '☆' },
  { type: 'text_symbol_plus', label: '+', value: '+' },
  { type: 'text_symbol_minus', label: '-', value: '-' },
  { type: 'text_symbol_equal', label: '=', value: '=' },
  { type: 'text_symbol_hash', label: '#', value: '#' },
  { type: 'text_symbol_bang', label: '!', value: '!' },
  { type: 'text_symbol_colon', label: ':', value: ':' }
]

const SYMBOL_BY_VALUE = new Map(SYMBOLS.map((symbol) => [symbol.value, symbol]))

const SYMBOL_BLOCKS = SYMBOLS.map((symbol) => ({
  type: symbol.type,
  message0: symbol.value === ' ' ? '「空格」' : `「${symbol.label}」`,
  output: 'String',
  colour: 45,
  tooltip: symbol.value === ' ' ? '一个空格，可以把图案推到中间' : `文字符号 ${symbol.label}`
}))

function registerBitBlocks(Blockly: any, pythonGenerator: any, Order: any) {
  if (!Blockly.Blocks['bit_say']) {
    Blockly.common.defineBlocksWithJsonArray(BIT_BLOCKS)
  }
  if (!Blockly.Blocks['text_symbol_star']) {
    Blockly.common.defineBlocksWithJsonArray(SYMBOL_BLOCKS)
  }
  for (const symbol of SYMBOLS) {
    pythonGenerator.forBlock[symbol.type] = () => [JSON.stringify(symbol.value), Order.ATOMIC]
  }
  pythonGenerator.forBlock['bit_say'] = (block: any, gen: any) => {
    const value = gen.valueToCode(block, 'TEXT', Order.NONE) || "''"
    return `bit.say(${value})\n`
  }
  pythonGenerator.forBlock['bit_walk'] = (block: any, gen: any) => {
    const value = gen.valueToCode(block, 'STEPS', Order.NONE) || '1'
    return `bit.walk(${value})\n`
  }
  pythonGenerator.forBlock['bit_line'] = (block: any, gen: any) => {
    const parts: string[] = []
    for (let index = 1; index <= 5; index += 1) {
      const code = gen.valueToCode(block, `PART${index}`, Order.NONE)
      if (code) parts.push(code)
    }
    return `print("".join([${parts.join(', ')}]))\n`
  }
  pythonGenerator.forBlock['bit_paint'] = () => 'bit.paint()\n'
  pythonGenerator.forBlock['bit_draw_star'] = (block: any, gen: any) => {
    const value = gen.valueToCode(block, 'COUNT', Order.NONE) || '1'
    return `bit.drawStar(${value})\n`
  }
  pythonGenerator.forBlock['bit_open_gate'] = () => 'bit.openGate()\n'
}

const PREAMBLE = `def bit_act(kind, value):
    print("@@BIT@@" + kind + ":" + str(value))

class BitRunner:
    def say(self, text):
        bit_act("say", text)
    def walk(self, steps):
        bit_act("walk", steps)
    def paint(self):
        bit_act("paint", 1)
    def drawStar(self, count):
        bit_act("star", count)
    def openGate(self):
        bit_act("gate", 1)

bit = BitRunner()
`

const GROUPS: { name: string; colour: string; types: string[] }[] = [
  { name: '说话', colour: '#2f6f5f', types: ['bit_line', 'text_print', 'text', 'text_join', 'text_prompt_ext'] },
  { name: '数字', colour: '#3b6ea5', types: ['math_number', 'math_arithmetic'] },
  {
    name: '判断',
    colour: '#b08a1e',
    types: ['logic_compare', 'logic_operation', 'logic_boolean', 'controls_if']
  },
  {
    name: '循环',
    colour: '#d97757',
    types: [
      'controls_repeat_ext',
      'controls_for',
      'controls_forEach',
      'controls_whileUntil',
      'controls_flow_statements'
    ]
  },
  {
    name: '列表',
    colour: '#7a5cc2',
    types: ['lists_create_with', 'lists_getIndex', 'lists_length']
  },
  {
    name: '比特动作',
    colour: '#b5527a',
    types: ['bit_say', 'bit_walk', 'bit_paint', 'bit_draw_star', 'bit_open_gate']
  }
]

function defaultXml(type: string): string {
  switch (type) {
    case 'text':
      return '<field name="TEXT">你好</field>'
    case 'math_number':
      return '<field name="NUM">1</field>'
    case 'logic_boolean':
      return '<field name="BOOL">TRUE</field>'
    case 'controls_repeat_ext':
      return '<value name="TIMES"><shadow type="math_number"><field name="NUM">5</field></shadow></value>'
    case 'controls_for':
      return (
        '<value name="FROM"><shadow type="math_number"><field name="NUM">1</field></shadow></value>' +
        '<value name="TO"><shadow type="math_number"><field name="NUM">5</field></shadow></value>' +
        '<value name="BY"><shadow type="math_number"><field name="NUM">1</field></shadow></value>'
      )
    case 'lists_create_with':
      return '<mutation items="3"></mutation>'
    default:
      return ''
  }
}

function buildToolbox(allowed: string[], symbols: string[]): string {
  const categories: string[] = []
  const symbolTypes = symbols
    .map((value) => SYMBOL_BY_VALUE.get(value)?.type)
    .filter((type): type is string => Boolean(type))
  if (symbolTypes.length > 0) {
    const blocks = symbolTypes.map((type) => `<block type="${type}"></block>`).join('')
    categories.push(`<category name="符号" colour="#c9a227">${blocks}</category>`)
  }
  for (const group of GROUPS) {
    const types = group.types.filter((type) => allowed.includes(type))
    if (types.length === 0) continue
    const blocks = types
      .map((type) => `<block type="${type}">${defaultXml(type)}</block>`)
      .join('')
    categories.push(`<category name="${group.name}" colour="${group.colour}">${blocks}</category>`)
  }
  if (allowed.some((type) => type.startsWith('variables_'))) {
    categories.push('<category name="盒子" colour="#8c6d3f" custom="VARIABLE"></category>')
  }
  if (allowed.some((type) => type.startsWith('procedures_'))) {
    categories.push('<category name="函数" colour="#5a7d9a" custom="PROCEDURE"></category>')
  }
  return `<xml>${categories.join('')}</xml>`
}

interface StageAction {
  kind: string
  value: number
}

function parseActions(raw: string): { output: string[]; actions: StageAction[] } {
  const lines = raw.split('\n')
  if (lines.length > 0 && lines[lines.length - 1] === '') lines.pop()
  const output: string[] = []
  const actions: StageAction[] = []
  for (const line of lines) {
    if (line.startsWith('@@BIT@@')) {
      const [kind, value] = line.slice(7).split(':')
      actions.push({ kind, value: Number(value) || 1 })
    } else {
      output.push(line)
    }
  }
  return { output, actions }
}

function drawWorkImage(title: string, code: string, output: string[]): Promise<WorkImage | null> {
  return new Promise((resolve) => {
    const canvas = document.createElement('canvas')
    canvas.width = 960
    canvas.height = 600
    const context = canvas.getContext('2d')
    if (!context) {
      resolve(null)
      return
    }
    context.fillStyle = '#f6efdf'
    context.fillRect(0, 0, 960, 600)
    context.fillStyle = '#2f6f5f'
    context.fillRect(0, 0, 960, 76)
    context.fillStyle = '#fffdf7'
    context.font = 'bold 30px "Microsoft YaHei", sans-serif'
    context.fillText(title, 36, 50)
    context.font = '18px "Cascadia Code", Consolas, monospace'
    context.fillStyle = '#3b3227'
    const codeLines = code.split('\n').slice(0, 20)
    codeLines.forEach((line, index) => {
      context.fillText(line.length > 60 ? `${line.slice(0, 60)}…` : line, 36, 122 + index * 24)
    })
    context.fillStyle = '#e7f0e8'
    context.fillRect(36, 470, 888, 96)
    context.fillStyle = '#2f6f5f'
    context.font = 'bold 18px "Microsoft YaHei", sans-serif'
    context.fillText('运行结果', 52, 500)
    context.font = '18px "Cascadia Code", Consolas, monospace'
    context.fillStyle = '#3b3227'
    context.fillText(output.slice(0, 3).join('   ·   ').slice(0, 70), 52, 534)
    canvas.toBlob(async (blob) => {
      if (!blob) {
        resolve(null)
        return
      }
      try {
        const prepared = await prepareImage(blob)
        resolve(await persistWorkImage(prepared))
      } catch {
        resolve(null)
      }
    }, 'image/png')
  })
}

export function CodeBlocksGame({ spec, onWin, onProgress, onWork, onCode }: EpicGameProps) {
  const hostRef = useRef<HTMLDivElement | null>(null)
  const workspaceRef = useRef<any>(null)
  const BlocklyRef = useRef<any>(null)
  const generatorRef = useRef<any>(null)
  const [ready, setReady] = useState(false)
  const [loadError, setLoadError] = useState('')
  const [code, setCode] = useState('')
  const [output, setOutput] = useState<string[]>([])
  const [actions, setActions] = useState<StageAction[]>([])
  const [running, setRunning] = useState(false)
  const [failed, setFailed] = useState(0)
  const [message, setMessage] = useState('')
  const [toast, setToast] = useState('')
  const fired = useRef(false)

  const allowed = useMemo(
    () => (Array.isArray(spec.data.allowedBlocks) ? (spec.data.allowedBlocks as string[]) : []),
    [spec.data.allowedBlocks]
  )
  const vars = useMemo(
    () => (Array.isArray(spec.data.vars) ? (spec.data.vars as string[]) : []),
    [spec.data.vars]
  )
  const symbols = useMemo(
    () => (Array.isArray(spec.data.symbols) ? (spec.data.symbols as string[]) : []),
    [spec.data.symbols]
  )
  const world = (spec.data.world ?? {}) as { walls?: number; stars?: number }
  const captured = useRef(false)
  const progressRef = useRef(onProgress)
  progressRef.current = onProgress

  useEffect(() => {
    progressRef.current?.(0, 1)
  }, [])

  useEffect(() => {
    let disposed = false
    async function boot() {
      try {
        const Blockly: any = await import('blockly/core')
        await import('blockly/blocks')
        const python: any = await import('blockly/python')
        const zh: any = await import('blockly/msg/zh-hans')
        if (disposed || !hostRef.current) return
        Blockly.setLocale(zh.default ?? zh)
        registerBitBlocks(Blockly, python.pythonGenerator, python.Order)
        BlocklyRef.current = Blockly
        generatorRef.current = python.pythonGenerator
        const workspace = Blockly.inject(hostRef.current, {
          toolbox: buildToolbox(allowed, symbols),
          renderer: 'zelos',
          grid: { spacing: 20, length: 3, colour: '#d8cdb6', snap: true },
          zoom: { controls: false, wheel: true, startScale: 0.8, maxScale: 1.4, minScale: 0.5 },
          trashcan: false,
          sounds: false,
          move: { scrollbars: true, drag: true, wheel: true }
        })
        workspaceRef.current = workspace
        for (const name of vars) {
          if (typeof workspace.createVariable === 'function') workspace.createVariable(name)
          else workspace.getVariableMap().createVariable(name)
        }
        const refresh = () => setCode(python.pythonGenerator.workspaceToCode(workspace).trim())
        workspace.addChangeListener((event: any) => {
          if (event.isUiEvent) return
          refresh()
        })
        refresh()
        setReady(true)
        window.setTimeout(() => Blockly.svgResize(workspace), 60)
      } catch (error) {
        console.error('[epic-code] Blockly 初始化失败', error)
        if (!disposed) setLoadError('代码工具还没通电，退出重进一次就好。')
      }
    }
    void boot()
    const onResize = () => {
      if (workspaceRef.current && BlocklyRef.current) BlocklyRef.current.svgResize(workspaceRef.current)
    }
    window.addEventListener('resize', onResize)
    return () => {
      disposed = true
      window.removeEventListener('resize', onResize)
      workspaceRef.current?.dispose()
      workspaceRef.current = null
    }
  }, [allowed, vars, symbols])

  useEffect(() => {
    if (actions.length === 0) return
    const last = actions[actions.length - 1]
    if (last.kind === 'say') {
      setToast(String(last.value))
      const timer = window.setTimeout(() => setToast(''), 1200)
      return () => window.clearTimeout(timer)
    }
    return undefined
  }, [actions])

  const animate = useCallback((all: StageAction[]) => {
    setActions([])
    all.forEach((action, index) => {
      window.setTimeout(() => {
        setActions((current) => [...current, action])
        if (action.kind === 'paint' || action.kind === 'star' || action.kind === 'gate') {
          playEpicPlaceSound()
        }
      }, index * 260)
    })
  }, [])

  async function run() {
    const workspace = workspaceRef.current
    const generator = generatorRef.current
    if (!workspace || !generator || running) return
    const clean = generator.workspaceToCode(workspace).trim()
    if (!clean) {
      playEpicRetrySound()
      setMessage('先拖一块积木进工作区，再点运行。')
      return
    }
    setRunning(true)
    setMessage('')
    setOutput([])
    setActions([])
    try {
      const Sk = await loadSkulpt()
      let raw = ''
      const inputConfig = (spec.data.input ?? {}) as {
        default?: string
        maxLength?: number
      }
      const inputValue = String(inputConfig.default ?? '比特的朋友')
      Sk.configure({
        output: (text: string) => {
          raw += text
        },
        read: (name: string) => {
          const file = Sk.builtinFiles?.files?.[name]
          if (file !== undefined) return file
          throw new Sk.builtin.IOError(`不能读取文件 ${name}`)
        },
        __future__: Sk.python3,
        execLimit: Number(spec.data.timeoutMs ?? 3000),
        inputfun: () => Promise.resolve(inputValue),
        inputfunTakesPrompt: true
      })
      await Sk.misceval.asyncToPromise(() =>
        Sk.importMainWithBody('<stdin>', false, `${PREAMBLE}${clean}\n`, true)
      )
      const parsed = parseActions(raw)
      const expected = (Array.isArray(spec.data.expectedOutput)
        ? (spec.data.expectedOutput as string[])
        : []
      ).map((line) => line.replace('{input}', inputValue))
      const template = Array.isArray(spec.data.expectedTemplate)
        ? (spec.data.expectedTemplate as string[]).map((line) => line.replace('{input}', inputValue))
        : []
      const target = template.length > 0 ? template : expected
      const mode = String(spec.data.outputMatch ?? 'exact')
      setOutput(parsed.output)
      animate(parsed.actions)
      if (outputMatches(parsed.output, target, mode)) {
        onProgress?.(1, 1)
        onCode?.(clean)
        if (spec.data.captureWork === true && !captured.current) {
          captured.current = true
          const image = await drawWorkImage('我的代码作品', clean, parsed.output)
          if (image) onWork?.(image)
        }
        if (!fired.current) {
          fired.current = true
          playEpicSuccessSound()
          onWin({ lines: parsed.output.length, actions: parsed.actions.length })
        }
      } else {
        setFailed((current) => current + 1)
        playEpicRetrySound()
        const reason = mode === 'exact' ? diagnoseOutput(target, parsed.output, symbols.length > 0) : ''
        setMessage(
          reason
            ? `比特跑完啦，${reason}再试一次吧。`
            : '比特跑完啦，但结果还差一点点。看看代码面板，再试一次。'
        )
      }
    } catch (error) {
      setFailed((current) => current + 1)
      playEpicRetrySound()
      setMessage(skulptErrorHint(error))
    } finally {
      setRunning(false)
    }
  }

  function clearWorkspace() {
    workspaceRef.current?.clear()
    setCode('')
    setOutput([])
    setActions([])
    setMessage('')
    onProgress?.(0, 1)
  }

  const hint = failed > 0 && spec.hints.length > 0
    ? spec.hints[Math.min(failed - 1, spec.hints.length - 1)]
    : ''

  if (loadError) {
    return (
      <div className="game game-code">
        <div className="code-error" data-testid="code-error">
          <span aria-hidden="true">🔌</span>
          <p>{loadError}</p>
        </div>
      </div>
    )
  }

  return (
    <div className="game game-code">
      <div className="code-toolbar">
        <button type="button" className="btn primary small" onClick={run} disabled={!ready || running}>
          {running ? '比特在跑…' : '▶ 运行'}
        </button>
        <button type="button" className="btn ghost small" onClick={clearWorkspace} disabled={!ready}>
          清空
        </button>
        <span className="code-tip">拖动积木拼程序，右边会同步变成 Python。</span>
      </div>
      <div className="code-body">
        <div className="code-workspace" ref={hostRef} data-testid="code-workspace" />
        <aside className="code-side">
          <div className="code-preview-head">Python 代码</div>
          <pre className="code-preview" data-testid="code-preview">
            {code || '# 拖入积木，这里会出现 Python 代码'}
          </pre>
          <div className="code-stage" aria-live="polite">
            <div className="code-bit">
              <span className="code-bit-emoji" aria-hidden="true">
                🤖
              </span>
              {toast ? <span className="code-bubble">{toast}</span> : null}
            </div>
            {world.walls ? (
              <div className="code-walls" aria-label="墙面进度">
                {Array.from({ length: world.walls }, (_, index) => (
                  <span
                    key={index}
                    className={`code-wall${actions.filter((a) => a.kind === 'paint').length > index ? ' is-lit' : ''}`}
                  />
                ))}
              </div>
            ) : null}
            {world.stars ? (
              <div className="code-stars" aria-label="星星进度">
                {Array.from({ length: world.stars }, (_, index) => (
                  <span key={index} className={actions.filter((a) => a.kind === 'star').length > index ? 'is-lit' : ''}>
                    ⭐
                  </span>
                ))}
              </div>
            ) : null}
          </div>
          <div className="code-output" data-testid="code-output">
            <strong>运行结果</strong>
            {output.length > 0 ? (
              output.map((line, index) => <span key={`${line}-${index}`}>{line || ' '}</span>)
            ) : (
              <em>还没有结果</em>
            )}
          </div>
        </aside>
      </div>
      {message ? <p className="code-message" data-testid="code-message">{message}</p> : null}
      {hint ? <p className="code-message is-hint">💡 {hint}</p> : null}
    </div>
  )
}
