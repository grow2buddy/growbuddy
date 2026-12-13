import { execFile } from 'node:child_process'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { promisify } from 'node:util'
import { TERMINAL_LIMITS } from '../../shared/hardware'

const run = promisify(execFile)

/**
 * 24kHz / 16bit / mono = 48000 字节每秒，720KB 约 15.3 秒，是书桌终端一次能缓冲的上限。
 * 文案上限与之对齐：实测本机 SAPI 约每秒 3.8 个字，50 字≈13 秒，留一点余量。
 */
const MAX_WAV_BYTES = 720 * 1024
export const MAX_TTS_TEXT = TERMINAL_LIMITS.voiceText

/** SAPI 单次合成实测 5–9 秒（系统更新后首次加载 System.Speech 更慢），15 秒容易误杀，放到 30 秒。 */
const TIMEOUT_MS = 30_000

/** Windows 自带 SAPI：离线、零成本，输出正好是 BSP 要的 24kHz/16bit/mono PCM WAV。 */
const SCRIPT = String.raw`
param([string]$TextFile, [string]$OutFile)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Speech
$text = [IO.File]::ReadAllText($TextFile, [Text.Encoding]::UTF8)
if ([string]::IsNullOrWhiteSpace($text)) { throw 'empty text' }
$synth = New-Object System.Speech.Synthesis.SpeechSynthesizer
try {
  $voice = $synth.GetInstalledVoices() | Where-Object { $_.VoiceInfo.Culture.Name -eq 'zh-CN' } | Select-Object -First 1
  if ($voice) { $synth.SelectVoice($voice.VoiceInfo.Name) }
  $fmt = New-Object System.Speech.AudioFormat.SpeechAudioFormatInfo(
    24000,
    [System.Speech.AudioFormat.AudioBitsPerSample]::Sixteen,
    [System.Speech.AudioFormat.AudioChannel]::Mono
  )
  $synth.Rate = 0
  $synth.Volume = 100
  $synth.SetOutputToWaveFile($OutFile, $fmt)
  $synth.Speak($text)
} finally {
  $synth.Dispose()
}
`

interface ExecFailure {
  killed?: boolean
  signal?: string
  code?: number | string
  stderr?: string
}

/** 被 timeout 杀掉时 Node 不给 stderr，只有 killed/signal，之前统一直出 `Command failed: ...` 无法定位。 */
function toSynthError(error: unknown): Error {
  if (error && typeof error === 'object') {
    const failure = error as ExecFailure
    if (failure.killed || failure.signal === 'SIGTERM') {
      return new Error(`语音合成超时（${Math.round(TIMEOUT_MS / 1000)} 秒没出结果），电脑正忙或语音引擎首次加载慢，请稍后再试`)
    }
    const stderr = (failure.stderr ?? '').trim()
    if (stderr) {
      const lines = stderr
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter(Boolean)
      const meaningful =
        lines.find((line) => /error|exception|错误|异常|cannot|无法|失败|拒绝/i.test(line)) ?? lines[0]
      return new Error(`语音合成失败：${meaningful.slice(0, 200)}`)
    }
    if (typeof failure.code === 'number' && failure.code !== 0) {
      return new Error(`语音合成失败：PowerShell 退出码 ${failure.code}`)
    }
  }
  return new Error(error instanceof Error ? error.message : '语音合成失败')
}

let queue: Promise<unknown> = Promise.resolve()

async function synthesizeNow(text: string): Promise<Buffer> {
  const clean = text.replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, MAX_TTS_TEXT)
  if (!clean) throw new Error('播报文案为空')
  const dir = await mkdtemp(join(tmpdir(), 'growbuddy-tts-'))
  const textFile = join(dir, 'text.txt')
  const scriptFile = join(dir, 'speak.ps1')
  const wavFile = join(dir, 'voice.wav')
  try {
    await writeFile(textFile, clean, 'utf8')
    await writeFile(scriptFile, SCRIPT, 'utf8')
    try {
      await run(
        'C:\\WINDOWS\\System32\\WindowsPowerShell\\v1.0\\powershell.exe',
        [
          '-NoProfile',
          '-NonInteractive',
          '-ExecutionPolicy',
          'Bypass',
          '-File',
          scriptFile,
          textFile,
          wavFile
        ],
        { timeout: TIMEOUT_MS, windowsHide: true, maxBuffer: 256 * 1024 }
      )
    } catch (error) {
      const failure = error as ExecFailure
      // 把 SAPI 的原始 stderr 留在日志里，下次再出问题能直接看到是哪一步炸的
      if (failure?.stderr) {
        console.warn('[tts] SAPI stderr:', String(failure.stderr).trim().slice(0, 1000))
      }
      throw toSynthError(error)
    }
    const wav = await readFile(wavFile)
    if (wav.length < 44 || wav.toString('ascii', 0, 4) !== 'RIFF') {
      throw new Error('SAPI 没有生成有效 WAV')
    }
    if (wav.length > MAX_WAV_BYTES) {
      throw new Error(`语音超过 15 秒上限，请把文案缩短到 ${MAX_TTS_TEXT} 字以内`)
    }
    return wav
  } finally {
    await rm(dir, { recursive: true, force: true }).catch(() => undefined)
  }
}

/** 串行合成，避免多个提醒同时拉 PowerShell 抢音频设备。 */
export function synthesizeWav(text: string): Promise<Buffer> {
  const task = queue.then(() => synthesizeNow(text))
  queue = task.catch(() => undefined)
  return task
}

export function hasChineseVoice(): Promise<boolean> {
  return run(
    'C:\\WINDOWS\\System32\\WindowsPowerShell\\v1.0\\powershell.exe',
    [
      '-NoProfile',
      '-NonInteractive',
      '-Command',
      "Add-Type -AssemblyName System.Speech; $s=New-Object System.Speech.Synthesis.SpeechSynthesizer; if ($s.GetInstalledVoices() | Where-Object { $_.VoiceInfo.Culture.Name -eq 'zh-CN' }) { 'yes' } else { 'no' }; $s.Dispose()"
    ],
    // 冷启动加载 System.Speech 偶尔超过 5 秒，误判成「没有中文语音」
    { timeout: 12_000, windowsHide: true }
  )
    .then((result) => result.stdout.trim() === 'yes')
    .catch(() => false)
}