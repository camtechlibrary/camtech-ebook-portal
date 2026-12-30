import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App.jsx'
import ErrorBoundary from './ErrorBoundary.jsx'
import './index.css'

// Khmer theme: the site is shown in Khmer (src/khmer.js). The words are loaded only when that theme is on.
const root = document.documentElement
let on = false, tries = 0
const language = async () => {
  const want = root.classList.contains('khmer')
  if (want === on) return
  on = want
  try { const km = await import('./khmer.js'); tries = 0; if (on) km.start(); else km.stop() }
  catch { on = false; if (tries++ < 4) setTimeout(language, 2500 * tries) }      // slow or no internet: English for now, and it tries again
}
new MutationObserver(language).observe(root, { attributes: true, attributeFilter: ['class'] })

const show = () => ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <ErrorBoundary><App /></ErrorBoundary>
  </React.StrictMode>,
)
language().finally(show)
