import { ipcMain, safeStorage } from 'electron'
import type {
  AiChatRequest,
  AiChatResult,
  AiProviderInput,
  AiProviderPublic,
  AppData,
  TokenUsageRecord
} from '../../shared/types'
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
  /** 记录一次成功的模型调用 Token 消耗 */
  recordUsage?: (record: TokenUsageRecord) => void | Promise<void>
  /** 读取指定时间之后的 Token 用量记录 */
  listUsage?: (since: string) => Promise<TokenUsageRecord[]>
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
let runtimeOptions: InitAiOptions | null = null

function resolveReasoningEffort(model: string): 'low' | undefined {
  // 智谱新一代 GLM（4.5 及以上）会强制思考，长图/长提示下容易耗尽输出预算，
  // 压低到 low 可以让正文有足够 token；老的 glm-4-flash / glm-4v-flash 不传该参数。
  return /^glm-(4\.[5-9]|5)/i.test(model) ? 'low' : undefined
}

function resolveMaxTokens(requested: number | undefined, cap: number | undefined): number {
  const value = Number.isFinite(requested) ? Math.floor(requested as number) : 1200
  const clamped = Math.max(1, value)
  return cap ? Math.min(clamped, cap) : clamped
}

/** 渲染层可传超时/重试，但只接受 5–120 秒与 0–1 次，避免异常参数拖住主进程 */
function resolveTimeout(requested: number | undefined): number | undefined {
  if (!Number.isFinite(requested)) return undefined
  return Math.min(120_000, Math.max(5_000, Math.floor(requested as number)))
}

function resolveRetries(requested: number | undefined): number | undefined {
  if (!Number.isFinite(requested)) return undefined
  return Math.min(1, Math.max(0, Math.floor(requested as number)))
}

function resolveProvider(providerId?: string) {
  const data = chatContext.getData()
  const preferred = providerId || data?.settings?.ai?.activeProviderId || getActiveProviderId()
  return getProvider(preferred) ?? getProvider()
}

const chatContext: { getData: () => AppData | null } = { getData: () => null }

export async function requestAiChat(
  input: AiChatRequest,
  overrides: { timeoutMs?: number; maxRetries?: number } = {}
): Promise<AiChatResult> {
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
  if (hasImages && !data?.settings?.assistant?.allowImageToCloud) {
    return { ok: false, error: '图片上送未开启，请先在隐私设置中确认' }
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
    worksDir: runtimeOptions?.worksDir() ?? '',
    temperature: input.temperature ?? settings?.temperature ?? 0.4,
    maxTokens,
    timeoutMs: overrides.timeoutMs ?? resolveTimeout(input.timeoutMs),
    maxRetries: overrides.maxRetries ?? resolveRetries(input.maxRetries),
    reasoningEffort: resolveReasoningEffort(model)
  })
  if (!result.ok) {
    logger.warn('AI 聊天请求失败', {
      provider: provider.presetId,
      model,
      latencyMs: Date.now() - started,
      error: result.error
    })
  } else if (!result.text?.trim()) {
    logger.warn('模型返回空内容', {
      provider: provider.presetId,
      model,
      finishReason: result.finishReason,
      tokens: result.usage?.outputTokens
    })
  } else if (result.usage) {
    const inputTokens = Math.max(0, Math.round(result.usage.inputTokens ?? 0))
    const outputTokens = Math.max(0, Math.round(result.usage.outputTokens ?? 0))
    const totalTokens = Math.max(
      0,
      Math.round(result.usage.totalTokens ?? inputTokens + outputTokens)
    )
    if (totalTokens > 0) {
      void runtimeOptions?.recordUsage?.({
        id: `usage_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
        at: new Date().toISOString(),
        providerId: provider.id,
        model: result.model || model,
        inputTokens,
        outputTokens,
        totalTokens
      })
    }
  }
  return result
}

export function hasUsableAiProvider(): boolean {
  try {
    const provider = resolveProvider()
    return Boolean(provider && tryDecryptKey(provider))
  } catch {
    return false
  }
}

export async function initAi(options: InitAiOptions): Promise<void> {
  chatContext.getData = options.getData
  runtimeOptions = options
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

  ipcMain.handle('ai:chat', async (_event, input: AiChatRequest): Promise<AiChatResult> =>
    requestAiChat(input)
  )

  ipcMain.handle('ai:token-usage', async (_event, since?: string) => {
    const from =
      typeof since === 'string' && Number.isFinite(Date.parse(since))
        ? since
        : new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString()
    if (!options.listUsage) return []
    try {
      return await options.listUsage(from)
    } catch (error) {
      logger.warn('读取 Token 用量失败', error)
      return []
    }
  })
}

export function shutdownAi(): void {
  if (!initialized) return
  ipcMain.removeHandler('ai:list-providers')
  ipcMain.removeHandler('ai:save-provider')
  ipcMain.removeHandler('ai:delete-provider')
  ipcMain.removeHandler('ai:test-provider')
  ipcMain.removeHandler('ai:chat')
  ipcMain.removeHandler('ai:token-usage')
  runtimeOptions = null
  initialized = false
}
