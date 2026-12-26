import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { test, expect, chromium } from '@playwright/test'
import { capture, capturePath, move, settle } from './browser.ts'

test('a real 200% Chromium zoom reflows text and keeps the opening, Width and index usable', async ({ baseURL }, info) => {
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
    await page.goto('./')
    await page.evaluate(() => document.fonts.ready)
    expect(await page.evaluate(() => [innerWidth, innerHeight, devicePixelRatio])).toEqual([720, 450, 2])
    await expect(page.locator('.mono .words')).toBeInViewport({ ratio: 1 })
    await capture(page, '12-zoom-200')
    await move(page, 0.85)
    await expect(page.locator('.mark .conclusion')).toHaveCSS('opacity', '1')
    await expect(page.locator('.mark .conclusion')).toBeInViewport({ ratio: 1 })
    await page.locator('#width').focus()
    await page.keyboard.press('Home')
    await expect(page.locator('output')).toHaveText('0%')
    await expect(page.locator('#width')).toBeInViewport({ ratio: 1 })
    await page.goto('./#features')
    await page.locator('#expand').click()
    await page.locator('.settings summary').click()
    expect(await page.evaluate(() => document.body.scrollWidth)).toBe(720)
  } finally {
    await context.close()
  }
})

test('a touch swipe scrolls the page and touch dragging Width leaves the page in place', async ({ browser, baseURL }) => {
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
    await move(page, 0.43)
    await expect(page.locator('.stereo .words')).toHaveCSS('opacity', '1')
    await page.getByRole('link', { name: 'Features' }).tap()
    await expect(page.locator('#features-title')).toBeInViewport()
    await page.locator('.measure > details > summary').first().tap()
    await expect(page.getByText('Velvet Noise')).toBeVisible()
    await page.locator('#features').screenshot({ path: capturePath(page, '14-features-touch') })
    await page.goto('./#study')
    await settle(page)
    const width = page.getByRole('slider')
    await expect(width).toBeInViewport({ ratio: 1 })
    const box = (await width.boundingBox())!
    const y = await page.evaluate(() => scrollY)
    await drag(box.x + box.width / 2, box.y + box.height / 2, box.width / 2 - 2, 0)
    await expect(width).toHaveValue('200')
    expect(await page.evaluate(() => scrollY)).toBe(y)
    await page.getByRole('button', { name: 'Reset Width to 100%' }).tap()
    await expect(width).toHaveValue('100')
    await settle(page)
    await capture(page, '13-touch-3x')
  } finally {
    await page.close()
  }
})
