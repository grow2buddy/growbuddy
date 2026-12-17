/**
 * 台词文本 → 音频文件名的指纹。
 *
 * 为什么不用 SHA-1：浏览器里 `crypto.subtle` 只在安全上下文可用，桌面端是 `file://`，
 * 拿不到；所以这里用两个 FNV 变体拼 48 位，纯同步、Node 与浏览器算出来必须一模一样。
 *
 * 烘焙脚本 `scripts/voice-bake.mjs` 里有一份等价实现，两边靠 `voice-pack.test.ts`
 * 对 `index.json` 里的 textHash 做交叉校验（脚本烘出来、单测重算，对不上就挂）。
 */

/** 归一化：合并空白、去首尾，避免排版差异导致缓存失效 */
export function normalizeVoiceText(text: string): string {
  return text.replace(/\s+/g, ' ').trim()
}

/** 12 位小写十六进制；同一个归一化文本永远得到同一个值 */
export function voiceTextHash(text: string): string {
  const value = normalizeVoiceText(text)
  let a = 0x811c9dc5
  let b = 0x9e3779b9
  for (let index = 0; index < value.length; index += 1) {
    const code = value.charCodeAt(index)
    a ^= code
    a = Math.imul(a, 0x01000193) >>> 0
    b = (b + code) >>> 0
    b = Math.imul(b, 0x85ebca6b) >>> 0
  }
  const head = a.toString(16).padStart(8, '0')
  const tail = (b >>> 16).toString(16).padStart(4, '0')
  return `${head}${tail}`
}
