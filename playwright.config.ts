import { env } from 'node:process'
import { defineConfig } from '@playwright/test'

const origin = 'http://127.0.0.1:5175'
const previewOrigin = 'http://127.0.0.1:5176'

export default defineConfig({
  testDir: './tests/browser',
  use: {
    baseURL: origin,
    channel: env.E2E_BROWSER_CHANNEL,
  },
  webServer: [{
    command: 'npm run dev -- --mode e2e --host 127.0.0.1 --port 5175 --strictPort --bypass-lock',
    url: origin,
  }, ...(env.E2E_CAMERA_FIXTURE ? [{
    command: 'npm run build && npm run preview -- --host 127.0.0.1 --port 5176 --strictPort',
    url: previewOrigin,
  }] : [])],
})
