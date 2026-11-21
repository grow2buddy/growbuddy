import { ipcMain, safeStorage } from 'electron'
import type { AiChatRequest, AiChatResult, AiProviderInput, AiProviderPublic, AppData } from '../../shared/types'
import { findProviderPreset } from '../../shared/ai/providers'
import {
  deleteProvider,
  getActiveProviderId,
  getProvider,
  initAiConfig,
  listProvidersPublic,
  saveProvider,
  tryDecryptKey,
  type SecretCipher
} from './config'
import { createGateway } from './gateway'
import log from '../logger'

const logger = log.scope('ai')

interface InitAiOptions {
  userDataDir: string
  worksDir: () => string
  getData: () => AppData | null
}

const cipher: SecretCipher = {
  available: () => {
    try {
      return safeStorage.isEncryptionAvailable()
    } catch {
      return false
    }
  },
  encrypt: (text) => safeStorage.encryptString(text),
  decrypt: (buffer) => safeStorage.decryptString(buffer)
}

const chat = createGateway()
let initialized = false

function resolveMaxTokens(requested: number | undefined, cap: number | undefined): number {
  const value = Number.isFinite(requested) ? Math.floor(requested as number) : 1200
  const clamped = Math.max(1, value)
  return cap ? Math.min(clamped, cap) : clamped
}

function resolveProvider(providerId?: string) {
  const data = chatContext.getData()
  const preferred = providerId || data?.settings?.ai?.activeProviderId || getActiveProviderId()
  return getProvider(preferred) ?? getProvider()
}

const chatContext: { getData: () => AppData | null } = { getData: () => null }

export async function initAi(options: InitAiOptions): Promise<void> {
  chatContext.getData = options.getData
  await initAiConfig(options.userDataDir, cipher)
  logger.info('AI 配置初始化完成')
  if (initialized) return
  initialized = true

  ipcMain.handle('ai:list-providers', (): AiProviderPublic[] => listProvidersPublic())

  ipcMain.handle(
    'ai:save-provider',
    async (_event, input: AiProviderInput) => saveProvider(input)
  )

  ipcMain.handle('ai:delete-provider', async (_event, id: string) => deleteProvider(id))

  ipcMain.handle('ai:test-provider', async (_event, id: string) => {
    const provider = getProvider(id)
    if (!provider) return { ok: false, error: '找不到该模型配置' }
    const apiKey = tryDecryptKey(provider)
    if (!apiKey) return { ok: false, error: '该配置没有可用的 API Key' }
    const started = Date.now()
    const result = await chat({
      presetId: provider.presetId,
      baseUrl: provider.baseUrl,
      apiKey,
      model: provider.model,
      messages: [{ role: 'user', content: 'ping' }],
      worksDir: options.worksDir(),
      maxTokens: 8,
      temperature: 0,
      // 连通性测试不做重试，缩短等待时间
      timeoutMs: 20_000,
      maxRetries: 0
    })
    const latencyMs = Date.now() - started
    if (!result.ok) {
      logger.warn('模型连通性测试失败', {
        provider: provider.presetId,
        model: provider.model,
        latencyMs,
        error: result.error
      })
    }
    return {
      ok: result.ok,
      error: result.error,
      latencyMs: result.ok ? latencyMs : undefined
    }
  })

  ipcMain.handle('ai:chat', async (_event, input: AiChatRequest): Promise<AiChatResult> => {
    const data = chatContext.getData()
    if (data?.settings?.ai && !data.settings.ai.enabled) {
      return { ok: false, error: 'AI 功能未启用，请先在家长中心开启' }
    }
    const provider = resolveProvider(input.providerId)
    if (!provider) return { ok: false, error: '还没有配置模型厂商' }
    const apiKey = tryDecryptKey(provider)
    if (!apiKey) return { ok: false, error: '该模型配置缺少 API Key，请重新填写' }
    const settings = data?.settings?.ai
    const hasImages = (input.imagePaths?.length ?? 0) > 0
    if (hasImages && !data?.settings.assistant.allowImageToCloud) {
      return { ok: false, error: '作品图片上送未开启，请先在隐私设置中确认' }
    }
    const model = input.model ||
      (hasImages
        ? settings?.visionModel || provider.visionModel || provider.model
        : settings?.model || provider.model)
    const preset = findProviderPreset(provider.presetId)
    const maxTokens = resolveMaxTokens(
      input.maxTokens ?? settings?.maxTokens,
      hasImages ? preset?.visionMaxOutputTokens : undefined
    )
    const started = Date.now()
    const result = await chat({
      presetId: provider.presetId,
      baseUrl: provider.baseUrl,
      apiKey,
      model,
      messages: input.messages,
      imagePaths: input.imagePaths,
      worksDir: options.worksDir(),
      temperature: input.temperature ?? settings?.temperature ?? 0.4,
      maxTokens
    })
    if (!result.ok) {
      logger.warn('AI 聊天请求失败', {
        provider: provider.presetId,
        model,
        latencyMs: Date.now() - started,
        error: result.error
      })
    }
    return result
  })
}

export function shutdownAi(): void {
  if (!initialized) return
  ipcMain.removeHandler('ai:list-providers')
  ipcMain.removeHandler('ai:save-provider')
  ipcMain.removeHandler('ai:delete-provider')
  ipcMain.removeHandler('ai:test-provider')
  ipcMain.removeHandler('ai:chat')
  initialized = false
}
