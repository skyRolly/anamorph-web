import { test, expect, type Page } from '@playwright/test'
import { AxeBuilder } from '@axe-core/playwright'
import { capture, capturePath, move, settle } from './browser.ts'

async function open(page: Page, hash = '') {
  await page.goto('./' + hash)
  await page.evaluate(() => document.fonts.ready)
  await settle(page)
}

async function noOverflow(page: Page) {
  const results = await page.evaluate(() => {
    const width = document.documentElement.clientWidth
    const copy = document.querySelectorAll<HTMLElement>(
      '.brand, .category, nav a, .caption, .conclusion, .words, .feature, .summary, .track, .formats, .section-head, .detail p',
    )
    return {
      overflow: document.documentElement.scrollWidth - width,
      clipped: [...copy].filter(el => {
        if (!el.checkVisibility()) return false
        const rect = el.getBoundingClientRect()
        return rect.width && (rect.left < -0.5 || rect.right > width + 0.5 || el.scrollWidth > Math.ceil(rect.width) + 1)
      }).map(el => el.textContent?.trim()),
    }
  })
  expect(results).toEqual({ overflow: 0, clipped: [] })
}

async function measureTrace(page: Page) {
  await settle(page)
  return page.evaluate(() => {
    const canvas = document.querySelector('canvas')!
    const { width, height } = canvas
    const data = canvas.getContext('2d')!.getImageData(0, 0, width, height).data
    let left = width, right = 0, top = height, bottom = 0
    for (let i = 0; i < data.length; i += 4) {
      // Exclude the graticule, axis lettering and near-transparent points.
      if (data[i + 3] < 9 || data[i + 2] < 115 || data[i + 2] < 1.5 * data[i]) continue
      const x = i / 4 % width
      const y = Math.floor(i / 4 / width)
      left = Math.min(x, left)
      right = Math.max(x, right)
      top = Math.min(y, top)
      bottom = Math.max(y, bottom)
    }
    const rect = canvas.getBoundingClientRect()
    return {
      span: right - left + 1,
      top: rect.top + top * rect.height / height,
      bottom: rect.top + bottom * rect.height / height,
    }
  })
}

for (const [width, height] of [[1440, 900], [390, 844], [667, 320]]) {
  test(`keyboard access, Width and reset at ${width} × ${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height })
    await open(page)
    const slider = page.getByRole('slider', { name: 'Width' })
    const reset = page.getByRole('button', { name: 'Reset Width to 100%' })
    await page.keyboard.press('Tab')
    await expect(page.locator('.skip')).toBeFocused()
    await expect(page.locator('.skip')).toBeInViewport()
    await page.keyboard.press('Enter')
    await expect(page).toHaveURL(/#study$/)
    await settle(page)
    await expect(page.locator('#study')).toBeFocused()
    await page.keyboard.press('Tab')
    await expect(slider).toBeFocused()
    await expect(slider).toBeInViewport({ ratio: 1 })
    await expect(reset).toBeInViewport({ ratio: 1 })
    await expect(slider).toHaveValue('100')
    const original = await measureTrace(page)
    expect(original.top).toBeGreaterThan(0)
    expect(original.bottom).toBeLessThan(height)
    await expect(slider).toBeFocused()
    await page.keyboard.press('Home')
    await expect(slider).toHaveAttribute('aria-valuetext', /0%, mono/)
    await expect(page.locator('output')).toHaveText('0%')
    const line = await measureTrace(page)
    expect(line.span).toBeGreaterThan(0)
    expect(line.span).toBeLessThan(7)
    await page.keyboard.press('ArrowRight')
    await expect(slider).toHaveValue('1')
    await page.keyboard.press('End')
    await expect(slider).toHaveAttribute('aria-valuetext', /200%, double/)
    const wide = await measureTrace(page)
    expect(wide.span / original.span).toBeGreaterThan(1.78)
    expect(wide.span / original.span).toBeLessThan(2.2)
    expect(Math.abs(wide.top - original.top)).toBeLessThan(6)
    expect(Math.abs(wide.bottom - original.bottom)).toBeLessThan(6)
    await page.keyboard.press('Tab')
    await expect(reset).toBeFocused()
    await page.keyboard.press('Space')
    await expect(slider).toHaveAttribute('aria-valuetext', /100%, original/)
    expect((await measureTrace(page)).span).toBe(original.span)
  })

  // Playwright's screenshot styles can return WebKit focus to the fragment.
  // Capture the direct link separately from the uninterrupted keyboard path.
  test(`Width from a direct #study link at ${width} × ${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height })
    await open(page, '#study')
    const slider = page.getByRole('slider', { name: 'Width' })
    await expect(slider).toBeInViewport({ ratio: 1 })
    await expect(slider).toHaveValue('100')
    await slider.focus()
    await capture(page, '07-width-100')
    await slider.press('Home')
    await expect(slider).toHaveValue('0')
    await settle(page)
    await capture(page, '08-width-000')
    await slider.press('End')
    await expect(slider).toHaveValue('200')
    await settle(page)
    await capture(page, '09-width-200')
  })
}

