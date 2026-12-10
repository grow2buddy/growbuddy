import React from 'react'
import ReactDOM from 'react-dom/client'
import type { RendererErrorReport } from '@shared/types'
import App from './App'
import AppUpdatePrompt from './components/AppUpdatePrompt'
import { AppProvider } from './store'
import { initNativeBridge } from './lib/native'
import { initRum, RUM_REPORT_IDS } from '@shared/rum'
import { installResourceFailureMonitor } from './lib/monitor/resourceFailure'
import './styles.css'
import './styles/theme.css'

/** index.html 里的启动页钩子，用来在首帧渲染后淡出，避免出现空白窗口 */
declare global {
  interface Window {
    hideBootSplash?: () => void
    failBootSplash?: (message?: string) => void
  }
}

function reportError(source: RendererErrorReport['source'], error: unknown): void {
  const report: RendererErrorReport =
    error instanceof Error
      ? { source, message: error.message || error.name, stack: error.stack }
      : { source, message: typeof error === 'string' ? error : String(error) }
  window.babyAPI?.reportError?.(report)
}

initRum({
  reportId: RUM_REPORT_IDS.desktop,
  channel: 'desktop',
  platform: navigator.platform || 'desktop-web',
  version: '1.15.7'
})

// 捕获 img / media / link / script 加载失败：写本地日志并上报腾讯云观测平台
installResourceFailureMonitor()

window.addEventListener('error', (event) => {
  reportError('error', event.error ?? event.message)
})

window.addEventListener('unhandledrejection', (event) => {
  reportError('unhandledrejection', event.reason)
})

void (async () => {
  await initNativeBridge()
  ReactDOM.createRoot(document.getElementById('root') as HTMLElement).render(
    <React.StrictMode>
      <AppProvider>
        <App />
      </AppProvider>
      <AppUpdatePrompt />
    </React.StrictMode>
  )
  // 等两帧，确保 React 的首屏内容已经画出来，再让启动页淡出，交接时不会闪白
  requestAnimationFrame(() => {
    requestAnimationFrame(() => window.hideBootSplash?.())
  })
})().catch((error) => {
  reportError('bootstrap', error)
  console.error('应用初始化失败', error)
  window.failBootSplash?.('启动遇到问题，请退出后重新打开')
})
