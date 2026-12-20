import { existsSync } from 'node:fs'
import Fastify from 'fastify'
import cors from '@fastify/cors'
import helmet from '@fastify/helmet'
import rateLimit from '@fastify/rate-limit'
import websocket from '@fastify/websocket'
import { loadConfig, type ServerConfig } from './config.js'
import { openDatabase } from './db/index.js'
import { Repository } from './db/repository.js'
import { RelayHub } from './relay/hub.js'
import { registerHealth } from './routes/health.js'
import { registerAuth } from './routes/auth.js'
import { registerFamily } from './routes/family.js'
import { registerSync } from './routes/sync.js'
import { registerMedia } from './routes/media.js'
import { registerDesktop } from './routes/desktop.js'
import { registerAdminAuth } from './routes/admin-auth.js'
import { registerAdminConsole } from './routes/admin-console.js'
import { registerDiagnostics } from './routes/diagnostics.js'
import { registerSpeech } from './routes/speech.js'
import { registerVoice } from './routes/voice.js'
import { registerUsage } from './routes/usage.js'
import { seedUsageSettings } from './usage/pricing.js'
import { registerSprout } from './routes/sprout.js'
import { registerMetrics } from './routes/metrics.js'
import { registerObservability } from './routes/observability.js'
import { HttpMetrics } from './observability/metrics.js'
import { createApmReporter } from './observability/apm.js'
import { RelayStats } from './observability/relay-stats.js'
import { createAlertMonitor } from './observability/alerts.js'
import type { SpeechRouteOptions } from './routes/speech.js'
import type { VoiceRouteOptions } from './routes/voice.js'

/** 单测注入点：语音上游调用可以换成假实现，生产环境不传 */
export interface BuildAppOptions {
  speech?: SpeechRouteOptions
  voice?: VoiceRouteOptions
}

export async function buildApp(config?: ServerConfig, options: BuildAppOptions = {}) {
  const cfg = config ?? loadConfig()
  const app = Fastify({
    logger: cfg.logger !== false,
    trustProxy: true,
    bodyLimit: 512 * 1024
  })

  const db = openDatabase(cfg.dbPath)
  const repo = new Repository(db)
  // 每次启动只补齐缺失项；用户清空后行仍在，不会被种子重新写回
  seedUsageSettings(repo, cfg)
  // 运行计数只留在进程内；事件走 Fastify 结构化日志（relay.ws.connection）
  const relayStats = new RelayStats({
    hashSalt: cfg.sessionSecret,
    onEvent: (payload) => app.log.info(payload, String(payload.event))
  })
  const hub = new RelayHub({ stats: relayStats })
  const metrics = new HttpMetrics()

  // 只记录路由模板与技术耗时；请求参数和业务内容不进入指标
  app.addHook('onResponse', async (request, reply) => {
    const route = (request.routeOptions as { url?: string } | undefined)?.url ?? 'unmatched'
    metrics.record(route, request.method, reply.statusCode, reply.elapsedTime)
  })

  const apm = createApmReporter({
    config: cfg.apm,
    metrics,
    logger: {
      info: (payload, message) => app.log.info(payload, message),
      warn: (detail, message) => app.log.warn(detail, message)
    }
  })

  // 最小告警：5xx 率 / 在线数为 0 / 磁盘超阈值；配置缺失时保持关闭（测试环境）
  const alerts = createAlertMonitor({
    config: cfg.alert,
    metrics,
    hub,
    dataDir: cfg.dataDir,
    logger: {
      warn: (detail, message) => app.log.warn(detail, message)
    }
  })

  await app.register(helmet)
  await app.register(cors, {
    origin: cfg.allowedOrigins.length ? cfg.allowedOrigins : true,
    exposedHeaders: ['etag']
  })
  await app.register(rateLimit, {
    max: 300,
    timeWindow: '1 minute'
  })
  await app.register(websocket)

  // 媒体上传直接把原始流交给中继，避免 Fastify 缓冲整个文件
  app.addContentTypeParser('application/octet-stream', (_request, payload, done) => {
    done(null, payload as unknown as object)
  })
  app.addContentTypeParser(/^image\//, (_request, payload, done) => {
    done(null, payload as unknown as object)
  })

  registerHealth(app)
  registerAuth(app, repo, cfg, hub)
  registerFamily(app, repo, hub)
  registerSync(app, repo, hub)
  registerMedia(app, repo, hub)
  registerDesktop(app, repo, hub)
  registerAdminAuth(app, repo, cfg)
  registerAdminConsole(app, repo, hub, cfg)
  registerDiagnostics(app, repo, cfg)
  registerMetrics(app, repo, cfg, metrics, hub)
  registerObservability(app, repo, cfg, metrics, hub, alerts)
  registerSpeech(app, repo, cfg, options.speech)
  // 语音对话（小芽）：腾讯云 ASR / TTS 代理，密钥留在服务端
  registerVoice(app, repo, cfg, options.voice)
  // 云资源用量：只统计上面四个语音入口，聚合表在服务端本地库
  registerUsage(app, repo, cfg)
  // 手机端小芽：把小芽的一轮对话转发到家里的电脑（密钥与数据都在那边）
  registerSprout(app, repo, hub)

  if (existsSync(cfg.adminUiDir)) {
    const staticPlugin = (await import('@fastify/static')).default
    await app.register(staticPlugin, {
      root: cfg.adminUiDir,
      prefix: '/admin/',
      index: 'index.html',
      decorateReply: false
    })
  }

  const cleanup = setInterval(() => {
    try {
      repo.cleanup()
      // 原始事件与按天聚合都留 180 天，清理口径一致
      repo.cleanupUsageEvents(180)
    } catch (error) {
      app.log.warn(error)
    }
  }, 60 * 60 * 1000)

  app.addHook('onReady', async () => {
    apm.start()
    alerts.start()
  })

  app.addHook('onClose', async () => {
    clearInterval(cleanup)
    alerts.stop()
    apm.stop()
    hub.closeAll()
    db.close()
  })

  return app
}