test('direct feature links, all disclosures, settings and return navigation', async ({ page }) => {
  await open(page, '#features')
  await expect(page.getByRole('heading', { name: 'Features' })).toBeInViewport()
  const all = page.locator('.measure > details[open]')
  await expect(all).toHaveCount(0)
  await page.getByRole('button', { name: 'Expand all' }).click()
  await expect(all).toHaveCount(4)
  await expect(page.locator('.algorithms dt')).toHaveText(['Haas', 'Velvet Noise', 'Chorus', 'Dimensional'])
  await expect(page.getByText('Wide Master')).toBeVisible()
  await page.locator('.settings summary').focus()
  await page.keyboard.press('Enter')
  await expect(page.getByText(/8× oversampling/)).toBeVisible()
  await noOverflow(page)
  await page.locator('#features').screenshot({ path: capturePath(page, '14-features-expanded') })
  await page.getByRole('button', { name: 'Collapse all' }).click()
  await expect(all).toHaveCount(0)
  await page.getByRole('link', { name: 'Back to top' }).click()
  await expect(page.locator('.mono .words')).toHaveCSS('opacity', '1')
  await expect(page.locator('.masthead')).toBeInViewport({ ratio: 1 })
  await page.keyboard.press('Tab')
  await page.keyboard.press('Tab')
  await expect(page.getByRole('link', { name: 'Features' })).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(page.locator('#width')).toBeFocused()
  expect((await measureTrace(page)).top).toBeGreaterThan(0)
})

test('orientation changes recalculate the canvas without pinning the feature section', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await open(page)
  await move(page, 0.43)
  for (const [width, height] of [[844, 390], [390, 844]]) {
    await page.setViewportSize({ width, height })
    await settle(page)
    await expect(page.locator('canvas')).toHaveAttribute('width', String(width))
    await expect(page.locator('canvas')).toHaveAttribute('height', String(height))
    await move(page, 0.85)
    await expect(page.locator('.mark .conclusion')).toHaveCSS('opacity', '1')
    await expect(page.locator('.mark .conclusion')).toBeInViewport({ ratio: 1 })
    await noOverflow(page)
  }
  await page.getByRole('link', { name: 'Features' }).click()
  await expect(page.locator('.stage')).not.toBeInViewport()
  await page.setViewportSize({ width: 844, height: 390 })
  await page.getByRole('link', { name: 'Back to top' }).click()
  await expect(page.locator('.mono .words')).toHaveCSS('opacity', '1')
  await expect(page.locator('canvas')).toHaveAttribute('height', '390')
})

test('reduced-motion landscape #study shows the full trace and Width controls together', async ({ page }) => {
  const height = 320
  await page.setViewportSize({ width: 667, height })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await open(page, '#study')
  await expect(page.locator('.stage')).not.toHaveCSS('position', 'sticky')
  const trace = await measureTrace(page)
  expect(trace.span).toBeGreaterThan(0)
  expect(trace.top).toBeGreaterThan(0)
  expect(trace.bottom).toBeLessThan(height)
  await expect(page.getByRole('slider', { name: 'Width' })).toBeInViewport({ ratio: 1 })
  await expect(page.getByRole('button', { name: 'Reset Width to 100%' })).toBeInViewport({ ratio: 1 })
  await capture(page, '10-reduced-landscape-study')
})

test('motion preference switches between a sticky stage and static art with the same study', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await open(page)
  await expect(page.locator('.stage')).not.toHaveCSS('position', 'sticky')
  await expect(page.locator('.still-wrap svg')).toHaveCount(3)
  await expect(page.locator('.still-wrap svg').last()).toBeVisible()
  await expect(page.locator('canvas')).toBeVisible()
  await capture(page, '10-reduced-motion', true)
  await page.locator('#width').focus()
  await page.keyboard.press('Home')
  await expect(page.locator('output')).toHaveText('0%')
  await page.evaluate(() => scrollTo(0, 0))
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await expect(page.locator('.stage')).toHaveCSS('position', 'sticky')
  await move(page, 0.43)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await expect(page.locator('.stage')).not.toHaveCSS('position', 'sticky')
  for (const text of await page.locator('.words, .conclusion, .caption').all()) {
    await expect(text).toHaveCSS('opacity', '1')
  }
  await noOverflow(page)
})

