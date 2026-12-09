import { useEffect, useState } from 'react'
import type { AppUpdateState } from '@shared/types'
import Modal from './Modal'

export default function AppUpdatePrompt() {
  const [state, setState] = useState<AppUpdateState | null>(null)
  const [dismissedVersion, setDismissedVersion] = useState<string | null>(null)

  useEffect(() => {
    const api = window.babyAPI
    if (!api?.appUpdateGetState || !api.onAppUpdateState) return
    let alive = true
    const off = api.onAppUpdateState((next) => setState(next))
    void api.appUpdateGetState().then((next) => {
      if (alive) setState(next)
    }).catch(() => undefined)
    return () => {
      alive = false
      off()
    }
  }, [])

  const version = state?.latestVersion
  if (!state || !version || dismissedVersion === version) return null
  if (state.status !== 'ready' && state.status !== 'installing') return null

  const isMac = navigator.userAgent.includes('Mac')
  const installing = state.status === 'installing'
  const dismiss = () => setDismissedVersion(version)

  return (
    <Modal
      title={`新版本 v${version} 已就绪`}
      subtitle={`当前版本 v${state.currentVersion}`}
      onClose={dismiss}
      backdropClassName="app-update-backdrop"
      footer={
        <>
          <button type="button" className="btn btn-ghost" onClick={dismiss} disabled={installing}>
            稍后
          </button>
          {!isMac && (
            <button
              type="button"
              className="btn btn-ghost"
              disabled={installing}
              onClick={() => void window.babyAPI?.appUpdateOpenInstaller?.()}
            >
              手动运行安装包
            </button>
          )}
          <button
            type="button"
            className="btn btn-primary"
            disabled={installing}
            onClick={() => void window.babyAPI?.appUpdateInstall?.()}
          >
            {installing ? '正在启动安装…' : isMac ? '打开安装包并退出' : '重启并更新'}
          </button>
        </>
      }
    >
      <div className="app-update-prompt-content">
        <p>安装包已从 Gitee 发行版下载，并通过大小与 SHA-256 完整性校验。</p>
        {isMac ? (
          <div className="app-update-guide">
            <strong>macOS 替换步骤</strong>
            <ol>
              <li>应用退出后，在打开的 DMG 卷宗中将新版本拖入“应用程序”并替换。</li>
              <li>替换完成后，从“应用程序”重新打开宝贝快长大。</li>
            </ol>
          </div>
        ) : (
          <p>确认后应用会正常退出，静默覆盖安装并自动重新启动，已有数据与设置会保留。若静默更新被安全软件拦截，可点「手动运行安装包」在可见界面完成安装。</p>
        )}
        {state.notes && <div className="app-update-release-notes">{state.notes}</div>}
        {state.error && <p className="app-update-error">{state.error}</p>}
      </div>
    </Modal>
  )
}
