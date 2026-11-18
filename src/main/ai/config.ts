import { promises as fs } from 'fs'
import { join } from 'path'
import type { AiProviderInput, AiProviderPublic } from '../../shared/types'
import { findProviderPreset } from '../../shared/ai/providers'

export interface SecretCipher {
  available(): boolean
  encrypt(text: string): Buffer
  decrypt(buffer: Buffer): string
}

export interface AiProviderConfig {
  id: string
  presetId: string
  label: string
  baseUrl: string
  model: string
  visionModel: string
  apiKeyEnc?: string
}

interface ConfigFile {
  providers: AiProviderConfig[]
  activeId: string
}

let configPath = ''
let providers: AiProviderConfig[] = []
let activeId = ''
let cipher: SecretCipher | null = null

function configFilePath(dir: string): string {
  return join(dir, 'ai-providers.json')
}

async function persist(): Promise<void> {
  if (!configPath) return
  const payload: ConfigFile = { providers, activeId }
  const tmp = `${configPath}.tmp`
  await fs.writeFile(tmp, JSON.stringify(payload, null, 2), { mode: 0o600 })
  await fs.rename(tmp, configPath)
  try {
    await fs.chmod(configPath, 0o600)
  } catch {
    // Windows 不支持 chmod，忽略
  }
}

async function load(): Promise<void> {
  if (!configPath) return
  try {
    const raw = await fs.readFile(configPath, 'utf8')
    const parsed = JSON.parse(raw) as Partial<ConfigFile>
    providers = Array.isArray(parsed.providers)
      ? parsed.providers.filter(
          (provider) =>
            provider &&
            typeof provider.id === 'string' &&
            typeof provider.presetId === 'string' &&
            typeof provider.baseUrl === 'string' &&
            typeof provider.model === 'string'
        )
      : []
    activeId = typeof parsed.activeId === 'string' ? parsed.activeId : ''
  } catch {
    providers = []
    activeId = ''
  }
}

export async function initAiConfig(dir: string, secretCipher: SecretCipher): Promise<void> {
  configPath = configFilePath(dir)
  cipher = secretCipher
  await fs.mkdir(dir, { recursive: true })
  await load()
}

export function listProvidersPublic(): AiProviderPublic[] {
  return providers.map(({ apiKeyEnc, ...provider }) => ({
    ...provider,
    hasKey: Boolean(apiKeyEnc)
  }))
}

export function getActiveProviderId(): string {
  return activeId
}

export function tryDecryptKey(provider: AiProviderConfig): string | null {
  if (!provider.apiKeyEnc || !cipher || !cipher.available()) return null
  try {
    return cipher.decrypt(Buffer.from(provider.apiKeyEnc, 'base64'))
  } catch {
    return null
  }
}

export function getProvider(id?: string): AiProviderConfig | null {
  if (id) return providers.find((provider) => provider.id === id) ?? null
  return (
    providers.find((provider) => provider.id === activeId) ??
    providers.find((provider) => Boolean(provider.apiKeyEnc)) ??
    null
  )
}

export async function saveProvider(
  input: AiProviderInput
): Promise<{ ok: boolean; error?: string; id?: string }> {
  const preset = findProviderPreset(input.presetId)
  const label = (input.label || preset?.label || '自定义模型').trim().slice(0, 30)
  const baseUrl = (input.baseUrl || preset?.baseUrl || '').trim().replace(/\/+$/, '')
  const model = (input.model || preset?.model || '').trim()
  const visionModel = (input.visionModel ?? preset?.visionModel ?? '').trim()
  if (!baseUrl) return { ok: false, error: '请填写接口地址' }
  if (!model) return { ok: false, error: '请填写模型名' }

  let apiKeyEnc: string | undefined
  const apiKey = input.apiKey?.trim()
  if (apiKey) {
    if (!cipher || !cipher.available()) {
      return { ok: false, error: '当前系统不支持安全存储，请检查系统凭据服务' }
    }
    apiKeyEnc = cipher.encrypt(apiKey).toString('base64')
  }

  const existing = input.id ? providers.find((provider) => provider.id === input.id) : undefined
  if (!existing && !apiKeyEnc) return { ok: false, error: '请填写 API Key' }
  if (existing) {
    existing.presetId = input.presetId
    existing.label = label
    existing.baseUrl = baseUrl
    existing.model = model
    existing.visionModel = visionModel
    if (apiKeyEnc) existing.apiKeyEnc = apiKeyEnc
  } else {
    const id = `ai_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`
    providers.push({
      id,
      presetId: input.presetId,
      label,
      baseUrl,
      model,
      visionModel,
      apiKeyEnc
    })
    if (!activeId) activeId = id
    await persist()
    return { ok: true, id }
  }
  await persist()
  return { ok: true, id: existing.id }
}

export async function deleteProvider(id: string): Promise<boolean> {
  const before = providers.length
  providers = providers.filter((provider) => provider.id !== id)
  if (providers.length === before) return false
  if (activeId === id) activeId = providers[0]?.id ?? ''
  await persist()
  return true
}

export async function setActiveProvider(id: string): Promise<boolean> {
  if (!providers.some((provider) => provider.id === id)) return false
  activeId = id
  await persist()
  return true
}
