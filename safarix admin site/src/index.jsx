import React from 'react'
import { createRoot } from 'react-dom/client'
import { Provider } from 'react-redux'
import 'core-js'

import App from './App'
import store from './store'
import { SafarixProvider } from './context/SafarixContext'

createRoot(document.getElementById('root')).render(
  <Provider store={store}>
    <SafarixProvider>
      <App />
    </SafarixProvider>
  </Provider>,
)
