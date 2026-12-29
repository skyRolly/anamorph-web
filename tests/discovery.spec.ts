import { test, expect } from '@playwright/test'
import { PNG } from 'pngjs'
import { withRelease } from '../src/publication.ts'
import { release } from '../src/release.ts'
import { listen } from './audio.ts'
import { settle } from './browser.ts'

for (const [width, height] of [[1440, 900], [390, 844], [320, 568], [667, 320]]) test.describe(`${width} × ${height}`, () => {
  const touch = width < 1000
  test.use({ viewport: { width, height }, hasTouch: touch, reducedMotion: height === 320 ? 'reduce' : 'no-preference' })

  test('Features is the only header jump and Download returns to the platform buttons', async ({ page }) => {
    const probe = await listen(page)
    await page.goto('./')
    await page.evaluate(() => document.fonts.ready)
    const link = page.locator('nav a')
    const row = page.locator('details:has([data-demo=compare])')
    const play = row.locator('.play')
    await expect(link).toHaveText(['Features'])
    await expect(link).toHaveAttribute('href', '#features')
    await expect(link).toBeInViewport({ ratio: 1 })
    await expect(page.locator('#demo, [href="#demo"], .demo-tag')).toHaveCount(0)
    const brand = (await page.locator('.identity').boundingBox())!
    const nav = (await link.boundingBox())!
    const header = (await page.locator('.masthead').boundingBox())!
    expect(nav.x).toBeGreaterThan(brand.x + brand.width)
    expect(nav.x + nav.width).toBeCloseTo(header.x + header.width, 1)
    await (touch ? link.tap() : link.press('Enter'))
    await expect(page).toHaveURL(/#features$/)
    await expect(page.locator('#features-title')).toBeInViewport({ ratio: 1 })
    await expect(page.locator('details[open]')).toHaveCount(0)
    const summary = row.locator('summary')
    if (touch) await summary.tap()
    else {
      await page.keyboard.press('Tab')
      await expect(page.locator('#expand')).toBeFocused()
      for (let i = 0; i < 4; i++) await page.keyboard.press('Tab')
      await expect(summary).toBeFocused()
      await summary.press('Enter')
    }
    await expect(row.locator('[data-demo]')).toHaveAttribute('aria-busy', 'false', { timeout: 15_000 })
    await expect(play).toHaveAccessibleName('Play preset comparison')
    expect((await probe()).starts).toHaveLength(0)
    if (!touch) {
      await page.keyboard.press('Tab')
      await expect(play).toBeFocused()
      await page.keyboard.press('Shift+Tab')
      await expect(summary).toBeFocused()
    }
    await (touch ? play.tap() : play.press('Space'))
    await expect.poll(async () => (await probe()).peak).toBeGreaterThan(.001)
    await summary.click()
    await expect(row).not.toHaveAttribute('open')
    await expect(play).not.toHaveClass(/playing/)
    const download = page.locator('footer a[href="#download"]')
    await expect(download).toHaveText('Download')
    await download.click()
    await expect(page).toHaveURL(/#download$/)
    await expect(page.locator('.platforms')).toBeInViewport({ ratio: 1 })
    await expect(page.locator('.actions')).not.toHaveAttribute('inert')
    await page.goBack()
    await expect(page).toHaveURL(/#features$/)
    await expect(page.locator('details[open]')).toHaveCount(0)
    expect((await probe()).starts).toHaveLength(1)
  })
})

test('a retired fragment does not open a player on navigation, rotation or refresh', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('./#demo')
  await expect(page.locator('details[open]')).toHaveCount(0)
  await page.setViewportSize({ width: 844, height: 390 })
  await settle(page)
  await expect(page.locator('.masthead')).toBeInViewport({ ratio: 1 })
  await page.reload()
  await page.setViewportSize({ width: 390, height: 844 })
  await settle(page)
  await expect(page.locator('details[open]')).toHaveCount(0)
  await expect(page.locator('.masthead')).toBeInViewport({ ratio: 1 })
})

test('unavailable Web Audio keeps the product descriptions and ordinary navigation', async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(window, 'OfflineAudioContext', { value: undefined }))
  await page.goto('./#features')
  await expect(page.locator('nav a')).toHaveText(['Features'])
  const row = page.locator('details:has([data-demo=compare])')
  await row.locator('summary').click()
  await expect(row.locator('p').first()).toBeVisible()
  await expect(row.locator('.play')).toBeHidden()
})

