import { createHash } from 'node:crypto'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { SpeechError, type TtsModelManifest } from '../../shared/speech/provider'
import { createTtsModelStore, normalizeManifest } from './models'

const dirs: string[] = []

async function tempDir(): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), 'gb-tts-'))
  dirs.push(dir)
  return dir
}

afterEach(async () => {
  await Promise.all(dirs.splice(0).map((dir) => rm(dir, { recursive: true, force: true })))
})

const modelBytes = Buffer.from('fake-onnx-model')
const tokensBytes = Buffer.from('a 1\nb 2\n')

function manifest(): TtsModelManifest {
  return {
    id: 'demo',
    name: '演示语音包',
    version: '1.0.0',
    license: 'MIT',
    source: 'https://example.com/demo',
    files: [
      {
        path: 'model.onnx',
        url: 'https://example.com/demo/model.onnx',
        sha256: createHash('sha256').update(modelBytes).digest('hex'),
        size: modelBytes.length
      },
      {
        path: 'tokens.txt',
        url: 'https://example.com/demo/tokens.txt',
        sha256: createHash('sha256').update(tokensBytes).digest('hex'),
        size: tokensBytes.length
      }
    ],
    config: { model: 'model.onnx', tokens: 'tokens.txt' }
  }
}

describe('语音包 manifest', () => {
  it('缺 license / source / sha256 / size 一律拒收', () => {
    expect(() => normalizeManifest({ ...manifest(), license: '' })).toThrow(SpeechError)
    expect(() => normalizeManifest({ ...manifest(), source: '' })).toThrow(SpeechError)
    const bad = manifest()
    bad.files[0].sha256 = 'abc'
    expect(() => normalizeManifest(bad)).toThrow(SpeechError)
    const noSize = manifest()
    noSize.files[0].size = 0
    expect(() => normalizeManifest(noSize)).toThrow(SpeechError)
  })

  it('合法 manifest 原样收敛', () => {
    const parsed = normalizeManifest(manifest())
    expect(parsed.id).toBe('demo')
    expect(parsed.files).toHaveLength(2)
    expect(parsed.config.model).toBe('model.onnx')
  })
})

describe('语音包按需下载与校验', () => {
  function fetchImpl(manifestUrl: string) {
    return (async (input: string | URL | Request) => {
      const url = String(input)
      if (url === manifestUrl) return new Response(JSON.stringify(manifest()), { status: 200 })
      if (url.endsWith('model.onnx')) return new Response(modelBytes, { status: 200 })
      if (url.endsWith('tokens.txt')) return new Response(tokensBytes, { status: 200 })
      return new Response('not found', { status: 404 })
    }) as typeof fetch
  }

  it('首次用到时下载到 models/tts/<id>，校验通过后可用', async () => {
    const dir = await tempDir()
    const store = createTtsModelStore({
      dir,
      fetchImpl: fetchImpl('https://example.com/manifest.json')
    })
    const installed = await store.ensure({
      modelId: 'demo',
      manifestUrl: 'https://example.com/manifest.json'
    })
    expect(installed.dir).toBe(join(dir, 'demo'))
    expect(await readFile(join(dir, 'demo', 'model.onnx'))).toEqual(modelBytes)
    const status = await store.status({
      modelId: 'demo',
      manifestUrl: 'https://example.com/manifest.json'
    })
    expect(status?.installed).toBe(true)
    expect(status?.verified).toBe(true)
    expect(status?.license).toBe('MIT')
  })

  it('文件被改坏时校验失败；有来源就重新下载', async () => {
    const dir = await tempDir()
    const url = 'https://example.com/manifest.json'
    const store = createTtsModelStore({ dir, fetchImpl: fetchImpl(url) })
    await store.ensure({ modelId: 'demo', manifestUrl: url })
    await writeFile(join(dir, 'demo', 'model.onnx'), Buffer.from('broken'))
    const broken = await store.status({ modelId: 'demo', manifestUrl: url })
    expect(broken?.installed).toBe(true)
    expect(broken?.verified).toBe(false)
    const again = await store.ensure({ modelId: 'demo', manifestUrl: url })
    expect(await readFile(join(again.dir, 'model.onnx'))).toEqual(modelBytes)
  })

  it('没下载也没有来源时报 NotConfigured，交给合成链回落云端', async () => {
    const dir = await tempDir()
    const store = createTtsModelStore({ dir })
    await expect(store.ensure({ modelId: 'demo', manifestUrl: '' })).rejects.toMatchObject({
      code: 'NotConfigured'
    })
  })
})
