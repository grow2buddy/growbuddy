/**
 * 语音失败的话术。
 *
 * 放在 shared 的原因：桌面（IPC）和手机（HTTP relay）失败码不同，
 * 但「孩子听到的那句话」必须是同一套口径——否则同一个现象两个端说两种话。
 * 主进程只回 code，怎么念由这张表决定。
 *
 * 写法沿用 persona：短句、不说教、不承诺做不到的事。
 */

export const SPROUT_FAIL_TEXT = {
  /** 录音太短 / 没声音 */
  TooShort: '太短啦，按住我多说两句。',
  NoSpeech: '我没听清，靠近一点再说一次？',
  /** 识别服务出错 */
  AsrFailed: '刚才有点吵，我没听明白。',
  /** 云端语音没配好（未登录 / 没配 Key） */
  NotConfigured: '现在还没连上云端耳朵，先用点的吧。',
  /** 儿童模式用量闸门 */
  Limited: '今天聊得够多啦，明天再聊。',
  /** 没有可用模型：只能查询和办事 */
  NoModel: '这个我还不会，先问我今天还剩几项吧。',
  /** 屋里那盏灯（硬件终端）正在听/说，先让一让 */
  TerminalBusy: '屋里那盏灯正在说话，等它说完我再听。',
  /** 浏览器/系统不允许录音 */
  MicBlocked: '打不开麦克风，检查一下系统有没有允许录音。',
  /** 手机端网络问题 */
  Network: '网络不太好，等会儿再说。',
  /** 合成失败：只出文字 */
  SynthFailed: '我嗓子有点哑，先说给你看。',
  /** 手机端电脑不在线 */
  desktop_offline: '电脑没连上，先用点按和我玩吧。',
  /** 要念的内容是空 */
  Empty: '嗯？我什么都没听到。'
} as const

export type SproutFailCode = keyof typeof SPROUT_FAIL_TEXT

/** 未知码给一句通用兜底，不把原始错误抛给孩子看 */
export const SPROUT_FAIL_FALLBACK = '我没听明白，再说一次？'

export function sproutFailText(code?: string | null): string {
  if (code && Object.prototype.hasOwnProperty.call(SPROUT_FAIL_TEXT, code)) {
    return SPROUT_FAIL_TEXT[code as SproutFailCode]
  }
  return SPROUT_FAIL_FALLBACK
}
