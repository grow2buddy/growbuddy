/** 判断是否需要把旧 data.json 导入数据库：仅当库内还没有数据且旧文件存在 */
export function shouldImportLegacy(hasDbData: boolean, jsonExists: boolean): boolean {
  return !hasDbData && jsonExists
}

function pad(value: number): string {
  return String(value).padStart(2, '0')
}

/** 旧数据备份文件名：data.json.bak-YYYYMMDDHHmmss */
export function legacyBackupName(date: Date = new Date()): string {
  const stamp = `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}${pad(
    date.getHours()
  )}${pad(date.getMinutes())}${pad(date.getSeconds())}`
  return `data.json.bak-${stamp}`
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null
}

/**
 * 导入旧 JSON 前做存储层结构迁移：
 * 这些字段在数据库里没有对应列，必须在落库前转换，否则会丢失
 * - 作品打卡的 image（单图）→ images（数组）
 * - screenSessions（旧计时）→ timers
 * - settings.screenTimer → settings.timer
 */
export function reshapeLegacyData(input: Record<string, unknown>): Record<string, unknown> {
  const data: Record<string, unknown> = { ...input }

  if (Array.isArray(input.checkins)) {
    data.checkins = input.checkins.map((item) => {
      const checkin = asRecord(item)
      if (!checkin || checkin.images || !checkin.image) return item
      const { image, ...rest } = checkin
      return { ...rest, images: [image] }
    })
  }

  if (!Array.isArray(input.timers) && Array.isArray(input.screenSessions)) {
    // 旧计时记录只有 reward 名称，落库前补成 title，避免标题丢失
    data.timers = input.screenSessions.map((item) => {
      const session = asRecord(item)
      if (!session || session.title !== undefined) return item
      return typeof session.reward === 'string' ? { ...session, title: session.reward } : item
    })
  }
  delete data.screenSessions

  const settings = asRecord(input.settings)
  if (settings) {
    const nextSettings = { ...settings }
    if (nextSettings.timer === undefined && nextSettings.screenTimer !== undefined) {
      nextSettings.timer = nextSettings.screenTimer
    }
    delete nextSettings.screenTimer
    data.settings = nextSettings
  }

  return data
}
