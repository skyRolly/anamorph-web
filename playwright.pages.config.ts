import { defineConfig } from '@playwright/test'
import local from './playwright.config.ts'
import { pagesTarget } from './scripts/pages-target.ts'

// Both runs exercise the Pages subdirectory. Only the explicit live check
// omits Playwright's own server, and it verifies the expected commit in-page.
const { sha, url: remote } = pagesTarget()
const live = process.env.PAGES_LIVE === 'true'
const baseURL = live ? remote.href : new URL(remote.pathname, local.use!.baseURL!).href
const server = local.webServer!
if (Array.isArray(server)) throw new Error('Expected one production preview')

export default defineConfig({
  ...local,
  metadata: { commit: sha },
  use: { ...local.use, baseURL, trace: 'retain-on-failure' },
  webServer: live ? undefined : {
    ...server, command: server.command + ' --base ' + remote.pathname, url: baseURL,
  },
})
