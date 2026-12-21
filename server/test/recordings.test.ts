import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import Database from 'better-sqlite3'
import { buildApp } from '../src/app.js'
import type { ServerConfig } from '../src/config.js'
import { openDatabase } from '../src/db/index.js'
import { Repository } from '../src/db/repository.js'
import { createRecordingStore, isSafeSegment, readRecordingStream } from '../src/recordings/store.js'

const cleanups: (() => Promise<void>)[] = []

afterEach(async () => {
  while (cleanups.length) {
    const cleanup = cleanups.pop()
    if (cleanup) await cleanup()
  }
})

function makeWav(dataBytes = 32_000): Buffer {
  const buffer = Buffer.alloc(44 + dataBytes)
  buffer.write('RIFF', 0, 'ascii')
  buffer.writeUInt32LE(36 + dataBytes, 4)
  buffer.write('WAVE', 8, 'ascii')
  buffer.write('fmt ', 12, 'ascii')
  buffer.writeUInt32LE(16, 16)
  buffer.writeUInt16LE(1, 20)
  buffer.writeUInt16LE(1, 22)
  buffer.writeUInt32LE(16_000, 24)
  buffer.writeUInt32LE(32_000, 28)
  buffer.writeUInt16LE(2, 32)
  buffer.writeUInt16LE(16, 34)
  buffer.write('data', 36, 'ascii')
  buffer.writeUInt32LE(dataBytes, 40)
  return buffer
}

function makeConfig(): ServerConfig {
  const dataDir = mkdtempSync(join(tmpdir(), 'growbuddy-rec-'))
  return {
    port: 0,
    host: '127.0.0.1',
    dataDir,
    dbPath: join(dataDir, 'test.db'),
    sessionSecret: 'test-secret-test-secret-test-secret',
    allowRegistration: true,
    registrationInviteCode: '',
    allowedOrigins: [],
    speech: {
      enabled: false,
      secretId: '',
      secretKey: '',
      appId: '',
      scoreCoeff: 1.4,
      passScore: 90,
      maxSeconds: 55
    }
  }
}

/** 注册 + 配一对手机，返回 { desktopToken, mobileToken, familyId } */
async function pairFamily(app: Awaited<ReturnType<typeof buildApp>>, email: string) {
  const register = await app.inject({
    method: 'POST',
    url: '/v1/auth/register',
    payload: {
      email,
      password: 'password123',
      familyName: '录音家庭',
      deviceName: '测试电脑',
      deviceId: `dev_${Math.random().toString(36).slice(2, 10)}`
    }
  })
  const desktop = register.json() as { token: string; family?: { id: string } }
  const codeResponse = await app.inject({
    method: 'POST',
    url: '/v1/family/pairing-code',
    headers: { authorization: `Bearer ${desktop.token}` }
  })
  const code = (codeResponse.json() as { code: string }).code
  const pair = await app.inject({
    method: 'POST',
    url: '/v1/pair',
    payload: { code, deviceName: '宝贝的平板' }
  })
  const mobile = pair.json() as { token: string; familyId?: string }
  return {
    desktopToken: desktop.token,
    mobileToken: mobile.token,
    familyId: desktop.family?.id ?? mobile.familyId ?? ''
  }
}

function deviceIdOf(app: Repository, familyId: string): string[] {
  return app.listDevices(familyId).map((row) => row.id)
}

