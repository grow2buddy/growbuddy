// 生成固件用的中文点阵字体（GB2312 一级字 3755 个 + ASCII）
// 依赖：devDependencies 里的 lv_font_conv
// 用法：node hardware/tools/gen-cjk-font.cjs [输出目录]
// 默认输出到已归档的 v1 固件（gb-rlcd）源码目录——那个工程已冻结；
// 当前 v2（gb-terminal）的字体已经是从这里生成后落进 components/gb_terminal/fonts 的。
const { execFileSync } = require('node:child_process')
const fs = require('node:fs')
const path = require('node:path')

const OUT_DIR = process.argv[2]
  ? path.resolve(process.argv[2])
  : path.join(__dirname, '..', 'archive', 'v1-firmware', 'gb-rlcd', 'src')
const FONT = 'C:\\Windows\\Fonts\\simhei.ttf'
const SIZES = [16, 20]

// GB2312 一级汉字：区 0xB0-0xD7，位 0xA1-0xFE
function gb2312Level1() {
  const decoder = new TextDecoder('gbk')
  const chars = []
  for (let hi = 0xb0; hi <= 0xd7; hi++) {
    for (let lo = 0xa1; lo <= 0xfe; lo++) {
      const ch = decoder.decode(Uint8Array.from([hi, lo]))
      if (ch.length === 1 && ch !== '\ufffd') chars.push(ch)
    }
  }
  return chars
}

// ASCII 可见字符（含空格）+ 常用中文标点 + 界面里会出现的符号
const extra = '！？，。、；：“”‘’（）《》—…·％＋－＝／\\|<>[]{}#*&@~^_`$' + "'" + '"'
const ascii = Array.from({ length: 0x7f - 0x20 }, (_, i) => String.fromCharCode(0x20 + i)).join('')

const symbols = [...new Set([...gb2312Level1(), ...ascii, ...extra])].join('')
console.log('字符数', symbols.length)
fs.mkdirSync(OUT_DIR, { recursive: true })

for (const size of SIZES) {
  const out = path.join(OUT_DIR, `gb_font_${size}.c`)
  const args = [
    path.join(__dirname, '..', '..', 'node_modules', 'lv_font_conv', 'lv_font_conv.js'),
    '--font', FONT,
    '--size', String(size),
    '--bpp', '1',
    '--format', 'lvgl',
    '--no-compress',
    '--no-kerning',
    '--lv-include', 'lvgl.h',
    '--symbols', symbols,
    '-o', out
  ]
  execFileSync(process.execPath, args, { stdio: 'inherit', cwd: path.join(__dirname, '..') })
  console.log(size, 'px ->', out, Math.round(fs.statSync(out).size / 1024) + ' KB')
}