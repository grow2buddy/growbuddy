# 生成「古诗脱稿背诵」演示用的朗读样例音频（System.Speech 合成 -> ffmpeg 转 16k 单声道 WAV）
# 用法：pwsh -NoProfile -File scripts/make-poem-demo-audio.ps1
$ErrorActionPreference = 'Stop'

$root = Split-Path -Parent $PSScriptRoot
$outDir = Join-Path $root 'scripts\demo-audio'
New-Item -ItemType Directory -Force -Path $outDir | Out-Null

$ffmpeg = Join-Path $root 'resources\ffmpeg\ffmpeg.exe'
if (-not (Test-Path -LiteralPath $ffmpeg)) { throw "缺少 ffmpeg：$ffmpeg" }

Add-Type -AssemblyName System.Speech
$voice = (New-Object System.Speech.Synthesis.SpeechSynthesizer).GetInstalledVoices() |
  Where-Object { $_.VoiceInfo.Culture.Name -eq 'zh-CN' } |
  Select-Object -First 1
if (-not $voice) { throw '系统里没有中文语音，无法合成演示音频' }

$samples = @(
  # 完整正确朗读：得分约 96 分，过关
  @{ name = 'poem-correct'; text = '床前明月光，疑是地上霜。举头望明月，低头思故乡。'; dur = 13 },
  # 背错版：「霜」读成「盐」，漏掉「低头思故乡」，得分约 87 分
  @{ name = 'poem-wrong'; text = '床前明月光，疑是地上盐。举头望明月。'; dur = 11.5 }
)

foreach ($sample in $samples) {
  $raw = Join-Path $env:TEMP "$($sample.name)-raw.wav"
  $out = Join-Path $outDir "$($sample.name).wav"
  $synth = New-Object System.Speech.Synthesis.SpeechSynthesizer
  $synth.SelectVoice($voice.VoiceInfo.Name)
  $synth.Rate = -1
  $synth.SetOutputToWaveFile($raw)
  $synth.Speak($sample.text)
  $synth.Dispose()
  & $ffmpeg -y -loglevel error -i $raw -ar 16000 -ac 1 -c:a pcm_s16le `
    -af "adelay=1400,apad" -t $sample.dur $out
  Remove-Item -LiteralPath $raw -Force
  $size = [math]::Round((Get-Item -LiteralPath $out).Length / 1KB)
  Write-Host "[audio] $($sample.name).wav ${size}KB -> $out"
}
