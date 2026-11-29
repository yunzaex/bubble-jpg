import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

const require = createRequire(import.meta.url)
const visionPath = dirname(require.resolve('@mediapipe/tasks-vision'))

export default defineConfig(({ mode }) => ({
  plugins: [react(), tailwindcss()],
  resolve: { alias: { '@vision-wasm': join(visionPath, 'wasm') } },
  optimizeDeps: {
    // The runtime loads these files as classic scripts, so keep their asset imports intact.
    exclude: ['@vision-wasm'],
    include: ['@mediapipe/tasks-vision'],
  },
  cacheDir: mode === 'e2e' ? 'node_modules/.vite-e2e' : 'node_modules/.vite',
}))
