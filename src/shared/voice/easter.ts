/**
 * 彩蛋：一年里只有几天能听到的那几句。
 *
 * 条件全在本地算（日期、生日），不联网、不上报；调用方负责「一天只说一次」。
 * 刻意避开免打扰时段：默认 21:30 之后不出声，所以彩蛋都放在白天能听见的日子。
 */

export interface EasterLine {
  /** 稳定 ID，用于当天去重 */
  id: string
  text: string
}

/** 与日期绑定的彩蛋；`match` 用 MM-DD 或 `birthday` 占位 */
export const EASTER_LINES: (EasterLine & { match: string })[] = [
  { id: 'easter.birthday', match: 'birthday', text: '今天是你的生日，我记得呢。' },
  { id: 'easter.newyear', match: '01-01', text: '新的一年，我们慢慢来。' },
  { id: 'easter.children', match: '06-01', text: '儿童节快乐，今天可以多玩一会儿。' },
  { id: 'easter.school', match: '09-01', text: '开学啦，书包收好了吗？' },
  { id: 'easter.summer', match: '07-01', text: '暑假第一天，先歇一口气吧。' }
]

export interface EasterContext {
  now: number
  /** 孩子生日 YYYY-MM-DD，可缺省 */
  birthday?: string
}

function pad(value: number): string {
  return String(value).padStart(2, '0')
}

function monthDay(now: number): string {
  const date = new Date(now)
  return `${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

function birthdayMonthDay(birthday?: string): string | null {
  if (!birthday) return null
  const match = /^\d{4}-(\d{2})-(\d{2})$/.exec(birthday.trim())
  if (!match) return null
  return `${match[1]}-${match[2]}`
}

/** 命中最靠前的一条；没有就返回 null */
export function easterLineFor(context: EasterContext): EasterLine | null {
  const today = monthDay(context.now)
  const birth = birthdayMonthDay(context.birthday)
  for (const line of EASTER_LINES) {
    const hit = line.match === 'birthday' ? birth === today : line.match === today
    if (hit) return { id: line.id, text: line.text }
  }
  return null
}
