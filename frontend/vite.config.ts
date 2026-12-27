import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

// changeOrigin is left unset so admin CSRF sees the browser's host.
const backend = 'http://localhost:8000'

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: { '/api': backend, '/admin': backend, '/static': backend, '/media': backend },
  },
  test: {
    environment: 'jsdom',
    include: ['src/**/*.test.{ts,tsx}'],
    setupFiles: ['src/test-setup.ts'],
    css: false,
  },
})
