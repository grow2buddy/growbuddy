/**
 * AI 伙伴首页（桌面端）容器。
 *
 * 与其它一级页面共用同一套壳层与主题：顶栏、页面卡片、底栏都不做页面专属覆写，
 * 页面本身只有一块对话主区（大芽形象 + 今日安排卡 + 消息流 + 输入栏），
 * 资产展示（勋章 / 零花钱 / 星能）在顶栏由 AssetHud 补齐。
 *
 * 本组件不重复挂载常驻小芽：全局 SproutCompanion 已在 App.tsx 唯一实例化，
 * 首页内出现的小芽形象仅为展示组件。
 */
import BuddyChatPanel from './BuddyChatPanel'

interface BuddyHomeProps {
  /** 跳打卡页（安排卡「开始 / 打卡」使用） */
  onGoHome: () => void
}

export default function BuddyHome({ onGoHome }: BuddyHomeProps) {
  return (
    <section className="buddy-home" aria-label="GrowBuddy 首页">
      <div className="buddy-main" data-testid="buddy-main">
        <BuddyChatPanel onGoHome={onGoHome} />
      </div>
    </section>
  )
}
