/**
 * 古诗词分片的就绪标记与缺件判定（纯函数，不依赖 electron，便于单测）。
 *
 * 背景（GB-018）：诗词素材不入 asar，靠 Gitee 发行版里的 poetry-a..f.zip 按需下载到
 * userData/artifacts/poetry。旧实现只检查 `.a.done` 之类的标记文件是否存在，
 * 于是「第一次下载成功之后缓存就永久冻结」——远端分片后来补了文件，本地再也不会补。
 * 现在改为按 poetryIndex.generated.ts 里的「应有文件清单」逐文件核对，
 * 缺哪个分片的文件就只重下那一片，并在标记里记下压缩包 sha256 与仍然缺的文件。
 */

export interface PoetryMark {
  /** 分片压缩包的 sha256；旧版标记（纯时间戳文本）没有这个字段 */
  sha256?: string
  /** 下载时间（ISO 字符串） */
  at?: string
  /** 上一次下载之后仍然缺失的文件（说明远端分片本身不含这些文件），用于避免反复重下同一片 */
  shortfall?: string[]
}

/** 解析分片标记；旧版纯文本标记、损坏内容都返回 null */
export function parsePoetryMark(raw: string | null | undefined): PoetryMark | null {
  if (!raw) return null
  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch {
    return null
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null
  const record = parsed as Record<string, unknown>
  const mark: PoetryMark = {}
  if (typeof record.sha256 === 'string' && /^[0-9a-f]{64}$/i.test(record.sha256.trim())) {
    mark.sha256 = record.sha256.trim().toLowerCase()
  }
  if (typeof record.at === 'string' && record.at) mark.at = record.at
  if (Array.isArray(record.shortfall)) {
    const list = record.shortfall.filter((item): item is string => typeof item === 'string')
    if (list.length > 0) mark.shortfall = list
  }
  return Object.keys(mark).length > 0 ? mark : null
}

/**
 * 某个分片现在能不能直接用：
 *   - 应有文件一个不缺 → 直接用（不必联网）；
 *   - 缺文件且从没下过 → 需要下载；
 *   - 缺文件但这批文件已经被同一个压缩包确认「远端就没有」→ 不再空转重下。
 */
export function poetryPieceReady(
  mark: PoetryMark | null,
  missing: readonly string[],
  expectedSha?: string
): boolean {
  if (missing.length === 0) return true
  if (!mark) return false
  if (!expectedSha || !mark.sha256) return false
  if (mark.sha256 !== expectedSha.trim().toLowerCase()) return false
  return (mark.shortfall?.length ?? 0) > 0
}

/** 把「应有文件」与「实际存在」的判定收敛成缺失列表，方便调用方直接喂给 fs.existsSync */
export function missingFiles(
  expected: readonly string[],
  exists: (relative: string) => boolean
): string[] {
  return expected.filter((relative) => !exists(relative))
}
