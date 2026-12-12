import { createRoot } from 'react-dom/client'
import { App } from './App'
import { initRum, RUM_REPORT_IDS } from '@shared/rum'
import { installClientLogHooks } from './reportLog'
import './styles/base.css'
import './styles/polish.css'
import './styles/board.css'
import './styles/study.css'
import './styles/tvfix.css'

initRum({
  reportId: RUM_REPORT_IDS.tv,
  channel: 'tv',
  platform: 'tv-web',
  version: '1.15.7'
})

installClientLogHooks()

const container = document.getElementById('root')
if (container) {
  createRoot(container).render(<App />)
}
