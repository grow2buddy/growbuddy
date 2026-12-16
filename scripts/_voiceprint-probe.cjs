/**
 * 声纹自检：用仓库里那份模型 + 服务器上的真实录音，确认「装包自带的模型能用」。
 * 只读，不改任何数据。用法：
 *   node scripts/_voiceprint-probe.cjs [wav1] [wav2] [wav3]
 * 不给参数就用 ./wav 下的样例。
 */
const path = require('node:path')
const fs = require('node:fs')

const root = path.resolve(__dirname, '..')
const modelPath = path.join(root, 'resources', 'voiceprint', 'campplus.onnx')
if (!fs.existsSync(modelPath)) {
  console.error('找不到模型：', modelPath)
  process.exit(1)
}

const sherpa = require('sherpa-onnx-node')
const files = process.argv.slice(2)
if (!files.length) {
  console.error('请给几个 wav 路径（16k 单声道）')
  process.exit(1)
}

const extractor = new sherpa.SpeakerEmbeddingExtractor({
  model: modelPath,
  numThreads: 1,
  debug: false,
  provider: 'cpu'
})

function embed(file) {
  const wave = sherpa.readWave(file)
  const stream = extractor.createStream()
  // 跟电脑端一致：关掉外部缓冲区，Electron 里才能跑
  stream.acceptWaveform({ sampleRate: wave.sampleRate, samples: wave.samples, enableExternalBuffer: false })
  stream.inputFinished?.()
  const vector = Array.from(extractor.compute(stream, false))
  stream.free?.()
  return { vector, seconds: wave.samples.length / wave.sampleRate, rate: wave.sampleRate }
}

function cosine(a, b) {
  let dot = 0
  let na = 0
  let nb = 0
  for (let i = 0; i < a.length; i += 1) {
    dot += a[i] * b[i]
    na += a[i] * a[i]
    nb += b[i] * b[i]
  }
  return dot / (Math.sqrt(na) * Math.sqrt(nb))
}

console.log('模型：', modelPath, `${(fs.statSync(modelPath).size / 1024 / 1024).toFixed(1)}MB`)
const vectors = files.map((file) => {
  const startedAt = Date.now()
  const { vector, seconds, rate } = embed(file)
  console.log(
    `  ${path.basename(file)}  ${seconds.toFixed(1)}s @${rate}Hz  维度 ${vector.length}  ${Date.now() - startedAt}ms`
  )
  return { file, vector }
})

for (let i = 0; i < vectors.length; i += 1) {
  for (let j = i + 1; j < vectors.length; j += 1) {
    console.log(
      `  ${path.basename(vectors[i].file).slice(0, 12)} ↔ ${path.basename(vectors[j].file).slice(0, 12)}  ${cosine(
        vectors[i].vector,
        vectors[j].vector
      ).toFixed(4)}`
    )
  }
}
