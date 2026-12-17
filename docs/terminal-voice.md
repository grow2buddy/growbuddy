# 终端语音与声纹

书桌终端（LCD 时钟 / 家庭桥设备）的「听」和「说」都在电脑端收口。本页写清楚当前实现：有哪些引擎、怎么降级、端口与配置项、语音包怎么来，以及对外可以说与不可以说的边界。

## 1. 能力与边界

| 能力 | 当前实现 | 本版改动 |
| --- | --- | --- |
| 语音合成（TTS） | 统一 provider 链：云端 / sherpa 语音包 / Windows 系统语音 | 抽成 `speech.tts`，四个入口统一 |
| 语音识别（ASR） | 云端一句话识别（服务端持腾讯云密钥），失败直接报错 | 只包壳，行为不变 |
| 声纹认人 | sherpa-onnx CAM++，模型随包 | 只包壳，行为不变 |
| 背诵评测 | 腾讯云 SOE，经自家 server | 只包壳，行为不变 |

契约定义在 `src/shared/speech/provider.ts`（纯类型 + 纯函数，不依赖 electron）：

- `TtsProvider` / `AsrProvider` / `VoiceprintProvider` / `SpeechEvalProvider`
- `SpeechCapabilities`：声明是否支持 TTS / ASR / 声纹 / 评测、是否本机处理、可用采样率
- 统一错误码：`NotConfigured` / `Unavailable` / `Timeout` / `RateLimited` / `BadAudio` / `TooLong` / `Upstream`
- 内存口径统一为 **PCM16 / 单声道 / 带 sampleRate**；WAV 只在传输边界（设备 HTTP、渲染层试听、云端接口）用 `encodeWav` / `decodeWav` 编解码

## 2. 合成链与降级

默认链路（`settings.voice.tts.chain`）：

```
cache → cloud → sherpa → system-sapi
```

1. `cache`：内存 LRU，键为 `provider|modelId|voice|speed|sampleRate|textHash`。换引擎、换音色、改语速、换采样率都不会命中旧音频。
2. `cloud`：电脑 → 自家 `server` → 腾讯云语音合成。没登录云端或服务端没配密钥时报 `NotConfigured`，继续往下走。
3. `sherpa`：本机 `sherpa-onnx-node` 的 `OfflineTts`，加载 VITS / Piper 语音包。没下载、校验失败、加载失败都报错并继续往下走。
4. `system-sapi`：Windows 的 `System.Speech`（PowerShell）。macOS / Linux 直接报 `Unavailable`。

链路可调可删：家长端语音页可切换「合成引擎」（自动 / 离线语音包 / 系统语音），引擎会把对应 provider 提到 `cache` 之后；整条链删空时合成直接报 `NotConfigured`，不会偷偷补默认值。

四个入口（全部只走 `speech.tts`，没有旁路）：

- 终端 `POST /voice`（`src/main/homebridge/server.ts`）：固定输出 24kHz/16bit/mono，设备只认这个格式。
- 语音桥 `src/main/voicebridge/main.ts`：一轮对话的回应合成，内部按 16k 下发。
- 孩子端小芽「说」（`src/main/sprout/turn.ts`）：与上面同一路由，全链失败直接报失败，不再直连系统语音。
- 家长端试听 `voice:preview`（`src/main/index.ts`）：24k WAV data URL，只在本机播放。

## 3. 端口

| 端口 | 协议 | 用途 |
| --- | --- | --- |
| 8787（默认，可在设置里改） | HTTP | 家庭桥：`/voice`、`/state`、`/reminders`、配对等 |
| 8788 | UDP | 终端发现与 hello |
| 硬件桥端口 + 1（默认 8789） | WebSocket | 语音桥：一轮对话的上行 PCM 与下行 PCM 分帧 |

终端先通过 8788 的发现响应拿到 `bridgePort`，再连 `bridgePort + 1` 的语音桥。电脑端不要写死 8789，否则家长改了家庭桥端口后终端会一直连不上。

## 4. 配置项

