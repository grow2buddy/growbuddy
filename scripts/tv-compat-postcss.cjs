/**
 * 电视端 CSS 兼容护栏（目标：小米电视 Android 9 自带的 System WebView 66 / Chrome 66）
 *
 * Chrome 66（2018-04）不支持 flex 容器的 `gap`（Chrome 84 才有），也不支持
 * `aspect-ratio`、`:is()/:where()`、`inset`、`clamp()/min()/max()`。这些特性在旧内核里
 * 是被静默丢弃的——不报错，只是间距消失，于是出现"元素堆在一起"的观感。
 *
 * 这里只做检查，不做自动改写：试过把 flex `gap` 统一换成子元素 margin，
 * 结果等宽卡片行会超出容器（子元素 margin 挤占 100% 宽度），比原来更糟。
 * 正确做法是按容器类型改写（纵向列表 → grid 行流；等宽横向 → grid 列流），
 * 属于需要看具体结构的活，所以留人工判断，这里只把问题点报出来。
 */
const HARD_PROPS = [
  ['aspect-ratio', 'Chrome 88 才有，请用 padding-top 撑比例'],
  [':is(', 'Chrome 88 才有，请展开选择器'],
  [':where(', 'Chrome 88 才有，请展开选择器'],
  ['clamp(', 'Chrome 79 才有，请用固定 vmin 值'],
  ['inset:', 'Chrome 87 才有，请写 top/right/bottom/left']
]

function isFlex(rule) {
  let flex = false
  rule.walkDecls('display', (decl) => {
    if (decl.value.includes('flex')) flex = true
  })
  return flex
}

module.exports = function tvCompat() {
  return {
    postcssPlugin: 'growbuddy-tv-compat',
    OnceExit(root, { result }) {
      const soft = []
      const hard = []

      root.walkRules((rule) => {
        if (isFlex(rule)) {
          rule.walkDecls(/^(gap|row-gap|column-gap)$/, (decl) => {
            soft.push(`${decl.source.start.line}  ${rule.selector} → ${decl.prop}: ${decl.value}`)
          })
        }
        if (rule.selector && /:(is|where)\(/.test(rule.selector)) {
          hard.push(`${rule.source.start.line} 选择器用了 :is()/:where()（Chrome 88 才有）`)
        }
      })

      root.walkDecls((decl) => {
        const hay = `${decl.prop}:${decl.value}`
        for (const [needle, hint] of HARD_PROPS) {
          if (hay.includes(needle)) {
            hard.push(`${decl.source.start.line} ${decl.prop}: ${decl.value} —— ${hint}`)
          }
        }
      })

      if (hard.length) {
        throw new Error(`电视端 CSS 有 ${hard.length} 处 Chrome 66 直接失效的写法：\n  ` + hard.join('\n  '))
      }
      if (soft.length) {
        console.warn(
          `\n[tv-compat] 有 ${soft.length} 处 flex 容器仍在使用 gap，在电视（Chrome 66）上间距会消失：\n  ` +
            soft.map((s) => s.replace(/^/, '  ')).join('\n')
        )
      }
      void result
    }
  }
}

module.exports.postcss = true