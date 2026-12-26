import { test, expect } from '@playwright/test'
import { move, settle } from './browser.ts'

test('preview identity, runtime assets, animation, Width and anchors', async ({ page, baseURL }, info) => {
  const root = new URL('./', baseURL).href
  const errors: string[] = []
  const resources = new Set<string>()
  page.on('pageerror', error => errors.push(error.message))
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()) })
  page.on('requestfailed', request => errors.push(`${request.url()} ${request.failure()?.errorText}`))
  page.on('response', response => {
    const type = response.request().resourceType()
    const mime = response.headers()['content-type'] || ''
    if (!response.ok() || !response.url().startsWith(root) ||
        (type === 'script' && !/javascript/.test(mime)) || (type === 'stylesheet' && !mime.includes('text/css'))) {
      errors.push(`${response.status()} ${mime} ${response.url()}`)
    }
    resources.add(type)
  })

  const response = await page.goto('./')
  expect(response?.status(), root).toBe(200)
  await expect(page).toHaveURL(root)
  await expect(page).toHaveTitle('Anamorph — Stereo imaging plug-in by RollyTech')
  await expect(page.locator('meta[name=robots]')).toHaveAttribute('content', 'noindex, nofollow')
  const commit = info.config.metadata.commit
  if (commit) await expect(page.locator('meta[name=anamorph-commit]'), root).toHaveAttribute('content', commit)

  await page.evaluate(() => document.fonts.ready)
  expect(await page.evaluate(() => [...document.fonts].some(f => f.family === 'Geist' && f.status === 'loaded'))).toBe(true)
  expect([...resources]).toEqual(expect.arrayContaining(['script', 'stylesheet', 'font']))
  await expect(page.locator('.opening')).toHaveClass(/motion/)
  await expect(page.locator('.stage')).toHaveCSS('position', 'sticky')
  await expect(page.locator('svg.still')).toHaveCount(4)
  await expect(page.locator('nav svg')).toBeVisible()

  // Sample actual luminous pixels. An initialized but blank canvas must fail.
  const light = () => page.locator('canvas').evaluate((canvas: HTMLCanvasElement) => {
    const { width, height } = canvas
    const rgba = canvas.getContext('2d')!.getImageData(0, 0, width, height).data
    let bright = 0
    for (let i = 0; i < rgba.length; i += 4) {
      if (rgba[i + 2] * rgba[i + 3] > 100 * 255) bright++
    }
    return bright
  })
  await move(page, 0)
  const mono = await light()
  expect(mono).toBeGreaterThan(100)
  await move(page, 0.43)
  await expect(page.locator('.stereo .words')).toHaveCSS('opacity', '1')
  expect(await light()).not.toBe(mono)
  await move(page, 1)
  await expect(page.locator('.axes')).toHaveCSS('opacity', '1')
  expect(await light()).toBeGreaterThan(100)

  await page.goto('./#study')
  await settle(page)
  const slider = page.getByRole('slider', { name: 'Width' })
  await expect(slider).toBeInViewport({ ratio: 1 })
  await expect(slider).toHaveValue('100')
  await slider.press('Home')
  await expect(page.locator('output')).toHaveText('0%')
  await settle(page)
  const narrow = await light()
  await slider.press('End')
  await expect(page.locator('output')).toHaveText('200%')
  await settle(page)
  expect(await light()).toBeGreaterThan(narrow)
  await page.getByRole('button', { name: 'Reset Width to 100%' }).click()
  await expect(slider).toHaveValue('100')

  await page.goto('./#features')
  await expect(page.locator('#features-title')).toBeInViewport()
  await page.getByRole('button', { name: 'Expand all' }).click()
  await expect(page.locator('.measure > details[open]')).toHaveCount(4)
  await page.getByRole('button', { name: 'Collapse all' }).click()
  await page.getByRole('link', { name: 'Back to top' }).click()
  await expect(page.locator('.masthead')).toBeInViewport()
  await page.getByRole('link', { name: 'Features' }).click()
  await expect(page).toHaveURL(root + '#features')
  expect(errors, `Unexpected errors at ${root}`).toEqual([])
})