| 配置 | 默认 | 说明 |
| --- | --- | --- |
| `settings.voice.tts.chain` | `cache → cloud → sherpa → system-sapi` | 合成顺序，可调可删 |
| `settings.voice.tts.speed` | `1` | 语速倍率，0.5–2.0 |
| `settings.voice.tts.modelId` | 空 | 选中的语音包 id |
| `settings.voice.tts.modelManifestUrl` | 空 | 语音包 manifest 地址；为空时 sherpa 直接按不可用处理 |
| `settings.hardware.terminal.voice.enabled` | `true` | 关掉后电脑不再生成/下发自定义语音 |
| `settings.hardware.terminal.voice.route` | `auto` | `auto / device / mi / off`，决定设备播还是交给小爱 |
| `settings.hardware.terminal.voice.provider` | `auto` | 合成引擎：`auto / sherpa / sapi` |
| `settings.hardware.terminal.voiceTypes` | `{}` | 孩子 id → 腾讯云 VoiceType，换人换音色 |
| `settings.hardware.voiceLogEnabled` | `true` | 只记对话文字，不留音频 |
| `settings.hardware.terminal.voiceprint` | 见 `src/shared/voiceprint.ts` | 声纹开关、阈值与各孩子的向量档案 |

## 5. 声纹、识别与评测（本版只包壳）

- **声纹**：仍是 `src/main/voiceprint/index.ts` + `resources/voiceprint/campplus.onnx`，sherpa-onnx 的 CAM++，16k、192 维。家长端「录声音」后孩子说三句，取质心存进 `settings.hardware.terminal.voiceprint.profiles`；认不准先问一句，认不出走默认孩子。阈值默认 0.65（0.45–0.9 可调）。
- **ASR**：仍走云端一句话识别（`/v1/voice/asr`），没有本地离线识别，失败直接报错，不假装听见。
- **背诵评测**：仍走 `/v1/speech/poem-eval`（腾讯云 SOE），密钥只在服务端。
- 本版对这三项只做类型包壳（`AsrProvider` / `VoiceprintProvider` / `SpeechEvalProvider`），没有改调用路径、协议或数据表。

## 6. 语音包

- 位置：`userData/models/tts/<id>/`，**不随安装包分发**，所以安装包体积不变。
- 触发：只有真的用到 sherpa 时才下载；启动后的 idle 预热只加载盘上已有的包，不下载。
- manifest 必须包含 `license`、`source`，以及每个文件的 `path` / `url` / `sha256` / `size`。缺任何一项都拒装。
- 下载先写 `<id>.downloading/`，逐文件校验 sha256 与大小，全部通过才原子改名成 `<id>/`；失败会清掉半成品并回落云端。
- 校验失败的已装包会在下一次使用时删除重下；没有配置来源时只报错，不阻塞其它引擎。

manifest 示例：

```json
{
  "id": "zh-huayan-medium",
  "name": "中文女声（Piper / VITS）",
  "version": "1.0.0",
  "license": "MIT",
  "source": "https://example.com/tts/zh-huayan-medium",
  "files": [
    {
      "path": "model.onnx",
      "url": "https://example.com/tts/zh-huayan-medium/model.onnx",
      "sha256": "<64 位十六进制>",
      "size": 12345678
    },
    {
      "path": "tokens.txt",
      "url": "https://example.com/tts/zh-huayan-medium/tokens.txt",
      "sha256": "<64 位十六进制>",
      "size": 12345
    }
  ],
  "config": {
    "model": "model.onnx",
    "tokens": "tokens.txt",
    "dataDir": "espeak-ng-data",
    "sampleRate": 22050
  }
}
```

`config.dataDir` / `dictDir` / `lexicon` 按模型需要选填，路径都相对语音包目录。

## 7. 隐私表述

- 可以说：**声音不出本机**。终端上行录音只发到自家 `server` 做识别，电脑端不保存原始录音；TTS 在本机播放。
- 可以说：云端合成只把**播报文字**发到自家服务器，不发录音。
- 不要写「完全离线」：云端 ASR / TTS / 背诵评测都依赖网络与自家服务器，离线只覆盖语音包与系统语音这两条 TTS 路径。

## 8. 平台差异

- Windows：三条 TTS 路径都可用；系统语音需要装有中文语音包（Huihui / Kangkang / Yaoyao 任一）。
- macOS：没有 SAPI，链路会跳过 `system-sapi`；云端与语音包不受影响，启动与首帧不比之前差。
- 终端设备：只认 24k，采样率由路由统一转换，provider 自己产出多少都不影响设备。

## 9. 自测

```bash
npm run typecheck
npx vitest run src/shared/speech/provider.test.ts src/main/speech/index.test.ts
npx vitest run src/main/voicebridge/voicebridge.test.ts src/main/homebridge/server.test.ts
```

单元测试覆盖：链路降级、缓存不串音、24k 出口、WAV 编解码、配置收敛。真机验证需要 Windows + 声卡 + 已配对终端，本仓库的 CI 环境不具备这些条件。
