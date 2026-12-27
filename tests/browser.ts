import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { test, type Page } from '@playwright/test'

export const viewports = [
  [1920, 1080], [1440, 900], [1366, 768], [1280, 720], [390, 844], [360, 800], [320, 568], [768, 1024],
  [820, 1180], [1024, 768], [1180, 820], [844, 390], [667, 320], [568, 320],
]

export async function settle(page: Page) {
  await page.evaluate(() => new Promise<void>(resolve =>
    requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(() => resolve())))))
}

export async function move(page: Page, p: number) {
  await page.evaluate(p => {
    const story = document.querySelector('.opening')!
    const stage = document.querySelector('.stage')!
    const travel = story.getBoundingClientRect().height - stage.getBoundingClientRect().height
    scrollTo(0, Math.round(p * travel))
  }, p)
  await settle(page)
}

export function capturePath(page: Page, name: string) {
  const { project } = test.info()
  const { width, height } = page.viewportSize()!
  const directory = join(project.outputDir, 'captures', project.name, `${width}x${height}`)
  mkdirSync(directory, { recursive: true })
  return join(directory, name + '.png')
}

export async function capture(page: Page, name: string, fullPage = false) {
  await page.screenshot({ path: capturePath(page, name), fullPage })
}
