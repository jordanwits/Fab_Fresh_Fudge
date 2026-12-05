import React from 'react'
import ReactDOM from 'react-dom/client'
import { Analytics } from '@vercel/analytics/react'
import App from './App.jsx'
import FocalTool from './FocalTool.jsx'
import { setPreviewContent } from './data/live.js'
import './styles.css'

// `?focal` swaps in the dev-only photo framing tool. Remove this branch, the
// FocalTool import, and the focalBake plugin in vite.config.js when the
// framing is settled.
const params = new URLSearchParams(window.location.search)
const focalMode = params.has('focal')

// The dashboard's visual editor shows this page in a same-origin frame at
// /?editor and hands it the unsaved draft through this one function (see
// src/admin/visual/). Nothing else about the page changes; a visitor never
// gets the hook, and a page framed by another site can't be reached by it.
const inEditor = window.parent !== window && params.has('editor')
if (inEditor) window.__fffSetContent = setPreviewContent

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    {focalMode ? (
      <FocalTool />
    ) : (
      <>
        <App />
        {/* Vercel Web Analytics: cookieless page views. Public site only;
            the /admin/ entry deliberately doesn't load it. */}
        {inEditor ? null : <Analytics />}
      </>
    )}
  </React.StrictMode>
)
