import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import {
  installAppUpdate,
  openAppInstallPermission,
  startAppUpdateSchedule,
  useAppUpdate
} from '../lib/appUpdate'

export default function AppUpdatePrompt() {
  const update = useAppUpdate()
  const [dismissedVersion, setDismissedVersion] = useState<string | null>(null)

  useEffect(() => startAppUpdateSchedule(), [])

  const version = update.latestVersion
  if (!update.supported || !version || dismissedVersion === version) return null
  if (update.status !== 'ready' && update.status !== 'installing') return null

  const installing = update.status === 'installing'
  const dismiss = () => setDismissedVersion(version)
  const install = () => {
    if (update.permissionRequired) {
      void openAppInstallPermission().catch(() => undefined)
    } else {
      void installAppUpdate()
    }
  }

  return createPortal(
    <div className="mobile-update-backdrop" onMouseDown={dismiss}>
      <section
        className="mobile-update-dialog"
        role="dialog"
        aria-modal="true"
        aria-label={`新版本 ${version} 已就绪`}
        onMouseDown={(event) => event.stopPropagation()}
      >
        <header className="mobile-update-head">
          <div>
            <p>应用更新</p>
            <h2>新版本 v{version} 已就绪</h2>
          </div>
          <button type="button" className="mobile-update-close" onClick={dismiss} aria-label="稍后">
            ×
          </button>
        </header>
        <div className="mobile-update-body">
          <p>当前 v{update.currentVersion}，安装包已下载并通过完整性校验。</p>
          <div className="mobile-update-progress" aria-label="下载完成">
            <span style={{ width: '100%' }} />
          </div>
          <small>下载完成 · {(update.downloadedBytes / 1024 / 1024).toFixed(1)} MB</small>
          {update.notes && <div className="mobile-update-notes">{update.notes}</div>}
          <p>接下来请在系统安装界面确认；如果取消，可以稍后重新安装。</p>
          {update.permissionRequired && (
            <p className="mobile-update-warning">请先允许本应用安装未知应用，授权返回后再点击“安装更新”。</p>
          )}
          {update.error && (
            <p className={update.installLaunched ? 'mobile-update-info' : 'mobile-update-error'}>
              {update.error}
            </p>
          )}
        </div>
        <footer className="mobile-update-actions">
          <button type="button" className="btn btn-ghost" onClick={dismiss} disabled={installing}>
            稍后
          </button>
          <button type="button" className="btn btn-primary" onClick={install} disabled={installing}>
            {installing ? '正在打开…' : update.permissionRequired ? '去授权安装' : '安装更新'}
          </button>
        </footer>
      </section>
    </div>,
    document.body
  )
}
