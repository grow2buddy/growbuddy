import { execFile } from 'node:child_process'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { promisify } from 'node:util'

const run = promisify(execFile)
const MAX_WAV_BYTES = 720 * 1024
const MAX_TEXT = 120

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

let queue: Promise<unknown> = Promise.resolve()

async function synthesizeNow(text: string): Promise<Buffer> {
  const clean = text.replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, MAX_TEXT)
  if (!clean) throw new Error('播报文案为空')
  const dir = await mkdtemp(join(tmpdir(), 'growbuddy-tts-'))
  const textFile = join(dir, 'text.txt')
  const scriptFile = join(dir, 'speak.ps1')
  const wavFile = join(dir, 'voice.wav')
  try {
    await writeFile(textFile, clean, 'utf8')
    await writeFile(scriptFile, SCRIPT, 'utf8')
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
      { timeout: 15_000, windowsHide: true, maxBuffer: 256 * 1024 }
    )
    const wav = await readFile(wavFile)
    if (wav.length < 44 || wav.toString('ascii', 0, 4) !== 'RIFF') {
      throw new Error('SAPI 没有生成有效 WAV')
    }
    if (wav.length > MAX_WAV_BYTES) throw new Error('语音超过 15 秒上限')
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
    { timeout: 5000, windowsHide: true }
  )
    .then((result) => result.stdout.trim() === 'yes')
    .catch(() => false)
}