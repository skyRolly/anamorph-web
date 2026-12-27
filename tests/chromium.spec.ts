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
    await expect(page.locator('[data-demo=compare]')).toHaveAttribute('aria-busy', 'false')
    await page.getByRole('radio', { name: 'Vocal Air' }).check()
    await expect(page.locator('.scope-preset option:checked')).toHaveText('Vocal Air')
    expect(await page.evaluate(() => document.body.scrollWidth)).toBe(720)
  } finally {
    await context.close()
  }
})

test('a touch drag off a bare split line removes its own band after narrowing', async ({ browser, baseURL }) => {
  const page = await browser.newPage({
    baseURL, hasTouch: true, viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce',
  })
  try {
    await page.goto('./#features')
    await page.locator('details:has([data-demo=bands]) summary').click()
    const plot = page.locator('.plot')
    const splits = plot.locator('.split')
    const input = plot.locator('.frequency')
    await expect(splits).toHaveCount(3)
    expect(Math.round((await plot.boundingBox())!.width)).toBe(904)
    await splits.first().press('Enter')
    await input.fill('20 kHz')
    await input.press('Enter')
    await splits.first().blur()
    await page.setViewportSize({ width: 390, height: 844 })
    await plot.evaluate(el => el.scrollIntoView({ block: 'center' }))
    await settle(page)
    const box = (await plot.boundingBox())!
    expect(Math.round(box.width)).toBe(339)
    // The first line is at x ≈ 304, under the last readout when it is shown.
    const pin = (await splits.first().boundingBox())!
    const x = pin.x + pin.width / 2, bottom = box.y + box.height
    const touch = await page.context().newCDPSession(page)
    await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y: bottom - 15 }] })
    await touch.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: bottom + 70 }] })
    await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    await expect(splits).toHaveCount(2)
    await expect(splits.first()).toHaveAttribute('aria-valuenow', '15121.99')
    await expect(splits.last()).toHaveAttribute('aria-valuenow', '20000')
    await expect(plot.locator('.width').last()).toHaveAttribute('aria-valuenow', '125')
  } finally {
    await page.close()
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
    await expect(page.locator('.stage canvas')).toHaveAttribute('width', '780')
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
    const plot = page.locator('.plot')
    await expect(page.locator('[data-demo=bands]')).toHaveAttribute('aria-busy', 'false')
    await expect(page.locator('.panel[style*="overflow: clip"]')).toHaveCount(0)
    await plot.evaluate(el => el.scrollIntoView({ block: 'center' }))
    await settle(page)
    const box = (await plot.boundingBox())!
    const split = page.getByRole('slider', { name: 'Split 2 frequency' })
    const rect = (await split.boundingBox())!
    const x = rect.x + rect.width / 2, y = rect.y + rect.height / 2
    const scroll = await page.evaluate(() => scrollY)
    await drag(x, y, 22, 0)
    await expect(split).not.toHaveAttribute('aria-valuenow', '800')
    expect(await page.evaluate(() => scrollY)).toBe(scroll)
    const label = box.y + box.height - 15
    for (let i = 0; i < 2; i++) await page.touchscreen.tap(x + 22, label)
    const input = page.getByRole('textbox', { name: 'Split frequency' })
    await expect(input).toBeFocused()
    await expect(input).toHaveJSProperty('selectionStart', 0)
    await expect(input).toHaveJSProperty('selectionEnd', (await input.inputValue()).length)
    await page.keyboard.type('800')
    await input.press('Enter')
    await expect(split).toHaveAttribute('aria-valuenow', '800')
    await drag(x, y, 0, -85)
    await expect(page.locator('.split')).toHaveCount(2)
    await page.touchscreen.tap(x, box.y + 45)
    await expect(page.locator('.split')).toHaveCount(3)
    await page.touchscreen.tap(box.x + 13, box.y + box.height - 30)
    await expect(page.locator('.split')).toHaveCount(2)
    const band = page.getByRole('slider', { name: 'Band 1 width' })
    const knob = (await band.boundingBox())!
    await drag(knob.x + knob.width / 2, knob.y + knob.height / 2, 0, -23)
    expect(Number(await band.getAttribute('aria-valuenow'))).toBeGreaterThan(100)
    const solo = page.getByRole('button', { name: 'Solo band 2' })
    await solo.tap()
    await expect(solo).toHaveAttribute('aria-pressed', 'true')

    // A transient touch selection can disappear again on release.
    const selection = await page.evaluateHandle(() => {
      const state = { started: false }
      document.addEventListener('selectstart', () => { state.started = true }, { once: true })
      return state
    })
    const header = (await page.locator('.module-head').boundingBox())!
    for (const x of [header.x + 30, header.x + header.width - 12]) {
      const y = header.y + header.height / 2
      await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] })
      await page.waitForTimeout(800) // Hold on the module title, then the On label.
      await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    }
    expect(await selection.jsonValue()).toEqual({ started: false })

    await page.goto('./#download')
    await settle(page)
    await expect(page.locator('.actions')).toHaveCSS('opacity', '1')
    await expect(page.locator('.platforms')).toBeInViewport({ ratio: 1 })
    await capture(page, '13-touch-3x')
  } finally {
    await page.close()
  }
})
