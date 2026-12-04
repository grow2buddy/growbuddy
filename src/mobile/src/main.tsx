import { createRoot } from 'react-dom/client'
import App from './App'
import AppUpdatePrompt from './components/AppUpdatePrompt'
import './styles.css'
import './styles/polish.css'
import './styles/confirm.css'

const container = document.getElementById('root')
if (container) {
  createRoot(container).render(
    <>
      <App />
      <AppUpdatePrompt />
    </>
  )
}
