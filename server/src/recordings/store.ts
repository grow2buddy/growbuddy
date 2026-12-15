import { createHash, randomUUID } from 'node:crypto'
import { createReadStream, existsSync, mkdirSync, statSync, unlinkSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'

/**
 * 背诵录音的磁盘存档。
 *
 * 存在 data/recordings/<familyId>/<id>.wav，和账号库共用 DATA_DIR，
 * Docker 里已经把 ./data 挂成卷，容器重建不会丢。
 * 单条录音最大 55 秒 16k 单声道，约 1.7MB，一个家庭保留 200 条约 340MB 封顶。
 */

export interface RecordingFile {
  path: string
  size: number
}

export interface RecordingStore {
  save(familyId: string, id: string, audio: Buffer): RecordingFile
  locate(familyId: string, id: string): RecordingFile | null
  remove(familyId: string, id: string): void
  /** 返回录音的 sha256，便于校验与排查 */
  digest(audio: Buffer): string
}

/** familyId / id 都会拼进路径，必须挡住 ../ 这类穿越 */
export function isSafeSegment(value: string): boolean {
  return /^[A-Za-z0-9_-]{3,80}$/.test(value)
}

export function createRecordingStore(dataDir: string): RecordingStore {
  const root = resolve(dataDir, 'recordings')

  function dirOf(familyId: string): string {
    if (!isSafeSegment(familyId)) throw new Error('家庭编号不合法')
    return join(root, familyId)
  }

  return {
    save(familyId, id, audio) {
      if (!isSafeSegment(id)) throw new Error('录音编号不合法')
      const dir = dirOf(familyId)
      mkdirSync(dir, { recursive: true })
      const path = join(dir, `${id}.wav`)
      writeFileSync(path, audio)
      return { path, size: audio.length }
    },
    locate(familyId, id) {
      if (!isSafeSegment(id)) return null
      const path = join(dirOf(familyId), `${id}.wav`)
      if (!existsSync(path)) return null
      return { path, size: statSync(path).size }
    },
    remove(familyId, id) {
      if (!isSafeSegment(id)) return
      const path = join(dirOf(familyId), `${id}.wav`)
      try {
        if (existsSync(path)) unlinkSync(path)
      } catch {
        // 文件已经没了就算了，库里删掉即可
      }
    },
    digest(audio) {
      return createHash('sha256').update(audio).digest('hex')
    }
  }
}

/** 录音编号用时间前缀，方便按时间排序与排查日志 */
export function newRecordingId(): string {
  return `rec_${randomUUID()}`
}

export function readRecordingStream(
  file: RecordingFile,
  range?: { start: number; end: number }
): ReturnType<typeof createReadStream> {
  return createReadStream(file.path, range)
}
