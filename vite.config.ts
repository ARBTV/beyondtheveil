import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import path from 'path'

// For GitHub Pages project sites the app is served from
// https://<user>.github.io/<repo>/ so the build needs a matching base path.
// Set it via the BASE_PATH env var (the deploy workflow does this automatically).
// For user/org pages or custom domains, leave it unset to default to '/'.
const base = process.env.BASE_PATH || '/'

export default defineConfig({
  base,
  plugins: [react()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
})
