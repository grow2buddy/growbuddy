/// <reference types="vite/client" />
/** Skulpt（MIT）运行时加载器：只在进入 Python 史诗时按需加载，离线可用 */
interface SkulptRuntime {
  configure: (options: Record<string, unknown>) => void
  python3: unknown
  importMainWithBody: (name: string, dumpJS: boolean, body: string, canSuspend: boolean) => unknown
  misceval: {
    asyncToPromise: (fn: () => unknown) => Promise<unknown>
  }
  builtin: { IOError: new (message: string) => unknown }
  builtinFiles?: { files?: Record<string, string> }
}

declare global {
  interface Window {
    Sk?: SkulptRuntime
  }
}

let loader: Promise<SkulptRuntime> | null = null

function loadScript(src: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const script = document.createElement('script')
    script.src = src
    script.async = false
    script.onload = () => resolve()
    script.onerror = () => reject(new Error(`无法加载 ${src}`))
    document.head.appendChild(script)
  })
}

export function loadSkulpt(): Promise<SkulptRuntime> {
  if (window.Sk) return Promise.resolve(window.Sk)
  if (loader) return loader
  const base = import.meta.env.BASE_URL || './'
  loader = loadScript(`${base}skulpt/skulpt.min.js`)
    .then(() => loadScript(`${base}skulpt/skulpt-stdlib.js`))
    .then(() => {
      if (!window.Sk) throw new Error('Skulpt 没有启动')
      return window.Sk
    })
    .catch((error) => {
      loader = null
      throw error
    })
  return loader
}

export function skulptErrorHint(error: unknown): string {
  const raw = String((error as { tp$name?: string })?.tp$name ?? (error as Error)?.name ?? error)
  if (raw.includes('TimeoutError') || raw.includes('execLimit')) {
    return '比特转圈停不下来了：循环需要一个能结束的条件。'
  }
  if (raw.includes('NameError')) return '这个盒子还是空的，先放个东西进去。'
  if (raw.includes('ZeroDivisionError')) return '不能把东西分给 0 个人。'
  if (raw.includes('IndexError')) return '仓库没有这一格，索引超出范围了。'
  if (raw.includes('TypeError')) return '文字和数字要先变成同一种，再放到一起。'
  return '这里卡住了，看看积木顺序，再试一次。'
}
