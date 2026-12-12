import { Component, type ReactNode } from 'react'
import { reportProblem } from '../lib/reportProblem'

interface ErrorBoundaryState {
  error: Error | null
}

/**
 * 页面级错误边界：某个标签页渲染抛错时，只隔离该页内容，
 * 保留底部导航，并给出可重试的提示，避免整页卸载成黑屏。
 */
export default class ErrorBoundary extends Component<
  { children: ReactNode },
  ErrorBoundaryState
> {
  state: ErrorBoundaryState = { error: null }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { error }
  }

  componentDidCatch(error: Error): void {
    // 保留到控制台，便于在 WebView 调试日志里定位真实报错；
    // 同时记一笔，能连上电脑时回传给电脑端存档
    console.error('[GrowBuddy] 页面渲染失败：', error)
    reportProblem('render', error.message || '页面渲染失败', { stack: error.stack ?? '' })
  }

  private reset = (): void => {
    this.setState({ error: null })
  }

  render(): ReactNode {
    if (this.state.error) {
      return (
        <div className="empty-card">
          <p>这一页打开时出了点问题，稍后再试。</p>
          <div className="center">
            <button type="button" className="btn btn-primary" onClick={this.reset}>
              重试
            </button>
          </div>
        </div>
      )
    }
    return this.props.children
  }
}
