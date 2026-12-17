/**
 * 意图规则已提升到 shared/ai/voice/intent，硬件终端与孩子端小芽共用一份。
 * 这里保留同名导出，主进程内的引用不用改。
 */
export { INTENT_RULES, parseVoiceIntent } from '../../shared/ai/voice/intent'
export type { VoiceIntent } from '../../shared/ai/voice/intent'
