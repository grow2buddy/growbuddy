import { Component, type ErrorInfo, type ReactNode } from 'react'
import type { RendererErrorReport } from '@shared/types'

/**
 * 界面兜底：任何页面组件抛错时，React 会把整棵树卸载掉，用户看到的就是白屏。
 * 这层错误边界负责把孩子能看懂的一句话、两个自救按钮（重新加载 / 打开日志）
 * 和技术细节留在原地，而不是把应用变成一块空白。
 *
 * 注意：边界只能接住渲染期的错误；事件处理和异步里的错误仍由
 * main.tsx 里的 window.onerror / unhandledrejection 记日志。
 */
interface Props {
  children: ReactNode
}

interface State {
  error: Error | null
}

export default class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null }

  static getDerivedStateFromError(error: Error): State {
    return { error }
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    try {
      const report: RendererErrorReport = {
        source: 'error',
        message: `[boundary] ${error.message || error.name}`,
        stack: `${error.stack ?? ''}\n--- component stack ---${info.componentStack ?? ''}`
      }
      window.babyAPI?.reportError?.(report)
    } catch {
      // 上报失败不能再抛，否则边界自己也会挂
    }
  }

  private reload = (): void => {
    window.location.reload()
  }

  private openLogs = (): void => {
    void window.babyAPI?.openLogsFolder?.()
  }

  private copyDetail = (): void => {
    const error = this.state.error
    const text = [error?.message, error?.stack].filter(Boolean).join('\n\n')
    if (!text) return
    void navigator.clipboard?.writeText(text).catch(() => undefined)
  }

  render(): ReactNode {
    const error = this.state.error
    if (!error) return this.props.children

    return (
      <div className="crash-screen" role="alert" aria-live="assertive">
        <div className="crash-card card">
          <div className="crash-emoji" aria-hidden="true">
            🌱
          </div>
          <h1>界面打了个小盹</h1>
          <p>刚才这一下没画出来。打卡和勋章都存在电脑里，重新加载通常就能接着用。</p>
          <div className="crash-actions">
            <button type="button" className="btn btn-primary" onClick={this.reload}>
              重新加载界面
            </button>
            <button type="button" className="btn btn-ghost" onClick={this.openLogs}>
              打开日志目录
            </button>
            <button type="button" className="btn btn-ghost" onClick={this.copyDetail}>
              复制错误信息
            </button>
          </div>
          <details className="crash-detail">
            <summary>技术细节</summary>
            <pre>{`${error.name}: ${error.message}\n\n${error.stack ?? '（没有堆栈）'}`}</pre>
          </details>
        </div>
      </div>
    )
  }
}
