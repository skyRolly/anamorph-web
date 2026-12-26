import { existsSync } from 'node:fs'
import { defineConfig } from '@playwright/test'

const url = 'http://127.0.0.1:4173'
const chromium = process.env.CHROMIUM_PATH ?? (existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined)

export default defineConfig({
  testDir: './tests',
  testMatch: '**/*.spec.ts',
  timeout: 45_000,
  workers: 2,
  reporter: 'list',
  use: {
    baseURL: url,
    viewport: { width: 1440, height: 900 },
    screenshot: 'only-on-failure',
  },
  projects: [
    { name: 'chromium', use: { browserName: 'chromium', launchOptions: { executablePath: chromium } } },
    { name: 'firefox', testIgnore: '**/chromium.spec.ts', use: { browserName: 'firefox' } },
    {
      name: 'webkit',
      testIgnore: '**/chromium.spec.ts',
      use: { browserName: 'webkit', launchOptions: { executablePath: process.env.WEBKIT_PATH } },
    },
  ],
  webServer: {
    command: 'npm run preview -- --host 127.0.0.1 --port 4173 --strictPort',
    url,
    reuseExistingServer: false,
    gracefulShutdown: { signal: 'SIGINT', timeout: 5_000 }, // Let Vite release its preview lock.
  },
})
