/**
 * 儿童模式已提升到 shared/ai/voice/childMode，硬件终端与孩子端小芽共用同一份规则。
 * 这里保留同名导出（含默认单例），主进程内的引用不用改。
 */
export {
  DEFAULT_LIMITS,
  childMode,
  createChildMode
} from '../../shared/ai/voice/childMode'
export type {
  ChildMode,
  ChildModeClock,
  ChildModeLimits,
  ChildModeOptions,
  ChildModeVerdict
} from '../../shared/ai/voice/childMode'