for (const fallback of ['disabled JS', 'no canvas', 'drawing error']) {
  test(`static art, details and anchors survive ${fallback}`, async ({ browser, baseURL }) => {
    const page = await browser.newPage({
      baseURL, javaScriptEnabled: fallback !== 'disabled JS', viewport: { width: 390, height: 844 },
    })
    try {
      if (fallback === 'no canvas') {
        await page.addInitScript(() => Object.defineProperty(HTMLCanvasElement.prototype, 'getContext', { value: () => null }))
      }
      if (fallback === 'drawing error') {
        await page.addInitScript(() => {
          CanvasRenderingContext2D.prototype.stroke = () => { throw new Error('Test renderer failure') }
        })
      }
      await page.goto('./')
      await expect(page.locator('.stage')).not.toHaveCSS('position', 'sticky')
      await expect(page.locator('canvas')).toBeHidden()
      await expect(page.locator('.controls')).toBeHidden()
      await expect(page.locator('.still')).toHaveCount(4)
      await expect(page.locator('.field .still')).toBeVisible()
      if (fallback === 'disabled JS') await capture(page, '11-no-js', true)
      await noOverflow(page)
      await page.getByRole('link', { name: 'Features' }).click()
      await expect(page.locator('#features-title')).toBeInViewport()
      await page.locator('summary').first().click()
      await expect(page.getByText('Velvet Noise')).toBeVisible()
      await page.getByRole('link', { name: 'Back to top' }).click()
      await expect(page.locator('.masthead')).toBeInViewport()
    } finally {
      await page.close()
    }
  })
}

test('double text size reflows the art, slider and expanded copy on narrow screens', async ({ page }) => {
  await open(page)
  await page.addStyleTag({ content: 'html { font-size: 200% }' })
  await page.getByRole('button', { name: 'Expand all' }).click()
  await page.locator('.settings summary').click()
  await expect(page.locator('.settings p')).toBeVisible()
  for (const [width, height] of [[390, 844], [320, 568], [568, 320], [720, 450]]) {
    await page.setViewportSize({ width, height })
    await page.evaluate(() => scrollTo(0, 0))
    await settle(page)
    await noOverflow(page)
    await expect(page.locator('.stage')).not.toHaveCSS('position', 'sticky')
  }
})

test('English metadata, preview safeguards, local assets and accessible controls', async ({ page }) => {
  const requests: string[] = []
  page.on('request', request => requests.push(request.url()))
  await open(page)
  await expect(page.locator('html')).toHaveAttribute('lang', 'en')
  await expect(page.locator('[name=robots]')).toHaveAttribute('content', /noindex/)
  await expect(page.getByRole('heading', { level: 1 })).toHaveAccessibleName(/Anamorph.*Stereo imaging plug-in/i)
  await expect(page.locator('video, audio, iframe')).toHaveCount(0)
  expect(requests.every(url => url.startsWith(page.url()) && !url.includes('reference/'))).toBe(true)
  await page.getByRole('link', { name: 'Features' }).click()
  await page.locator('#expand').click()
  await page.locator('.settings summary').click()
  const tooSmall = await page.evaluate(() => Array.from(document.querySelectorAll('a, button, input, summary'))
    .filter(el => {
      const { width, height } = el.getBoundingClientRect()
      return width && (height < 44 || width < 44)
    }).map(el => el.textContent?.trim()))
  expect(tooSmall).toEqual([])
  const report = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze()
  expect(report.violations.map(({ id, nodes }) => [id, nodes.map(node => node.target)])).toEqual([])
})

test('holds reuse their image and neither resting nor offscreen stages run a draw loop', async ({ page }) => {
  await page.addInitScript(() => {
    const stats = { requests: 0, draws: 0 }
    Object.defineProperty(window, 'renderStats', { value: stats })
    const request = window.requestAnimationFrame.bind(window)
    window.requestAnimationFrame = callback => {
      stats.requests++
      return request(callback)
    }
    const clear = CanvasRenderingContext2D.prototype.clearRect
    CanvasRenderingContext2D.prototype.clearRect = function (...args) {
      if (this.canvas.isConnected) stats.draws++
      clear.apply(this, args)
    }
  })
  const count = () => page.evaluate(() => Reflect.get(window, 'renderStats') as { draws: number, requests: number })
  await open(page)
  await move(page, 0.41)
  const duringHold = await count()
  expect(duringHold.draws).toBeGreaterThan(0)
  await move(page, 0.46)
  expect((await count()).draws).toBe(duringHold.draws)
  const resting = await count()
  await page.waitForTimeout(350)
  expect(await count()).toEqual(resting)
  await page.evaluate(() => scrollTo(0, document.body.scrollHeight))
  await settle(page)
  await expect(page.locator('.stage')).not.toBeInViewport()
  const offscreen = await count()
  await page.evaluate(() => {
    scrollBy(0, -40)
    window.dispatchEvent(new Event('resize'))
  })
  await page.waitForTimeout(250)
  expect(await count()).toEqual(offscreen)
  await move(page, 0.85)
  expect((await count()).draws).toBeGreaterThan(offscreen.draws)
})
