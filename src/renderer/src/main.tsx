import React from 'react'
import ReactDOM from 'react-dom/client'
import type { RendererErrorReport } from '@shared/types'
import App from './App'
import { AppProvider } from './store'
import { initNativeBridge } from './lib/native'
import './styles.css'
import './styles/theme.css'

function reportError(source: RendererErrorReport['source'], error: unknown): void {
  const report: RendererErrorReport =
    error instanceof Error
      ? { source, message: error.message || error.name, stack: error.stack }
      : { source, message: typeof error === 'string' ? error : String(error) }
  window.babyAPI?.reportError?.(report)
}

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
    </React.StrictMode>
  )
})().catch((error) => {
  reportError('bootstrap', error)
  console.error('应用初始化失败', error)
})
