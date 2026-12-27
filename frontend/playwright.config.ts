import { defineConfig, devices } from '@playwright/test'

export default defineConfig({
  testDir: 'e2e',
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: process.env.E2E_BASE_URL ?? 'http://localhost:8080',
    timezoneId: 'Asia/Manila',
    reducedMotion: 'reduce', // no entrances and no live light, so every run sees the same page
    trace: 'retain-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
})
