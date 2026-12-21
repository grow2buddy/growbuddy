import React from 'react'
import ReactDOM from 'react-dom/client'
import type { RendererErrorReport } from '@shared/types'
import App from './App'
import AppUpdatePrompt from './components/AppUpdatePrompt'
import ErrorBoundary from './components/ErrorBoundary'
import { AppProvider } from './store'
import { initNativeBridge } from './lib/native'
import { initRum, reportRumEvent, RUM_REPORT_IDS } from '@shared/rum'
import { APP_VERSION } from '@shared/version'
import { setSproutTelemetrySink } from '@shared/sprout'
import { installResourceFailureMonitor } from './lib/monitor/resourceFailure'
// 背诵倒计时 / 音量条：手机端共用同一份样式，保证两端观感一致
import '@shared/ui/recite-ui.css'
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
  version: APP_VERSION
})

// 小芽的角色事件接到 RUM（只报枚举与数字，台词与识别文本不上报）
setSproutTelemetrySink((event) => reportRumEvent(event))

// 捕获 img / media / link / script 加载失败：写本地日志并上报腾讯云观测平台
installResourceFailureMonitor()

window.addEventListener('error', (event) => {
  reportError('error', event.error ?? event.message)
})

window.addEventListener('unhandledrejection', (event) => {
  reportError('unhandledrejection', event.reason)
})

void (async () => {
  // 启动耗时埋点：脚本开始执行 = 打包产物已下载并解析完，能区分「读盘/解析」与「数据加载/渲染」
  const scriptStart = Date.now()
  const mark = (name: string, at = Date.now()): void => {
    try {
      window.babyAPI?.perfMark?.(name, at)
    } catch {
      // 埋点失败不影响启动
    }
  }
  mark('renderer-script-start', scriptStart)
  await initNativeBridge()
  mark('renderer-bridge-ready')
  ReactDOM.createRoot(document.getElementById('root') as HTMLElement).render(
    <React.StrictMode>
      <ErrorBoundary>
        <AppProvider>
          <App />
        </AppProvider>
        <AppUpdatePrompt />
      </ErrorBoundary>
    </React.StrictMode>
  )
  mark('renderer-mounted')
  // 等两帧，确保 React 的首屏内容已经画出来，再让启动页淡出，交接时不会闪白
  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      mark('renderer-painted')
      window.hideBootSplash?.()
    })
  })
})().catch((error) => {
  reportError('bootstrap', error)
  console.error('应用初始化失败', error)
  window.failBootSplash?.('启动遇到问题，请退出后重新打开')
})
