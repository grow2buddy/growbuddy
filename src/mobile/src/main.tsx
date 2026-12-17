import { createRoot } from 'react-dom/client'
import App from './App'
import AppUpdatePrompt from './components/AppUpdatePrompt'
import { initRum, reportRumEvent, RUM_REPORT_IDS } from '@shared/rum'
import { setSproutTelemetrySink } from '@shared/sprout'
import { platformLabel } from './lib/native'
import { loadMobileVersion } from './lib/version'
import { installProblemHooks } from './lib/reportProblem'
import './styles.css'
import './styles/polish.css'
import './styles/confirm.css'
import './styles/poem.css'
import './habits.css'
import './badges.css'
import './themes.css'
import './styles/sprout.css'

// 小芽的角色事件接到 RUM（只报枚举与数字，台词与识别文本不上报）
setSproutTelemetrySink((event) => reportRumEvent(event))

void loadMobileVersion().then((version) => {
  initRum({
    reportId: RUM_REPORT_IDS.mobile,
    channel: 'mobile',
    platform: platformLabel(),
    version
  })
})

installProblemHooks()

const container = document.getElementById('root')
if (container) {
  createRoot(container).render(
    <>
      <App />
      <AppUpdatePrompt />
    </>
  )
}