describe('录音存档（磁盘）', () => {
  it('写入后能定位、读回、删除', () => {
    const dataDir = mkdtempSync(join(tmpdir(), 'growbuddy-store-'))
    cleanups.push(async () => rmSync(dataDir, { recursive: true, force: true }))
    const store = createRecordingStore(dataDir)
    const audio = makeWav(3200)
    const saved = store.save('fam_test-family', 'rec_abc', audio)
    expect(saved.size).toBe(audio.length)
    expect(existsSync(saved.path)).toBe(true)
    expect(readFileSync(saved.path).equals(audio)).toBe(true)

    const found = store.locate('fam_test-family', 'rec_abc')
    expect(found?.size).toBe(audio.length)

    store.remove('fam_test-family', 'rec_abc')
    expect(store.locate('fam_test-family', 'rec_abc')).toBeNull()
    // 重复删除不报错
    expect(() => store.remove('fam_test-family', 'rec_abc')).not.toThrow()
  })

  it('编号带 ../ 这类穿越一律拒绝', () => {
    const dataDir = mkdtempSync(join(tmpdir(), 'growbuddy-store-'))
    cleanups.push(async () => rmSync(dataDir, { recursive: true, force: true }))
    const store = createRecordingStore(dataDir)
    expect(isSafeSegment('../../etc/passwd')).toBe(false)
    expect(isSafeSegment('fam_6f9415b4-50e2-456a-8246-7e564b89480b')).toBe(true)
    expect(() => store.save('fam_a', '../evil', makeWav(100))).toThrow()
    expect(store.locate('fam_a', '../evil')).toBeNull()
  })

  it('按区间读流，能取到前 100 字节', async () => {
    const dataDir = mkdtempSync(join(tmpdir(), 'growbuddy-store-'))
    cleanups.push(async () => rmSync(dataDir, { recursive: true, force: true }))
    const store = createRecordingStore(dataDir)
    const audio = makeWav(3200)
    const saved = store.save('fam_range', 'rec_range', audio)
    const chunks: Buffer[] = []
    await new Promise<void>((resolve, reject) => {
      const stream = readRecordingStream(saved, { start: 0, end: 99 })
      stream.on('data', (chunk) => chunks.push(chunk as Buffer))
      stream.on('end', () => resolve())
      stream.on('error', reject)
    })
    expect(Buffer.concat(chunks).length).toBe(100)
  })
})