test('the original frequency scale, grid and meter labels survive desktop and mobile resize', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  await page.addInitScript(() => {
    const readings: Record<string, number> = {}
    Reflect.set(window, 'scaleReadings', readings)
    const fill = CanvasRenderingContext2D.prototype.fillText
    CanvasRenderingContext2D.prototype.fillText = function (label, x, y, ...args) {
      if (/^(60|100|300|600|1k|3k|6k|10k|Hz|M|L|R|[+-]1)$/.test(label)) {
        const key = this.canvas.matches('.scope') ? 'meter ' + label : label
        readings[key] = parseFloat(this.font)
      }
      fill.call(this, label, x, y, ...args)
    }
  })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('./#features')
  await page.locator('#expand').click()
  await expect(page.locator('[data-demo][aria-busy=false]')).toHaveCount(3, { timeout: 15_000 })
  const scope = page.locator('.scope')
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 844 })
    await scope.scrollIntoViewIfNeeded()
    await settle(page)
    const readings = await page.evaluate(() => {
      const samples = Reflect.get(window, 'scaleReadings') as Record<string, number>
      const result = { ...samples }
      for (const key of Object.keys(samples)) delete samples[key]
      return result
    })
    for (const label of ['60', '100', '300', '600', '1k', '3k', '6k', '10k', 'Hz']) {
      expect(readings[label], width + ' ' + label).toBe(8.5)
    }
    for (const label of ['M', 'L', 'R']) expect(readings[label]).toBe(10)
    for (const label of ['meter +1', 'meter -1', 'meter L', 'meter R']) expect(readings[label]).toBe(8)
  }
  // A transient one-pixel resize must not send a negative radius to arc().
  await scope.evaluate((el: HTMLElement) => { el.style.width = '1px' })
  await settle(page)
  await scope.evaluate((el: HTMLElement) => { el.style.width = '' })
  await settle(page)
  expect(await scope.evaluate((el: HTMLCanvasElement) => el.width)).toBeGreaterThan(300)
  expect(errors).toEqual([])
})

test('a late approved capture keeps the Features landing in place', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  const simple = { src: '/src/approved/fixture.png', width: 1480, height: 740, alt: 'Simple view' } as const
  const capture = withRelease('<!-- captures -->', { ...release, captures: { simple } })
  await page.route('./', async route => {
    const response = await route.fetch()
    const body = (await response.text()).replace('<section id="features"', capture + '<section id="features"')
    await route.fulfill({ response, body })
  })
  let releaseImage!: () => void
  const wait = new Promise<void>(resolve => { releaseImage = resolve })
  await page.route('**/fixture.png', async route => {
    await wait
    await route.fulfill({ contentType: 'image/png', body: PNG.sync.write(new PNG(simple)) })
  })
  await page.goto('./#features')
  await page.evaluate(() => document.fonts.ready)
  await settle(page)
  const title = page.locator('#features-title')
  const image = page.getByAltText('Simple view')
  const before = (await title.boundingBox())!.y
  const box = (await image.boundingBox())!
  expect(box.width).toBeGreaterThan(300)
  expect(box.height).toBeCloseTo(box.width / 2, 0)
  releaseImage()
  await image.evaluate((el: HTMLImageElement) => el.decode())
  await settle(page)
  expect(Math.abs((await title.boundingBox())!.y - before)).toBeLessThan(1)
})
