import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { normalizeMediaName, resolveMediaPath, safeMediaName } from './media'

let dir = ''

beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), 'growbuddy-media-'))
})

afterEach(async () => {
  await rm(dir, { recursive: true, force: true })
})

describe('resolveMediaPath', () => {
  it('按文件名读取 works 目录里的原图', async () => {
    await writeFile(join(dir, 'photo.webp'), 'webp')
    const media = await resolveMediaPath(dir, 'photo.webp', 'full')
    expect(media?.path).toBe(join(dir, 'photo.webp'))
    expect(media?.mime).toBe('image/webp')
  })

  it('没有缩略图时回退到原图', async () => {
    await writeFile(join(dir, 'photo.jpg'), 'jpg')
    const media = await resolveMediaPath(dir, 'photo.jpg', 'thumb')
    expect(media?.path).toBe(join(dir, 'photo.jpg'))
  })

  it('优先使用 thumbs 目录里的缩略图', async () => {
    await mkdir(join(dir, 'thumbs'))
    await writeFile(join(dir, 'photo.webp'), 'full')
    await writeFile(join(dir, 'thumbs', 'photo.webp'), 'thumb')
    const media = await resolveMediaPath(dir, 'photo.webp', 'thumb')
    expect(media?.path).toBe(join(dir, 'thumbs', 'photo.webp'))
  })

  it('兼容旧数据里的 works/ 前缀', async () => {
    await writeFile(join(dir, 'legacy.jpg'), 'jpg')
    const media = await resolveMediaPath(dir, 'works/legacy.jpg', 'full')
    expect(media?.path).toBe(join(dir, 'legacy.jpg'))
  })

  it('拒绝目录穿越与带路径的名字', async () => {
    expect(await resolveMediaPath(dir, '../secret.jpg', 'full')).toBeNull()
    expect(safeMediaName('../secret.jpg')).toBe(false)
    expect(normalizeMediaName(' works\\photo.webp ')).toBe('photo.webp')
  })
})
