import { createRoot } from 'react-dom/client'
import { App } from './App'
import { initRum, RUM_REPORT_IDS } from '@shared/rum'
import './styles/base.css'
import './styles/polish.css'

initRum({
  reportId: RUM_REPORT_IDS.tv,
  channel: 'tv',
  platform: 'tv-web',
  version: '1.15.7'
})

const container = document.getElementById('root')
if (container) {
  createRoot(container).render(<App />)
}
