import { mkdtemp, readFile, rm } from 'fs/promises'
import { tmpdir } from 'os'
import { join } from 'path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import {
  deleteProvider,
  getActiveProviderId,
  getProvider,
  initAiConfig,
  listProvidersPublic,
  saveProvider,
  setActiveProvider,
  tryDecryptKey,
  type SecretCipher
} from './config'

const cipher: SecretCipher = {
  available: () => true,
  encrypt: (text) => Buffer.from(`enc:${text}`, 'utf8'),
  decrypt: (buffer) => buffer.toString('utf8').replace(/^enc:/, '')
}

let dir = ''

beforeAll(async () => {
  dir = await mkdtemp(join(tmpdir(), 'growbuddy-ai-config-'))
  await initAiConfig(dir, cipher)
})

afterAll(async () => {
  await rm(dir, { recursive: true, force: true })
})

describe('AI 配置存储', () => {
  it('保存后对外只暴露 hasKey，不返回密钥', async () => {
    const saved = await saveProvider({
      presetId: 'deepseek',
      label: 'DeepSeek',
      baseUrl: 'https://api.deepseek.com/v1',
      model: 'deepseek-chat',
      visionModel: '',
      apiKey: 'sk-secret'
    })
    expect(saved.ok).toBe(true)
    const list = listProvidersPublic()
    expect(list[0]).toMatchObject({ label: 'DeepSeek', hasKey: true })
    expect(JSON.stringify(list)).not.toContain('sk-secret')
    expect(getActiveProviderId()).toBe(saved.id)
  })

  it('密钥在磁盘上以密文保存', async () => {
    const raw = await readFile(join(dir, 'ai-providers.json'), 'utf8')
    expect(raw).not.toContain('sk-secret')
    const provider = getProvider()
    expect(provider).not.toBeNull()
    expect(tryDecryptKey(provider!)).toBe('sk-secret')
  })

  it('更新时可保留原密钥', async () => {
    const provider = getProvider()!
    const saved = await saveProvider({
      id: provider.id,
      presetId: 'deepseek',
      label: 'DeepSeek 新名字',
      baseUrl: 'https://api.deepseek.com/v1',
      model: 'deepseek-chat',
      visionModel: ''
    })
    expect(saved.ok).toBe(true)
    expect(getProvider(provider.id)?.label).toBe('DeepSeek 新名字')
    expect(tryDecryptKey(getProvider(provider.id)!)).toBe('sk-secret')
  })

  it('新建配置拒绝空白密钥', async () => {
    const count = listProvidersPublic().length
    const saved = await saveProvider({
      presetId: 'openai',
      label: 'OpenAI',
      baseUrl: 'https://api.openai.com/v1',
      model: 'gpt-4o-mini',
      visionModel: '',
      apiKey: '   '
    })
    expect(saved).toEqual({ ok: false, error: '请填写 API Key' })
    expect(listProvidersPublic()).toHaveLength(count)
  })

  it('切换与删除当前配置', async () => {
    const saved = await saveProvider({
      presetId: 'openai',
      label: 'OpenAI',
      baseUrl: 'https://api.openai.com/v1',
      model: 'gpt-4o-mini',
      visionModel: 'gpt-4o-mini',
      apiKey: 'sk-openai'
    })
    expect(await setActiveProvider(saved.id!)).toBe(true)
    expect(getActiveProviderId()).toBe(saved.id)
    expect(await deleteProvider(saved.id!)).toBe(true)
    expect(getProvider(saved.id!)).toBeNull()
  })
})
