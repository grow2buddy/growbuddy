#!/usr/bin/env node
/**
 * 语音包烘焙：把台词清单一句话合成一个 mp3，写进 public/voice/。
 *
 * 用法：
 *   npm run voice:bake                 # 增量：只补新增 / 改文案的句子
 *   npm run voice:bake -- --role sprout
 *   npm run voice:bake -- --force      # 忽略 hash 全量重烘
 *   npm run voice:check                # 只校验，不合成（CI 用）
 *   npm run voice:bake -- --dry-run    # 只打印会做什么
 *
 * 凭据（三选一，按顺序找）：TENCENT_TTS_SECRET_ID / TENCENTCLOUD_SECRET_ID / SOE_SECRET_ID，
 * 密钥同理换 _KEY。也可以写在仓库根目录的 `.env.voice.local`（已 gitignore）。
 * 走的是腾讯云 TextToVoice，ModelType=1，音色与语速来自 src/shared/voice/profiles.ts。
 */
import { createHash, createHmac, randomUUID } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { dirname, join, relative, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { spawn } from 'node:child_process'
import ts from 'typescript'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const VOICE_DIR = join(ROOT, 'src/renderer/public/voice')
const INDEX_PATH = join(VOICE_DIR, 'index.json')
const CATALOG_ENTRY = join(ROOT, 'src/shared/voice/catalog.ts')
const TEMP_DIR = join(ROOT, '.voice-tmp')

const FFMPEG =
  process.env.FFMPEG_PATH ||
  (process.platform === 'win32'
    ? join(ROOT, 'resources/ffmpeg/ffmpeg.exe')
    : join(ROOT, 'resources/ffmpeg/ffmpeg'))

const CONCURRENCY = Number(process.env.VOICE_BAKE_CONCURRENCY || 3)
const MAX_TEXT = 150
const MIN_MP3_BYTES = 1024

const args = process.argv.slice(2)
const flag = (name) => args.includes(`--${name}`)
const option = (name, fallback) => {
  const hit = args.find((item) => item.startsWith(`--${name}=`))
  return hit ? hit.slice(name.length + 3) : fallback
}

const CHECK_ONLY = flag('check')
const DRY_RUN = flag('dry-run')
const FORCE = flag('force')
const PRUNE = flag('prune')
const ROLE_FILTER = option('role', null)

function log(message) {
  process.stdout.write(`${message}\n`)
}

function readEnvFile(path) {
  if (!existsSync(path)) return {}
  const out = {}
  for (const line of readFileSync(path, 'utf8').split(/\r?\n/)) {
    const match = /^([A-Z0-9_]+)\s*=\s*(.*)$/.exec(line.trim())
    if (match) out[match[1]] = match[2].replace(/^["']|["']$/g, '')
  }
  return out
}

const env = {
  ...readEnvFile(join(ROOT, '.env.voice.local')),
  ...process.env
}

function credential(suffix) {
  return (
    env[`TENCENT_TTS_SECRET_${suffix}`] ||
    env[`TENCENTCLOUD_SECRET_${suffix}`] ||
    env[`SOE_SECRET_${suffix}`] ||
    ''
  )
}

const SECRET_ID = credential('ID')
const SECRET_KEY = credential('KEY')
const REGION = env.TENCENT_TTS_REGION || 'ap-beijing'

function sha256(buffer) {
  return createHash('sha256').update(buffer).digest('hex')
}

function hmac(key, value) {
  return createHmac('sha256', key).update(value, 'utf8').digest()
}

function signTencent(payload) {
  const host = 'tts.tencentcloudapi.com'
  const service = 'tts'
  const timestamp = Math.floor(Date.now() / 1000)
  const date = new Date(timestamp * 1000).toISOString().slice(0, 10)
  const body = JSON.stringify(payload)
  const canonicalHeaders = `content-type:application/json; charset=utf-8\nhost:${host}\n`
  const signedHeaders = 'content-type;host'
  const canonicalRequest = [
    'POST',
    '/',
    '',
    canonicalHeaders,
    signedHeaders,
    sha256(body)
  ].join('\n')
  const scope = `${date}/${service}/tc3_request`
  const stringToSign = [
    'TC3-HMAC-SHA256',
    String(timestamp),
    scope,
    sha256(canonicalRequest)
  ].join('\n')
  const kDate = hmac(`TC3${SECRET_KEY}`, date)
  const kService = hmac(kDate, service)
  const kSigning = hmac(kService, 'tc3_request')
  const signature = createHmac('sha256', kSigning).update(stringToSign, 'utf8').digest('hex')
  return {
    url: `https://${host}`,
    body,
    headers: {
      Authorization: `TC3-HMAC-SHA256 Credential=${SECRET_ID}/${scope}, SignedHeaders=${signedHeaders}, Signature=${signature}`,
      'Content-Type': 'application/json; charset=utf-8',
      Host: host,
      'X-TC-Action': 'TextToVoice',
      'X-TC-Version': '2019-08-23',
      'X-TC-Timestamp': String(timestamp),
      'X-TC-Region': REGION
    }
  }
}

async function synthesize({ text, voiceType, speed, volume }) {
  const payload = {
    Text: text,
    SessionId: randomUUID(),
    VoiceType: voiceType,
    Volume: volume ?? 0,
    Speed: speed ?? 0,
    ProjectId: 0,
    ModelType: 1,
    PrimaryLanguage: 1,
    SampleRate: 24000,
    Codec: 'wav'
  }
  let lastError = null
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      const { url, body, headers } = signTencent(payload)
      const response = await fetch(url, { method: 'POST', headers, body })
      const json = JSON.parse(await response.text())
      const result = json.Response || {}
      if (result.Error) {
        lastError = new Error(`${result.Error.Code}: ${result.Error.Message}`)
        const retryable = /RequestLimitExceeded|InternalError|ResourceUnavailable/i.test(
          result.Error.Code || ''
        )
        if (!retryable) throw lastError
      } else if (result.Audio) {
        return Buffer.from(result.Audio, 'base64')
      } else {
        lastError = new Error('返回里没有 Audio')
      }
    } catch (error) {
      lastError = error
    }
    await new Promise((done) => setTimeout(done, 800 * (attempt + 1)))
  }
  throw lastError || new Error('合成失败')
}

function run(command, argv) {
  return new Promise((done, fail) => {
    const child = spawn(command, argv, { stdio: ['ignore', 'pipe', 'pipe'] })
    let stdout = ''
    let stderr = ''
    child.stdout.on('data', (chunk) => (stdout += chunk.toString()))
    child.stderr.on('data', (chunk) => (stderr += chunk.toString()))
    child.on('error', fail)
    child.on('close', (code) => {
      if (code === 0) done({ stdout, stderr })
      else fail(new Error(`${command} 退出码 ${code}\n${stderr.slice(-600)}`))
    })
  })
}

async function removeFile(file) {
  for (let attempt = 0; attempt < 5; attempt += 1) {
    try {
      rmSync(file, { force: true })
      return
    } catch {
      await new Promise((done) => setTimeout(done, 120 * (attempt + 1)))
    }
  }
}

async function encodeMp3(wavPath, mp3Path) {
  const filters = [
    'silenceremove=start_periods=1:start_threshold=-45dB',
    'areverse',
    'silenceremove=start_periods=1:start_threshold=-45dB',
    'areverse',
    'loudnorm=I=-16:TP=-2:LRA=9'
  ].join(',')
  await run(FFMPEG, [
    '-y',
    '-loglevel',
    'error',
    '-i',
    wavPath,
    '-af',
    filters,
    '-ac',
    '1',
    '-ar',
    '24000',
    '-b:a',
    '48k',
    mp3Path
  ])
}

function durationMs(file) {
  // 只看不转：ffmpeg -i 没有输出文件时退出码是 1，信息全在 stderr 里
  return new Promise((done) => {
    const child = spawn(FFMPEG, ['-hide_banner', '-i', file], { stdio: ['ignore', 'ignore', 'pipe'] })
    let stderr = ''
    child.stderr.on('data', (chunk) => (stderr += chunk.toString()))
    child.on('error', () => done(0))
    child.on('close', () => {
      const match = /Duration:\s*(\d+):(\d+):(\d+\.\d+)/.exec(stderr)
      if (!match) return done(0)
      done(
        Math.round((Number(match[1]) * 3600 + Number(match[2]) * 60 + Number(match[3])) * 1000)
      )
    })
  })
}

async function loadCatalog() {
  // 台词是 TS，且带相对 import；这里用 tsc 做一次「极简打包」：
  // 逐个 transpile 成 ESM、把 import 说明符补成 .mjs，再动态 import。
  // 好处是不引第三方 bundler，Node 22 直接跑。
  const sources = new Map()
  const visit = (file) => {
    if (sources.has(file)) return
    const code = readFileSync(file, 'utf8')
    sources.set(file, code)
    for (const match of code.matchAll(/^\s*import\s+(?!type\b)[^'"]*from\s+['"](\.[^'"]+)['"]/gm)) {
      const spec = match[1]
      const target = spec.endsWith('.ts') ? resolve(dirname(file), spec) : resolve(dirname(file), `${spec}.ts`)
      if (existsSync(target)) visit(target)
    }
  }
  visit(CATALOG_ENTRY)

  rmSync(TEMP_DIR, { recursive: true, force: true })
  for (const [file, code] of sources) {
    const rel = relative(join(ROOT, 'src/shared'), file).replace(/\.ts$/, '.mjs')
    const out = join(TEMP_DIR, rel)
    mkdirSync(dirname(out), { recursive: true })
    const transpiled = ts.transpileModule(code, {
      compilerOptions: {
        module: ts.ModuleKind.ESNext,
        target: ts.ScriptTarget.ES2022,
        verbatimModuleSyntax: false
      },
      fileName: file
    }).outputText
    const patched = transpiled.replace(
      /(from\s+['"])(\.[^'"]+)(['"])/g,
      (whole, head, spec, tail) => (spec.endsWith('.mjs') ? whole : `${head}${spec}.mjs${tail}`)
    )
    writeFileSync(out, patched)
  }

  const entry = join(TEMP_DIR, 'voice/catalog.mjs')
  const module = await import(`${pathToFileURL(entry).href}?t=${Date.now()}`)
  const profilesModule = await import(
    `${pathToFileURL(join(TEMP_DIR, 'voice/profiles.mjs')).href}?t=${Date.now()}`
  )
  return {
    catalog: module.voiceCatalog(),
    profiles: profilesModule.VOICE_PROFILES,
    variantSpeed: profilesModule.variantSpeed
  }
}

function relativeFile(file) {
  return relative(VOICE_DIR, file).split('\\').join('/')
}

function readIndex() {
  if (!existsSync(INDEX_PATH)) return null
  try {
    return JSON.parse(readFileSync(INDEX_PATH, 'utf8'))
  } catch {
    return null
  }
}

function listMp3Files(dir, out = []) {
  if (!existsSync(dir)) return out
  for (const name of readdirSync(dir)) {
    const full = join(dir, name)
    if (statSync(full).isDirectory()) listMp3Files(full, out)
    else if (name.endsWith('.mp3')) out.push(relativeFile(full))
  }
  return out
}

async function main() {
  if (!existsSync(FFMPEG)) {
    throw new Error(`找不到 ffmpeg：${FFMPEG}（先跑 npm run fetch:ffmpeg）`)
  }

  const { catalog, profiles, variantSpeed } = await loadCatalog()
  const jobs = ROLE_FILTER ? catalog.filter((line) => line.role === ROLE_FILTER) : catalog
  const existing = readIndex()
  const byKey = new Map()
  for (const entry of existing?.entries ?? []) {
    byKey.set(`${entry.role}|${entry.text}|${entry.variant ?? ''}`, entry)
  }

  log(
    `台词 ${jobs.length} 条（全量 ${catalog.length}），索引现有 ${existing?.entries?.length ?? 0} 条`
  )

  if (CHECK_ONLY) {
    const problems = []
    let chars = 0
    const used = new Set()
    for (const line of jobs) {
      chars += line.text.length
      const entry = byKey.get(`${line.role}|${line.text}|${line.variant ?? ''}`)
      if (!entry) {
        problems.push(`缺条目 ${line.id}`)
        continue
      }
      if (entry.textHash !== hashText(line.text)) {
        problems.push(`指纹过期 ${line.id}（文案改了没重烘）`)
      }
      const file = join(VOICE_DIR, entry.file)
      used.add(entry.file)
      if (!existsSync(file)) problems.push(`缺文件 ${entry.file}`)
      else if (statSync(file).size < MIN_MP3_BYTES) problems.push(`文件过小 ${entry.file}`)
      else if (entry.sha256 && sha256(readFileSync(file)) !== entry.sha256) {
        problems.push(`内容被改过 ${entry.file}`)
      }
    }
    const orphans = listMp3Files(VOICE_DIR).filter((file) => !used.has(file))
    if (orphans.length) problems.push(`多余文件 ${orphans.length} 个：${orphans.slice(0, 5).join(', ')}`)
    if (problems.length) {
      log(`✗ 校验失败（${problems.length} 项），总字数 ${chars}`)
      for (const item of problems.slice(0, 30)) log(`  - ${item}`)
      process.exit(1)
    }
    log(`✓ 校验通过：${jobs.length} 条台词都有音频，总字数 ${chars}`)
    rmSync(TEMP_DIR, { recursive: true, force: true })
    return
  }

  if (DRY_RUN) {
    let todo = 0
    for (const line of jobs) {
      const entry = byKey.get(`${line.role}|${line.text}|${line.variant ?? ''}`)
      const file = entry ? join(VOICE_DIR, entry.file) : null
      const skip = !FORCE && entry && file && existsSync(file) && statSync(file).size >= MIN_MP3_BYTES
      if (!skip) todo += 1
    }
    log(`dry-run：需要合成 ${todo} 条，跳过 ${jobs.length - todo} 条`)
    rmSync(TEMP_DIR, { recursive: true, force: true })
    return
  }

  if (!SECRET_ID || !SECRET_KEY) {
    throw new Error(
      '缺少腾讯云密钥：设置 TENCENT_TTS_SECRET_ID / TENCENT_TTS_SECRET_KEY，或写进 .env.voice.local'
    )
  }

  const entries = []
  let created = 0
  let reused = 0
  let chars = 0
  const failures = []
  const pending = []

  for (const line of jobs) {
    chars += line.text.length
    if (line.text.length > MAX_TEXT) {
      failures.push({ id: line.id, error: `超过 ${MAX_TEXT} 字，需要先切句` })
      continue
    }
    const profile = profiles[line.role]
    const speed = variantSpeed(line.role, line.variant)
    const voiceType = profile.voiceType
    const textHash = hashText(line.text)
    const file = `${line.role}/${voiceType}-${textHash}${line.variant ? `-${line.variant}` : ''}.mp3`
    const full = join(VOICE_DIR, file)
    const previous = byKey.get(`${line.role}|${line.text}|${line.variant ?? ''}`)

    if (
      !FORCE &&
      previous &&
      previous.file === file &&
      existsSync(full) &&
      statSync(full).size >= MIN_MP3_BYTES
    ) {
      entries.push(previous)
      reused += 1
      continue
    }
    pending.push({ line, file, full, voiceType, speed, textHash, volume: profile.volume })
  }

  log(`需要合成 ${pending.length} 条，复用 ${reused} 条`)

  let cursor = 0
  const worker = async () => {
    while (cursor < pending.length) {
      const job = pending[cursor]
      cursor += 1
      const tempWav = join(
        VOICE_DIR,
        `.tmp-${job.line.role}-${job.textHash}${job.line.variant ? `-${job.line.variant}` : ''}.wav`
      )
      try {
        const audio = await synthesize({
          text: job.line.text,
          voiceType: job.voiceType,
          speed: job.speed,
          volume: job.volume
        })
        mkdirSync(dirname(job.full), { recursive: true })
        writeFileSync(tempWav, audio)
        await encodeMp3(tempWav, job.full)
        const buffer = readFileSync(job.full)
        if (buffer.length < MIN_MP3_BYTES) throw new Error('编码后文件过小')
        const ms = await durationMs(job.full)
        if (ms < 300 || ms > 12000) throw new Error(`时长异常 ${ms}ms`)
        entries.push({
          id: job.line.id,
          role: job.line.role,
          text: job.line.text,
          textHash: job.textHash,
          file: job.file,
          variant: job.line.variant,
          ms,
          bytes: buffer.length,
          sha256: sha256(buffer)
        })
        created += 1
        log(`  ✓ ${job.line.id} (${ms}ms, ${Math.round(buffer.length / 1024)}KB)`)
      } catch (error) {
        failures.push({ id: job.line.id, error: error.message })
        log(`  ✗ ${job.line.id}: ${error.message}`)
      } finally {
        // Windows 上 ffmpeg 或杀软可能还捏着临时文件，删不掉不能连累整批
        await removeFile(tempWav)
      }
    }
  }

  const started = Date.now()
  try {
    await Promise.all(Array.from({ length: Math.max(1, CONCURRENCY) }, worker))
  } catch (error) {
    // 单个 worker 出意外也不能丢掉已完成的音频：索引照写，失败项在下面汇总
    log(`批量中断：${error.message}`)
    failures.push({ id: 'batch', error: error.message })
  }

  if (PRUNE) {
    const used = new Set(entries.map((entry) => entry.file))
    for (const file of listMp3Files(VOICE_DIR)) {
      if (!used.has(file)) {
        rmSync(join(VOICE_DIR, file), { force: true })
        log(`  - 删除多余文件 ${file}`)
      }
    }
  }

  // 按角色 + ID 排序，diff 稳定；旧条目里被删掉的台词自然消失
  entries.sort((a, b) =>
    a.role === b.role ? a.id.localeCompare(b.id) : a.role.localeCompare(b.role)
  )

  const voices = {}
  for (const [role, profile] of Object.entries(profiles)) {
    voices[role] = { voiceType: profile.voiceType, speed: profile.speed }
  }

  const index = {
    version: 1,
    generatedAt: new Date().toISOString(),
    format: { codec: 'mp3', bitrate: 48000, sampleRate: 24000, channels: 1 },
    voices,
    entries
  }
  mkdirSync(VOICE_DIR, { recursive: true })
  const tempIndex = `${INDEX_PATH}.tmp`
  writeFileSync(tempIndex, `${JSON.stringify(index, null, 2)}\n`)
  renameSync(tempIndex, INDEX_PATH)

  const bytes = entries.reduce((sum, entry) => sum + (entry.bytes ?? 0), 0)
  log(
    `完成：新增 ${created}，复用 ${reused}，失败 ${failures.length}；` +
      `共 ${entries.length} 条 / ${chars} 字 / ${(bytes / 1024 / 1024).toFixed(2)}MB / ` +
      `${((Date.now() - started) / 1000).toFixed(0)}s`
  )
  rmSync(TEMP_DIR, { recursive: true, force: true })
  if (failures.length) {
    for (const item of failures.slice(0, 20)) log(`  ! ${item.id}: ${item.error}`)
    process.exit(1)
  }
}

/** 与 src/shared/voice/hash.ts 完全一致；改一处必须改另一处（单测会比对 index.json） */
function hashText(text) {
  const value = text.replace(/\s+/g, ' ').trim()
  let a = 0x811c9dc5
  let b = 0x9e3779b9
  for (let index = 0; index < value.length; index += 1) {
    const code = value.charCodeAt(index)
    a ^= code
    a = Math.imul(a, 0x01000193) >>> 0
    b = (b + code) >>> 0
    b = Math.imul(b, 0x85ebca6b) >>> 0
  }
  return `${a.toString(16).padStart(8, '0')}${(b >>> 16).toString(16).padStart(4, '0')}`
}

main().catch((error) => {
  process.stderr.write(`${error?.stack || error}\n`)
  process.exit(1)
})
