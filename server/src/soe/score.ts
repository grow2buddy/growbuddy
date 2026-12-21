// 保留原服务端入口，实际口径集中在共享模块，客户端错字明细也复用同一实现。
export {
  classifyReciteWord as classifyWord,
  countHanChars,
  finalizeRecite,
  floorReciteScore,
  formatReciteScore,
  isHanWord,
  RECITE_MIN_COMPLETION,
  RECITE_PASS_SCORE,
  RECITE_UNCLEAR_RATIO,
  RECITE_WEAK_ACCURACY,
  RECITE_WRONG_ACCURACY,
  summarizeRecite
} from '../../../src/shared/recite-score.js'
export type {
  ReciteScoreSummary,
  ReciteVerdict,
  ReciteWordKind,
  ReciteWordScore
} from '../../../src/shared/recite-score.js'
