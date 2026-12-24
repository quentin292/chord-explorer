import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [react()],
  // Une seule cible : le Chromium livré avec Electron.
  build: { target: 'chrome150', chunkSizeWarningLimit: 2000 },
  server: { port: 5199, strictPort: true },
})
