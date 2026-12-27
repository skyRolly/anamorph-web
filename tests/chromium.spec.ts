import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { test, expect, chromium } from '@playwright/test'
import { PNG } from 'pngjs'
import { capture, capturePath, move, settle } from './browser.ts'

test('a real 200% Chromium zoom reflows text and keeps the opening, downloads and index usable', async ({ baseURL }, info) => {
  // The zoom is a browser preference on an isolated test profile. Setting
  // the device scale factor alone would only change the screenshot density.
  const profile = info.outputPath('zoom-profile')
  await mkdir(join(profile, 'Default'), { recursive: true })
  const level = Math.log(2) / Math.log(1.2)
  await writeFile(join(profile, 'Default', 'Preferences'), JSON.stringify({
    partition: { default_zoom_level: { x: level } }, profile: { default_zoom_level: level },
  }))
  const executablePath = info.project.use.launchOptions?.executablePath
  const context = await chromium.launchPersistentContext(profile, {
    baseURL, executablePath, channel: executablePath ? undefined : 'chromium',
    viewport: { width: 1440, height: 900 },
  })
  try {
    const page = context.pages()[0]
    const cdp = await context.newCDPSession(page)
    async function captureZoom(name: string, selector: string) {
      await settle(page)
      const label = page.locator(selector)
      await expect(label).toBeInViewport({ ratio: 1 })
      const box = (await label.boundingBox())!
      // With real browser zoom a CSS-page clip can miss the viewport after
      // scrolling. Read the compositor surface directly and verify label ink.
      const { data } = await cdp.send('Page.captureScreenshot', { captureBeyondViewport: false })
      const bytes = Buffer.from(data, 'base64')
      const png = PNG.sync.read(bytes)
      expect([png.width, png.height]).toEqual([1440, 900])
      let ink = 0
      for (let y = Math.ceil(box.y * 2); y < (box.y + box.height) * 2; y++) {
        for (let x = Math.ceil(box.x * 2); x < (box.x + box.width) * 2; x++) {
          if (png.data[(y * png.width + x) * 4] > 145) ink++
        }
      }
      expect(ink, selector).toBeGreaterThan(100)
      await writeFile(capturePath(page, name), bytes)
    }
    await page.goto('./')
    await page.evaluate(() => document.fonts.ready)
    expect(await page.evaluate(() => [innerWidth, innerHeight, devicePixelRatio])).toEqual([720, 450, 2])
    await captureZoom('12-zoom-200', '.mono .words')
    await move(page, 0.645)
    await expect(page.locator('.mark .conclusion')).toHaveCSS('opacity', '1')
    await captureZoom('12-zoom-200-mark', '.mark .conclusion')
    await page.goto('./#download')
    await expect(page.locator('.actions')).toHaveCSS('opacity', '1')
    await expect(page.locator('.icon')).toBeInViewport({ ratio: 1 })
    await expect(page.locator('.platforms')).toBeInViewport({ ratio: 1 })
    await captureZoom('21-zoom-200-downloads', '#name')
    await page.goto('./#features')
    await captureZoom('21-zoom-200-features', '#features-title')
    await page.locator('#expand').click()
    await page.locator('.settings summary').click()
    expect(await page.evaluate(() => document.body.scrollWidth)).toBe(720)
  } finally {
    await context.close()
  }
})

test('touch swipe drives the reveal and first taps operate native navigation and disclosures', async ({ browser, baseURL }) => {
  const page = await browser.newPage({
    baseURL, isMobile: true, hasTouch: true, deviceScaleFactor: 3, viewport: { width: 390, height: 844 },
  })
  try {
    await page.goto('./')
    await page.evaluate(() => document.fonts.ready)
    await settle(page)
    // The backing store is capped at 2× on a 3× screen.
    await expect(page.locator('canvas')).toHaveAttribute('width', '780')
    const touch = await page.context().newCDPSession(page)
    async function drag(x: number, y: number, dx: number, dy: number) {
      await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] })
      for (let i = 1; i <= 12; i++) {
        await touch.send('Input.dispatchTouchEvent', {
          type: 'touchMove', touchPoints: [{ x: x + dx * i / 12, y: y + dy * i / 12 }],
        })
      }
      await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    }
    await drag(190, 660, 0, -375)
    await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(200)
    await page.touchscreen.tap(190, 408)
    await move(page, 0.32)
    await expect(page.locator('.stereo .words')).toHaveCSS('opacity', '1')
    await page.getByRole('link', { name: 'Features' }).tap()
    await expect(page.locator('#features-title')).toBeInViewport()
    await page.locator('.measure > details > summary').first().tap()
    await expect(page.locator('.algorithms').getByText('Velvet Noise')).toBeVisible()
    await expect(page.locator('.panel[style*="overflow: clip"]')).toHaveCount(0)
    await page.locator('#features').screenshot({ path: capturePath(page, '14-features-touch') })
    await page.locator('.measure > details > summary').nth(1).tap()
    await expect(page.locator('.measure > details[open]')).toHaveCount(2)
    await page.goto('./#download')
    await settle(page)
    await expect(page.locator('.actions')).toHaveCSS('opacity', '1')
    await expect(page.locator('.platforms')).toBeInViewport({ ratio: 1 })
    await capture(page, '13-touch-3x')
  } finally {
    await page.close()
  }
})
