import { createRoot } from 'react-dom/client'
import { App } from './App'
import './styles/base.css'
import './styles/polish.css'

const container = document.getElementById('root')
if (container) {
  createRoot(container).render(<App />)
}
