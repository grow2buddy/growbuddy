import type { CoachAction, CoachCandidate, CoachFacts } from './types'

function num(facts: CoachFacts, key: string, fallback = 0): number {
  const value = facts[key]
  return typeof value === 'number' ? value : fallback
}

function text(facts: CoachFacts, key: string, fallback = ''): string {
  const value = facts[key]
  return typeof value === 'string' ? value : fallback
}

/**
 * 本地模板兜底：模型不可用或校验失败时，只用 facts 里的事实拼一句话，
 * 动作沿用规则给出的默认动作，保证不会出现 facts 之外的信息。
 */
export function templateCoachCard(candidate: CoachCandidate): {
  message: string
  action: CoachAction
  evidence: string[]
} {
  const facts = candidate.facts
  const childName = text(facts, 'childName', '孩子')
  let message = ''
  let evidence: string[] = []

  switch (candidate.trigger) {
    case 'inactive_3d':
      message = `${childName}已经 ${num(facts, 'daysInactive')} 天没有打卡，上次是 ${text(
        facts,
        'lastDate'
      )} 的「${text(facts, 'lastActivityName', '打卡')}」。今晚先做这一项就好。`
      evidence = ['daysInactive', 'lastActivityName']
      break
    case 'weekly_goal_at_risk':
      message = `「${text(facts, 'activityName')}」本周还差 ${num(
        facts,
        'missing'
      )} 次，还剩 ${num(facts, 'remainingDays')} 天，今晚补一次就轻松些。`
      evidence = ['activityName', 'missing', 'remainingDays']
      break
    case 'goal_too_high':
      message = `「${text(
        facts,
        'activityName'
      )}」连续两周都不到目标的一半，先把周目标调到能完成的量更稳。`
      evidence = ['donePrev2', 'donePrev1', 'goal']
      break
    case 'goal_too_low_or_streak':
      message = `${childName}已经连续 ${num(
        facts,
        'streakDays'
      )} 天打卡，「${text(facts, 'activityName')}」一直达标，今晚可以具体表扬这件事。`
      evidence = ['streakDays', 'activityName']
      break
    case 'repair_repeat':
      message = `「${text(facts, 'habitTitle')}」两周内修复了 ${num(
        facts,
        'repairCount'
      )} 次，与其每天提醒，不如把环境或流程调一下。`
      evidence = ['habitTitle', 'repairCount']
      break
    case 'study_decline':
      message = `「${text(facts, 'subject')}」从 ${num(facts, 'previousValue')}% 降到 ${num(
        facts,
        'currentValue'
      )}%，用 ${num(facts, 'sampleCount')} 条记录算出来的，今晚做一次短练习就够。`
      evidence = ['subject', 'previousValue', 'currentValue']
      break
    case 'milestone':
      message =
        num(facts, 'streakDays') >= 14
          ? `已经连续 ${num(facts, 'streakDays')} 天打卡，今晚值得具体表扬一次。`
          : `累计打卡 ${num(facts, 'totalCheckins')} 次，今晚值得具体表扬一次。`
      evidence = ['streakDays', 'totalCheckins']
      break
  }

  return { message, action: { ...candidate.defaultAction }, evidence }
}