describe('背诵录音接口', () => {
  it('未配对设备拿不到录音列表', async () => {
    const config = makeConfig()
    const app = await buildApp(config)
    cleanups.push(async () => {
      await app.close()
      rmSync(config.dataDir, { recursive: true, force: true })
    })
    const response = await app.inject({ method: 'GET', url: '/v1/speech/recordings' })
    expect(response.statusCode).toBe(401)
  })

  it('列表按时间倒序，回放能拿回原始字节，删除后 404', async () => {
    const config = makeConfig()
    const app = await buildApp(config)
    const db = openDatabase(config.dbPath)
    const repo = new Repository(db)
    cleanups.push(async () => {
      await app.close()
      db.close()
      rmSync(config.dataDir, { recursive: true, force: true })
    })

    const { mobileToken, familyId } = await pairFamily(app, 'rec1@example.com')
    const [deviceId] = deviceIdOf(repo, familyId)
    const store = createRecordingStore(config.dataDir)
    const audio = makeWav(6400)

    // 直接造两条：一条《江雪》，一条《静夜思》
    for (const [id, title, refText, score, poemId] of [
      ['rec_old', '江雪', '千山鸟飞绝万径人踪灭孤舟蓑笠翁独钓寒江雪', 66.8, 'jiangxue'],
      ['rec_new', '静夜思', '床前明月光疑是地上霜举头望明月低头思故乡', 96.5, 'jingyesi']
    ] as const) {
      store.save(familyId, id, audio)
      repo.addSpeechRecording({
        id,
        familyId,
        deviceId,
        deviceName: '宝贝的平板',
        refText,
        title,
        poemId,
        score,
        pass: score >= 90,
        passScore: 85,
        durationMs: 1000,
        size: audio.length
      })
    }

    const list = await app.inject({
      method: 'GET',
      url: '/v1/speech/recordings',
      headers: { authorization: `Bearer ${mobileToken}` }
    })
    expect(list.statusCode).toBe(200)
    const body = list.json() as {
      ok: boolean
      archive: boolean
      items: { id: string; title: string; score: number; pass: boolean; passScore: number; deviceName: string }[]
    }
    expect(body.ok).toBe(true)
    expect(body.archive).toBe(true)
    expect(body.items.map((item) => item.id)).toEqual(['rec_new', 'rec_old'])
    expect(body.items[0]).toMatchObject({
      title: '静夜思',
      score: 96.5,
      pass: true,
      passScore: 85,
      deviceName: '宝贝的平板'
    })

    // 按诗筛选
    const filtered = await app.inject({
      method: 'GET',
      url: '/v1/speech/recordings?poemId=jiangxue&limit=1',
      headers: { authorization: `Bearer ${mobileToken}` }
    })
    expect((filtered.json() as { items: { id: string }[] }).items.map((item) => item.id)).toEqual(['rec_old'])

    // 回放
    const full = await app.inject({
      method: 'GET',
      url: '/v1/speech/recordings/rec_new/audio',
      headers: { authorization: `Bearer ${mobileToken}` }
    })
    expect(full.statusCode).toBe(200)
    expect(full.headers['content-type']).toContain('audio/wav')
    expect(full.headers['accept-ranges']).toBe('bytes')
    expect(full.rawPayload.equals(audio)).toBe(true)

    // 拖动进度：要后 1000 字节
    const ranged = await app.inject({
      method: 'GET',
      url: '/v1/speech/recordings/rec_new/audio',
      headers: { authorization: `Bearer ${mobileToken}`, range: 'bytes=100-1099' }
    })
    expect(ranged.statusCode).toBe(206)
    expect(ranged.headers['content-range']).toBe(`bytes 100-1099/${audio.length}`)
    expect(ranged.rawPayload.length).toBe(1000)

    // 区间越界
    const bad = await app.inject({
      method: 'GET',
      url: '/v1/speech/recordings/rec_new/audio',
      headers: { authorization: `Bearer ${mobileToken}`, range: `bytes=${audio.length + 10}-` }
    })
    expect(bad.statusCode).toBe(416)

    // 删除
    const removed = await app.inject({
      method: 'DELETE',
      url: '/v1/speech/recordings/rec_old',
      headers: { authorization: `Bearer ${mobileToken}` }
    })
    expect(removed.statusCode).toBe(200)
    expect(store.locate(familyId, 'rec_old')).toBeNull()
    const gone = await app.inject({
      method: 'GET',
      url: '/v1/speech/recordings/rec_old/audio',
      headers: { authorization: `Bearer ${mobileToken}` }
    })
    expect(gone.statusCode).toBe(404)
  })

  it('别的家庭拿不到、也删不掉这条录音', async () => {
    const config = makeConfig()
    const app = await buildApp(config)
    const db = openDatabase(config.dbPath)
    const repo = new Repository(db)
    cleanups.push(async () => {
      await app.close()
      db.close()
      rmSync(config.dataDir, { recursive: true, force: true })
    })

    const owner = await pairFamily(app, 'owner@example.com')
    const other = await pairFamily(app, 'other@example.com')
    const store = createRecordingStore(config.dataDir)
    const audio = makeWav(3200)
    store.save(owner.familyId, 'rec_owner', audio)
    repo.addSpeechRecording({
      id: 'rec_owner',
      familyId: owner.familyId,
      deviceId: deviceIdOf(repo, owner.familyId)[0],
      refText: '江雪',
      size: audio.length
    })

    for (const url of ['/v1/speech/recordings/rec_owner/audio', '/v1/speech/recordings/rec_owner']) {
      const response = await app.inject({
        method: url.endsWith('/audio') ? 'GET' : 'DELETE',
        url,
        headers: { authorization: `Bearer ${other.mobileToken}` }
      })
      expect(response.statusCode).toBe(404)
    }
    // 主人的文件还在
    expect(store.locate(owner.familyId, 'rec_owner')).not.toBeNull()
  })

  it('文件丢了返回 410，提示已被清理', async () => {
    const config = makeConfig()
    const app = await buildApp(config)
    const db = openDatabase(config.dbPath)
    const repo = new Repository(db)
    cleanups.push(async () => {
      await app.close()
      db.close()
      rmSync(config.dataDir, { recursive: true, force: true })
    })
    const { mobileToken, familyId } = await pairFamily(app, 'gone@example.com')
    repo.addSpeechRecording({
      id: 'rec_gone',
      familyId,
      deviceId: deviceIdOf(repo, familyId)[0],
      refText: '江雪',
      size: 100
    })
    const response = await app.inject({
      method: 'GET',
      url: '/v1/speech/recordings/rec_gone/audio',
      headers: { authorization: `Bearer ${mobileToken}` }
    })
    expect(response.statusCode).toBe(410)
  })
})

