import { useCallback, useEffect, useState } from 'react'
import type { CloudAuthResult, CloudSyncState } from '@shared/sync/types'

export interface CloudSyncNotice {
  tone: 'ok' | 'error'
  text: string
}

export interface CloudSyncRegisterInput {
  serverUrl: string
  email: string
  password: string
  familyName: string
  inviteCode?: string
}

export interface CloudSyncLoginInput {
  serverUrl: string
  email: string
  password: string
  takeover?: boolean
}

export interface UseCloudSync {
  state: CloudSyncState | null
  busy: boolean
  notice: CloudSyncNotice | null
  clearNotice: () => void
  register: (input: CloudSyncRegisterInput) => Promise<CloudAuthResult>
  login: (input: CloudSyncLoginInput) => Promise<CloudAuthResult>
  logout: () => Promise<void>
  newPairCode: () => Promise<string | null>
  refreshDevices: () => Promise<void>
  revokeDevice: (deviceId: string) => Promise<void>
  setLanEnabled: (enabled: boolean) => Promise<void>
  authorizeFirewall: () => Promise<void>
  syncNow: () => Promise<void>
}

export function useCloudSync(): UseCloudSync {
  const api = window.babyAPI
  const [state, setState] = useState<CloudSyncState | null>(null)
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState<CloudSyncNotice | null>(null)

  useEffect(() => {
    if (!api?.cloudSyncGetState) return
    let alive = true
    void api
      .cloudSyncGetState()
      .then((next) => {
        if (alive) setState(next)
      })
      .catch(() => {})
    const unsubscribe = api.onCloudSyncState?.((next) => setState(next))
    return () => {
      alive = false
      unsubscribe?.()
    }
  }, [api])

  const run = useCallback(
    async (task: () => Promise<CloudSyncNotice | null>): Promise<boolean> => {
      setBusy(true)
      setNotice(null)
      try {
        const result = await task()
        if (result) setNotice(result)
        return result?.tone !== 'error'
      } catch (error) {
        setNotice({
          tone: 'error',
          text: error instanceof Error ? error.message : '操作失败，请稍后重试'
        })
        return false
      } finally {
        setBusy(false)
      }
    },
    []
  )

  const runAuth = useCallback(
    async (task: () => Promise<CloudAuthResult>): Promise<CloudAuthResult> => {
      setBusy(true)
      setNotice(null)
      try {
        const result = await task()
        if (result.ok) {
          setNotice({ tone: 'ok', text: '操作成功' })
        } else if (result.code !== 'desktop_exists') {
          // desktop_exists 由页面弹确认对话框，这里不自动设置错误提示
          setNotice({ tone: 'error', text: result.error ?? '操作失败' })
        }
        return result
      } catch (error) {
        const message = error instanceof Error ? error.message : '操作失败，请稍后重试'
        const result: CloudAuthResult = { ok: false, error: message }
        setNotice({ tone: 'error', text: message })
        return result
      } finally {
        setBusy(false)
      }
    },
    []
  )

  const register = useCallback(
    (input: CloudSyncRegisterInput) =>
      runAuth(async () => {
        const result = await api?.cloudSyncRegister?.(input)
        if (!result) return { ok: false, error: '当前环境不支持云端同步' }
        if (result.ok) setNotice({ tone: 'ok', text: '注册成功，电脑已上线' })
        return result
      }),
    [api, runAuth]
  )

  const login = useCallback(
    (input: CloudSyncLoginInput) =>
      runAuth(async () => {
        const result = await api?.cloudSyncLogin?.(input)
        if (!result) return { ok: false, error: '当前环境不支持云端同步' }
        if (result.ok) setNotice({ tone: 'ok', text: '登录成功，电脑已上线' })
        return result
      }),
    [api, runAuth]
  )

  const logout = useCallback(async () => {
    await run(async () => {
      await api?.cloudSyncLogout?.()
      return { tone: 'ok', text: '已退出云端同步' }
    })
  }, [api, run])

  const newPairCode = useCallback(async () => {
    let code: string | null = null
    await run(async () => {
      const result = await api?.cloudSyncNewPairCode?.()
      if (!result) return { tone: 'error', text: '当前环境不支持云端同步' }
      if (!result.ok || !result.code) {
        return { tone: 'error', text: result.error ?? '生成配对码失败' }
      }
      code = result.code
      return null
    })
    return code
  }, [api, run])

  const refreshDevices = useCallback(async () => {
    await run(async () => {
      await api?.cloudSyncRefreshDevices?.()
      return null
    })
  }, [api, run])

  const revokeDevice = useCallback(
    async (deviceId: string) => {
      await run(async () => {
        const result = await api?.cloudSyncRevokeDevice?.(deviceId)
        if (!result) return { tone: 'error', text: '当前环境不支持云端同步' }
        return result.ok
          ? { tone: 'ok', text: '已解绑，该设备需要重新配对' }
          : { tone: 'error', text: result.error ?? '解绑失败' }
      })
    },
    [api, run]
  )

  const setLanEnabled = useCallback(
    async (enabled: boolean) => {
      await run(async () => {
        await api?.cloudSyncSetLanEnabled?.(enabled)
        return null
      })
    },
    [api, run]
  )

  const authorizeFirewall = useCallback(async () => {
    await run(async () => {
      const result = await api?.cloudSyncAuthorizeFirewall?.()
      if (!result) return { tone: 'error', text: '当前环境不支持防火墙授权' }
      if (result.ok) return { tone: 'ok', text: '已放行防火墙，手机现在可以在局域网连接' }
      if (result.canceled) return { tone: 'error', text: '已取消管理员授权' }
      return { tone: 'error', text: result.error ?? '放行失败，请稍后重试' }
    })
  }, [api, run])

  const syncNow = useCallback(async () => {
    await run(async () => {
      await api?.cloudSyncSyncNow?.()
      return { tone: 'ok', text: '正在重新连接云端' }
    })
  }, [api, run])

  const clearNotice = useCallback(() => setNotice(null), [])

  return {
    state,
    busy,
    notice,
    clearNotice,
    register,
    login,
    logout,
    newPairCode,
    refreshDevices,
    revokeDevice,
    setLanEnabled,
    authorizeFirewall,
    syncNow
  }
}
