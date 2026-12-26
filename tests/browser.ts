import { join } from 'node:path'
import { test, type Page } from '@playwright/test'

export async function settle(page: Page) {
  await page.evaluate(() => new Promise<void>(resolve =>
    requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(() => resolve())))))
}

export async function move(page: Page, p: number) {
  await page.evaluate(p => {
    const story = document.querySelector('.opening')!
    const stage = document.querySelector('.stage')!
    const travel = story.clientHeight - stage.clientHeight
    scrollTo(0, Math.round(p * travel))
  }, p)
  await settle(page)
}

export function capturePath(page: Page, name: string) {
  const { project } = test.info()
  const { width, height } = page.viewportSize()!
  return join(project.outputDir, 'captures', project.name, `${width}x${height}`, name + '.png')
}

export async function capture(page: Page, name: string, fullPage = false) {
  await page.screenshot({ path: capturePath(page, name), fullPage })
}
