import { test, expect } from '@playwright/test'
import { PNG } from 'pngjs'
import { withRelease } from '../src/publication.ts'
import { release } from '../src/release.ts'
import { listen } from './audio.ts'
import { settle } from './browser.ts'

for (const [width, height] of [[1440, 900], [390, 844], [667, 320]]) test.describe(`${width} × ${height}`, () => {
  const touch = width < 1000
  test.use({ viewport: { width, height }, hasTouch: touch, reducedMotion: height === 320 ? 'reduce' : 'no-preference' })

  test('Audio demo opens only 04, respects explicit Play and can reopen the same fragment', async ({ page }) => {
    const probe = await listen(page)
    await page.goto('./')
    await page.evaluate(() => document.fonts.ready)
    const link = page.getByRole('link', { name: 'Audio demo' })
    const row = page.locator('#demo + details')
    const play = row.locator('.play')
    await expect(page.locator('details[open]')).toHaveCount(0)
    await expect(row.locator('.demo-tag')).toBeVisible()
    await expect(link).toBeInViewport({ ratio: 1 })
    const brand = (await page.locator('.identity').boundingBox())!
    const nav = (await page.locator('nav').boundingBox())!
    expect(nav.x).toBeGreaterThan(brand.x + brand.width)
    await (touch ? link.tap() : link.press('Enter'))
    await expect(page).toHaveURL(/#demo$/)
    await expect(page.locator('details[open]')).toHaveCount(1)
    await expect(row.locator('[data-demo]')).toHaveAttribute('aria-busy', 'false', { timeout: 15_000 })
    await expect(play).toBeInViewport({ ratio: 1 })
    if (height > 320) await expect(row.locator('.presets')).toBeInViewport({ ratio: 1 })
    expect((await probe()).starts).toHaveLength(0)
    if (!touch) {
      await page.keyboard.press('Tab')
      await expect(row.locator('summary')).toBeFocused()
      await page.keyboard.press('Tab')
      await expect(play).toBeFocused()
      await page.keyboard.press('Shift+Tab')
      await expect(row.locator('summary')).toBeFocused()
      await page.keyboard.press('Tab')
    }
    await (touch ? play.tap() : play.press('Space'))
    await expect.poll(async () => (await probe()).peak).toBeGreaterThan(.001)
    await row.locator('summary').click()
    await expect(row).not.toHaveAttribute('open')
    await expect(play).not.toHaveClass(/playing/)
    await page.evaluate(() => scrollTo(0, 0))
    await (touch ? link.tap() : link.press('Enter'))
    await expect(row).toHaveAttribute('open')
    await expect(play).toBeInViewport({ ratio: 1 })
    await expect(play).toHaveAccessibleName('Play preset comparison')
    expect((await probe()).starts).toHaveLength(1)
    if (width === 390) {
      // Following the header link starts from the shorter, collapsed page.
      await expect.poll(() => page.locator('#demo').evaluate(el => el.getBoundingClientRect().top)).toBeLessThan(16)
      await settle(page)
      await page.setViewportSize({ width: 844, height: 390 })
      await settle(page)
      await expect(play).toBeInViewport({ ratio: 1 })
      await page.setViewportSize({ width, height })
      await settle(page)
      await expect(play).toBeInViewport({ ratio: 1 })
    }
    await page.locator('footer a[href="#download"]').click()
    await expect(page.locator('.platforms')).toBeInViewport({ ratio: 1 })
    await expect(page.locator('.actions')).not.toHaveAttribute('inert')
    await page.goBack()
    await expect(page).toHaveURL(/#demo$/)
    await expect(row).toHaveAttribute('open')
    expect((await probe()).starts).toHaveLength(1)
  })
})

test('a cold demo link reserves the controls and survives rotation and refresh', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  let resume!: () => void
  const wait = new Promise<void>(resolve => { resume = resolve })
  await page.route('**/assets/demo-*.js', async route => { await wait; await route.continue() })
  const play = page.locator('[data-demo=compare] .play')
  const top = () => page.locator('#demo').evaluate(el => el.getBoundingClientRect().top)
  // Firefox and WebKit include this deliberately blocked module in the load event.
  await page.goto('./#demo', { waitUntil: 'domcontentloaded' })
  await expect(page.locator('#demo + details')).toHaveAttribute('open')
  await expect(play).toBeHidden()
  await page.waitForFunction(() => [...document.fonts].some(font => font.family === 'Geist' && font.status === 'loaded'))
  await settle(page)
  const pending = await top()
  resume()
  await expect(play).toBeVisible()
  await expect(play).toBeInViewport({ ratio: 1 })
  await expect(page.locator('.presets')).toBeInViewport({ ratio: 1 })
  expect(Math.abs(await top() - pending)).toBeLessThan(2)
  await page.setViewportSize({ width: 844, height: 390 })
  await expect(play).toBeInViewport({ ratio: 1 })
  await page.reload()
  await expect(play).toBeInViewport({ ratio: 1 })
  await expect(play).toHaveAccessibleName('Play preset comparison')
  await page.evaluate(() => scrollTo(0, 0))
  await settle(page)
  await page.setViewportSize({ width: 390, height: 844 })
  await settle(page)
  await expect(page.locator('.masthead')).toBeInViewport({ ratio: 1 })
})

test('unavailable Web Audio hides both invitations but keeps the product descriptions', async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(window, 'OfflineAudioContext', { value: undefined }))
  await page.goto('./#features')
  await expect(page.locator('nav [href="#demo"], .demo-tag').filter({ visible: true })).toHaveCount(0)
  const row = page.locator('#demo + details')
  await row.locator('summary').click()
  await expect(row.locator('p').first()).toBeVisible()
  await expect(row.locator('.play')).toBeHidden()
})

