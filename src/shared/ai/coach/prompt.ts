import type { AiChatMessage } from '../../types'
import type { CoachActionType, CoachFacts } from './types'

/** 教练提示词版本：日志里带上，便于对比不同版本的降级率 */
export const COACH_PROMPT_VERSION = 'coach-v1'

const SYSTEM_PROMPT = `你是家庭成长教练，只根据给定的 facts 写一句给家长看的话，并给一个具体动作。
硬性要求：
1. 只能使用 facts 里出现的数字、日期、名称；facts 没有的数字一个都不能写。
2. 只谈 facts.childName 这一个孩子，禁止提到兄弟姐妹、排名、名次，禁止诊断式表述。
3. message 最多 80 字，语气平和，不催促、不评判。
4. 只输出一个 JSON 对象，不要代码块，不要解释。字段：
{"message":"...","action":{"type":"task|reminder|none","title":"最多20字","steps":["最多3步，每步最多20字"],"time":"HH:mm","childId":"..."},"evidence":["facts 字段名"]}
5. action.type 只能取 allowedActions 中的值；none 时 steps 为空数组。
6. evidence 至少 1 项，必须是 facts 里真实存在的字段名。`

/** 只传结构化 facts，不传原始 AppData、图片与聊天记录 */
export function buildCoachMessages(input: {
  facts: CoachFacts
  allowedActions: CoachActionType[]
  defaultTime: string
}): AiChatMessage[] {
  const payload = {
    facts: input.facts,
    allowedActions: input.allowedActions,
    defaultTime: input.defaultTime
  }
  return [
    { role: 'system', content: SYSTEM_PROMPT },
    {
      role: 'user',
      content: `请为下面这条教练卡片写一句人话和一个动作：\n${JSON.stringify(payload)}`
    }
  ]
}
