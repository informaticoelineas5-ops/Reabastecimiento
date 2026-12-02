import React from 'react'
import ReactDOM from 'react-dom/client'
import App from '@/App.jsx'
import '@fontsource-variable/roboto'
import '@fontsource-variable/roboto-condensed'
import '@fontsource-variable/roboto-condensed/wght-italic.css'
import '@/index.css'
import { installGlobalErrorHandlers } from '@/utils/apiErrors'

import { installAuditorGuard } from '@/api/auditorGuard'

installGlobalErrorHandlers()
installAuditorGuard()

ReactDOM.createRoot(document.getElementById('root')).render(
  <App />
)
