import { timingSafeEqual } from 'node:crypto'
import type { ServerConfig } from './config.js'
import type { Repository } from './db/repository.js'
import { openSecret, sealSecret } from './soe/secret.js'

/**
 * 注册开关与邀请码的运行时解析。
 *
 * 规则：settings 优先（管理员在后台改过就以库里为准），没配过才回退环境变量。
 * overview、/admin/api/config、/v1/auth/register 共用同一份解析，避免页面显示
 * 已关闭、注册接口却还开着。
 */

export const ALLOW_REGISTRATION_KEY = 'allow_registration'
export const REGISTRATION_INVITE_KEY = 'registration_invite_code'

export type ConfigSource = 'settings' | 'env' | 'none'

export interface RegistrationConfig {
  registrationOpen: boolean
  /** 注册开关当前生效来源 */
  source: ConfigSource
  /** 邀请码明文，仅服务端内部使用，绝不下发 */
  inviteCode: string
  inviteConfigured: boolean
  inviteSource: ConfigSource
}

export function resolveRegistrationConfig(
  repo: Repository,
  config: ServerConfig
): RegistrationConfig {
  const storedOpen = repo.getSettingOrNull(ALLOW_REGISTRATION_KEY)
  const registrationOpen = storedOpen === null ? config.allowRegistration : storedOpen === '1'

  const storedInvite = repo.getSettingOrNull(REGISTRATION_INVITE_KEY)
  let inviteCode = ''
  let inviteSource: ConfigSource = 'none'
  if (storedInvite !== null) {
    inviteCode = openSecret(storedInvite, config.sessionSecret)
    inviteSource = 'settings'
  } else if (config.registrationInviteCode) {
    inviteCode = config.registrationInviteCode
    inviteSource = 'env'
  }

  return {
    registrationOpen,
    source: storedOpen === null ? 'env' : 'settings',
    inviteCode,
    inviteConfigured: Boolean(inviteCode),
    inviteSource
  }
}

/** 后台写入邀请码：加密入库，审计只记字段名不记明文 */
export function storeInviteCode(repo: Repository, config: ServerConfig, code: string): void {
  repo.setSetting(REGISTRATION_INVITE_KEY, sealSecret(code, config.sessionSecret))
}

export function clearInviteCode(repo: Repository): void {
  repo.setSetting(REGISTRATION_INVITE_KEY, '')
}

/** 邀请码比较走定长比较，避免按字符逐位泄露 */
export function inviteCodeMatches(provided: string, expected: string): boolean {
  if (!provided || !expected) return false
  const a = Buffer.from(provided)
  const b = Buffer.from(expected)
  return a.length === b.length && timingSafeEqual(a, b)
}
