import { pinyin } from 'pinyin-pro'

export interface AnnotatedChar {
  char: string
  /** 带声调拼音；标点与空格为空串 */
  py: string
  /** 是否汉字，用于决定是否可点读 */
  isHan: boolean
}

const HAN = /[\u3400-\u9fff]/

function isHan(char: string): boolean {
  return HAN.test(char)
}

/**
 * 把一句诗拆成「字 + 拼音」，供逐字标注与点读。
 * overrides 支持多字词（如「茱萸 → zhū yú」），优先于默认读音。
 */
export function annotateLine(text: string, overrides: Record<string, string> = {}): AnnotatedChar[] {
  const words = Object.keys(overrides).sort((a, b) => b.length - a.length)
  const result: AnnotatedChar[] = []
  let index = 0
  while (index < text.length) {
    const word = words.find((item) => item.length > 1 && text.startsWith(item, index))
    if (word) {
      const parts = overrides[word].split(/\s+/)
      for (let offset = 0; offset < word.length; offset += 1) {
        result.push({
          char: word[offset],
          py: parts[offset] ?? pinyin(word[offset], { toneType: 'symbol' }),
          isHan: isHan(word[offset])
        })
      }
      index += word.length
      continue
    }
    const char = text[index]
    if (isHan(char)) {
      result.push({
        char,
        py: overrides[char] ?? pinyin(char, { toneType: 'symbol' }),
        isHan: true
      })
    } else {
      result.push({ char, py: '', isHan: false })
    }
    index += 1
  }
  return result
}

/** 整句拼音，用于「读给我听」的辅助展示 */
export function linePinyin(text: string, overrides: Record<string, string> = {}): string {
  return annotateLine(text, overrides)
    .map((item) => item.py || item.char)
    .join(' ')
}

/** 一个汉字的首字母；zh / ch / sh 是两个字母，非汉字返回空串 */
export function initialOf(char: string): string {
  if (!isHan(char)) return ''
  return pinyin(char, { pattern: 'initial', toneType: 'none' }).trim().toLowerCase()
}

/** 成语首字母连打：胸有成竹 → x y ch zh（声母是两个字母的照样打两个） */
export function idiomInitials(text: string): string {
  return [...text].map((char) => initialOf(char)).join('')
}

/** 成语全拼：胸有成竹 → xiong you cheng zhu（ü 记作 v，与键盘约定一致） */
export function idiomFullPinyin(text: string): string {
  return [...text]
    .map((char) => {
      if (!isHan(char)) return char
      return pinyin(char, { toneType: 'none' }).replace(/ü/g, 'v').toLowerCase()
    })
    .join(' ')
}
