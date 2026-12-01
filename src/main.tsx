import '@fontsource/fascinate/latin-400.css'
import '@fontsource-variable/inter'
import '@fontsource/rokkitt/latin-400.css'
import '@fontsource/rokkitt/latin-500.css'
import 'pretendard/dist/web/variable/pretendardvariable.css'
import './style.css'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './app/App'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