test('instrument labels clear the local spectrum and meter backgrounds at desktop and phone sizes', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  await page.addInitScript(() => {
    // Sample at the actual transformed text origin just before painting.
    // Canvas text is outside the DOM accessibility check.
    const readings: Record<string, { size: number, ratio: number }> = {}
    Reflect.set(window, 'scaleReadings', readings)
    const probe = document.createElement('canvas').getContext('2d', { willReadFrequently: true })!
    const light = (pixel: Uint8ClampedArray) => {
      const channel = (n: number) => n <= 10 ? n / 3294.6 : ((n / 255 + .055) / 1.055) ** 2.4
      return .05 + .2126 * channel(pixel[0]) + .7152 * channel(pixel[1]) + .0722 * channel(pixel[2])
    }
    const fill = CanvasRenderingContext2D.prototype.fillText
    CanvasRenderingContext2D.prototype.fillText = function (label, x, y, ...args) {
      if (/^(60|100|300|600|1k|3k|6k|10k|Hz|M|L|R|[+-]1)$/.test(label)) {
        const key = this.canvas.matches('.scope') ? 'meter ' + label : label
        const point = this.getTransform().transformPoint({ x, y })
        const bg = this.getImageData(point.x, point.y, 1, 1)
        probe.putImageData(bg, 0, 0)
        probe.fillStyle = this.fillStyle
        probe.globalAlpha = this.globalAlpha
        probe.fillRect(0, 0, 1, 1)
        const ratio = light(probe.getImageData(0, 0, 1, 1).data) / light(bg.data)
        readings[key] = { size: parseFloat(this.font), ratio: Math.min(ratio, readings[key]?.ratio ?? Infinity) }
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
      const samples = Reflect.get(window, 'scaleReadings') as Record<string, { size: number, ratio: number }>
      const result = { ...samples }
      for (const key of Object.keys(samples)) delete samples[key]
      return result
    })
    for (const label of ['60', '100', '300', '600', '1k', '3k', '6k', '10k', 'Hz', 'M', 'L', 'R',
      'meter +1', 'meter -1', 'meter L', 'meter R']) {
      expect(readings[label]?.size, width + ' ' + label).toBeGreaterThanOrEqual(11)
      expect(readings[label]?.ratio, width + ' ' + label).toBeGreaterThanOrEqual(4.5)
    }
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