describe('录音按孩子分开', () => {
  it('按 childId 筛只出这个孩子的，没标孩子的老录音不算给任何人', async () => {
    const config = makeConfig()
    const db = openDatabase(config.dbPath)
    const repo = new Repository(db)
    cleanups.push(async () => {
      db.close()
      rmSync(config.dataDir, { recursive: true, force: true })
    })
    const family = repo.createFamilyWithUser({
      familyName: '两个孩子',
      email: 'kids@example.com',
      passwordHash: 'x',
      passwordSalt: 'y',
      deviceId: 'dev_kids',
      deviceName: '平板',
      tokenHash: 'hash'
    }).family

    repo.addSpeechRecording({
      id: 'rec_brother',
      familyId: family.id,
      deviceId: 'dev_kids',
      refText: '望庐山瀑布',
      childId: 'child_gege',
      childName: '哥哥',
      size: 1000
    })
    repo.addSpeechRecording({
      id: 'rec_sister',
      familyId: family.id,
      deviceId: 'dev_kids',
      refText: '咏鹅',
      childId: 'child_didi',
      childName: '弟弟',
      size: 1000
    })
    // 老版本上传的录音没有孩子维度
    repo.addSpeechRecording({
      id: 'rec_legacy',
      familyId: family.id,
      deviceId: 'dev_kids',
      refText: '江雪',
      size: 1000
    })

    expect(repo.listSpeechRecordings(family.id).map((row) => row.id).sort()).toEqual([
      'rec_brother',
      'rec_legacy',
      'rec_sister'
    ])
    expect(repo.listSpeechRecordings(family.id, { childId: 'child_gege' }).map((row) => row.id)).toEqual([
      'rec_brother'
    ])
    expect(repo.listSpeechRecordings(family.id, { childId: 'child_didi' }).map((row) => row.id)).toEqual([
      'rec_sister'
    ])
    expect(repo.listSpeechRecordings(family.id, { childId: 'child_none' })).toEqual([])
  })
})

describe('录音表维护', () => {
  it('超出保留条数时能拿到该删的编号，累计字节算得对', async () => {
    const config = makeConfig()
    const db = openDatabase(config.dbPath)
    const repo = new Repository(db)
    cleanups.push(async () => {
      db.close()
      rmSync(config.dataDir, { recursive: true, force: true })
    })
    // 手工建一个家庭，省掉配对流程
    const family = repo.createFamilyWithUser({
      familyName: '录音家庭',
      email: 'bytes@example.com',
      passwordHash: 'x',
      passwordSalt: 'y',
      deviceId: 'dev_bytes',
      deviceName: '平板',
      tokenHash: 'hash'
    }).family
    for (let index = 0; index < 5; index += 1) {
      repo.addSpeechRecording({
        id: `rec_${index}`,
        familyId: family.id,
        deviceId: 'dev_bytes',
        refText: '江雪',
        size: 1000
      })
    }
    expect(repo.speechRecordingBytes(family.id)).toBe(5000)
    expect(repo.speechRecordingsBeyond(family.id, 3)).toHaveLength(2)
    expect(repo.speechRecordingsBeyond(family.id, 10)).toHaveLength(0)
    expect(repo.getSpeechRecording(family.id, 'rec_0')?.size).toBe(1000)
    expect(repo.deleteSpeechRecording(family.id, 'rec_0')).toBe(true)
    expect(repo.deleteSpeechRecording(family.id, 'rec_0')).toBe(false)
    expect(repo.speechRecordingBytes(family.id)).toBe(4000)
  })
})

describe('录音数据库升级', () => {
  it('旧表没有过关线字段时自动补列，并保留原成绩与过关状态', () => {
    const config = makeConfig()
    const legacy = new Database(config.dbPath)
    legacy.exec(`
      CREATE TABLE speech_recordings (
        id TEXT PRIMARY KEY,
        family_id TEXT NOT NULL,
        device_id TEXT NOT NULL,
        device_name TEXT,
        ref_text TEXT NOT NULL,
        title TEXT,
        poem_id TEXT,
        score REAL,
        pass INTEGER NOT NULL DEFAULT 0,
        duration_ms INTEGER,
        size INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL
      );
      INSERT INTO speech_recordings
        (id, family_id, device_id, ref_text, title, score, pass, size, created_at)
      VALUES
        ('rec_legacy', 'fam_legacy', 'dev_legacy', '静夜思', '静夜思', 92, 0, 100, '2026-01-01T00:00:00.000Z');
    `)
    legacy.close()

    const db = openDatabase(config.dbPath)
    cleanups.push(async () => {
      db.close()
      rmSync(config.dataDir, { recursive: true, force: true })
    })
    const row = new Repository(db).getSpeechRecording('fam_legacy', 'rec_legacy')
    expect(row).toMatchObject({ score: 92, pass: 0, pass_score: null })
  })
})
