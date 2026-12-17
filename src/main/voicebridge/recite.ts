/**
 * 背诵评分的回话（M7）。
 *
 * 真机记录里有一轮《静夜思》拿 4 分、「17 个字读错了」——孩子其实还没开口，
 * 录音里只有环境声。把「几乎没听清」当成「背错了」会打击人，也不准确，
 * 所以低分先当没听清处理，改成让大人先念第一句带着背。
 */

export interface ReciteEvaluation {
  score: number
  pass: boolean
  missCount: number
  unclearCount: number
  weakCount: number
}

export interface ReciteFeedback {
  text: string
  emotion: 'happy' | 'calm'
}

export interface ReciteFeedbackInput {
  title: string
  /** 评测原文：按句拼起来的整首（不含标点） */
  refText: string
  /** 第一句，没听清时拿它带着念 */
  firstLine: string
  evaluation: ReciteEvaluation
}

const CHINESE = /[\u4e00-\u9fa5]/gu

export function reciteFeedback(input: ReciteFeedbackInput): ReciteFeedback {
  const { title, refText, evaluation } = input
  const chars = (refText.match(CHINESE) ?? []).length
  const lost = evaluation.missCount + evaluation.unclearCount
  /* 六成以上没识别出来，基本等于没开口：不报「读错」也不给分，改成带着念 */
  const mostlyLost = chars >= 4 && lost / chars >= 0.6
  if (mostlyLost || evaluation.score < 25) {
    const firstLine = input.firstLine.trim() || refText.slice(0, 6)
    return {
      text: `《${title}》这一遍我几乎没听清，先不算分。跟着我念第一句：${firstLine}念完再松开按钮，我们再来一次。`,
      emotion: 'calm'
    }
  }

  const detail: string[] = []
  if (evaluation.missCount > 0) detail.push(`有 ${evaluation.missCount} 个字读错了`)
  else if (evaluation.unclearCount > 0) detail.push(`有 ${evaluation.unclearCount} 个字没听清`)
  else if (evaluation.weakCount > 0) detail.push(`有 ${evaluation.weakCount} 个字音不太准`)
  const verdict = evaluation.pass ? '过关啦，很稳！' : `${detail.length ? `${detail.join('，')}，` : ''}再念清楚一点，我们再来一遍。`
  return {
    text: `《${title}》这一遍 ${Math.round(evaluation.score)} 分。${verdict}`,
    emotion: evaluation.pass ? 'happy' : 'calm'
  }
}
