import { test, expect, type Page } from '@playwright/test'
import { AxeBuilder } from '@axe-core/playwright'
import { capture, capturePath, move, settle } from './browser.ts'
import { release, type Release } from '../src/release.ts'
import { withRelease } from '../src/publication.ts'
import { sources } from '../src/demo/catalog.ts'

async function open(page: Page, hash = '', script = true) {
  await page.goto('./' + hash)
  if (!script) {
    // In a script-disabled document Firefox cannot resolve page callbacks.
    await expect.poll(() => page.evaluate(() => document.fonts.status === 'loaded' &&
      [...document.images].every(img => img.complete && img.naturalWidth > 0))).toBe(true)
    return
  }
  await page.evaluate(() => Promise.all([document.fonts.ready, ...Array.from(document.images, img => img.decode())]))
  await settle(page)
}

async function settledPanels(page: Page) {
  await expect(page.locator('.panel[style*="overflow: clip"]')).toHaveCount(0)
  await settle(page)
}

async function noOverflow(page: Page) {
  const results = await page.evaluate(() => {
    const width = document.documentElement.clientWidth
    const copy = document.querySelectorAll<HTMLElement>(
      '.brand, .category, nav a, .caption, .conclusion, .words, .feature, .summary, h1, .motto, .installer, .formats, .section-head, .detail p, .detail dd',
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

test('dragging page text and double-clicking a heading leave no selection', async ({ page }) => {
  await open(page, '#features')
  const title = page.locator('#features-title')
  await title.dblclick()
  expect(await page.evaluate(() => getSelection()?.toString())).toBe('')
  const box = (await title.boundingBox())!
  const y = box.y + box.height / 2
  await page.mouse.move(box.x + 10, y)
  await page.mouse.down()
  await page.mouse.move(box.x + box.width - 10, y, { steps: 5 })
  await page.mouse.up()
  expect(await page.evaluate(() => getSelection()?.toString())).toBe('')
  await expect(page.locator(':is(a, img):not([draggable="false"])')).toHaveCount(0)
})

for (const [width, height] of [[1440, 900], [390, 844], [667, 320]]) {
  test(`keyboard, skip link, download arrival, refresh and history at ${width} × ${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height })
    await open(page)
    await page.keyboard.press('Tab')
    await expect(page.locator('.skip')).toBeFocused()
    await expect(page.locator('.skip')).toBeInViewport()
    await page.keyboard.press('Enter')
    await expect(page).toHaveURL(/#download$/)
    await expect(page.locator('#download')).toBeFocused()
    await expect(page.locator('h1')).toHaveCSS('opacity', '1')
    await expect(page.locator('.platforms')).toBeInViewport({ ratio: 1 })
    await expect(page.locator('.icon')).toBeInViewport({ ratio: 1 })
    await page.keyboard.press('Tab')
    await expect(page.locator('.actions a, #expand').first()).toBeFocused()
    await open(page, '#download')
    await page.reload()
    await expect(page.locator('.actions')).toHaveCSS('opacity', '1')
    await expect(page.locator('.platforms')).toBeInViewport({ ratio: 1 })
    await page.goto('./#features')
    await expect(page.locator('#features-title')).toBeInViewport()
    await page.goBack()
    await expect(page).toHaveURL(/#download$/)
    await expect(page.locator('.actions')).toBeInViewport({ ratio: 1 })
    await page.goForward()
    await expect(page).toHaveURL(/#features$/)
    await expect(page.locator('#features-title')).toBeInViewport()
    await page.getByRole('link', { name: 'Back to top' }).click()
    await expect.poll(() => page.evaluate(() => scrollY)).toBe(0)
    await expect(page.locator('.masthead')).toBeInViewport({ ratio: 1 })
    await expect(page.locator('.mono .words')).toHaveCSS('opacity', '1')
    await page.keyboard.press('Tab')
    await page.keyboard.press('Tab')
    await expect(page.getByRole('link', { name: 'Features' })).toBeFocused()
    await page.keyboard.press('Enter')
    await expect(page.locator('#features-title')).toBeInViewport()
  })
}

for (const [width, height] of [[1440, 900], [390, 844], [768, 1024]]) {
  test(`individual and simultaneous disclosures, demos and bulk controls at ${width} × ${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height })
    await open(page, '#features')
    const summaries = page.locator('.measure > details > summary')
    const expanded = page.locator('.measure > details[open]')
    const lateStyles: string[] = []
    page.on('request', request => {
      if (request.resourceType() === 'stylesheet') lateStyles.push(request.url())
    })
    await expect(expanded).toHaveCount(0)
    await expect(page.locator('.feature')).toHaveText(['Create width.', 'Shape each band.', 'See the stereo field.', 'Compare by ear.'])
    await expect(page.locator('.summary')).toHaveText([
      'Four ways to turn mono into stereo.', 'Independent width control across the spectrum.',
      'Width, phase and balance in real time.', 'Level-matched A/B switching.',
    ])
    for (let i = 0; i < 4; i++) {
      const summary = summaries.nth(i)
      await summary.focus()
      await summary.press(i % 2 ? 'Space' : 'Enter')
      await expect(expanded).toHaveCount(1)
      if (i > 0) await expect(expanded.locator('[data-demo]')).toHaveAttribute('aria-busy', 'false')
      await settledPanels(page)
      await expect(summary).toBeFocused()
      if (i === 1) {
        // A late stylesheet can move WebKit focus back to the #features fragment.
        expect(lateStyles).toEqual([])
        await page.keyboard.press('Tab')
        await expect(page.getByRole('switch', { name: 'Multiband' })).toBeFocused()
        await page.keyboard.press('Shift+Tab')
        await expect(summary).toBeFocused()
      }
      const panel = expanded.locator(':scope > .panel')
      await expect(panel).toBeVisible()
      expect(await panel.evaluate(el => el.clientHeight >= el.scrollHeight - 1)).toBe(true)
      await noOverflow(page)
      if (i < 2) {
        await page.locator('#features').evaluate(el => el.scrollIntoView())
        await settle(page)
        await capture(page, i ? '15-multiband' : '14-algorithms')
      }
      if (i >= 2) {
        await summary.evaluate(el => el.scrollIntoView({ block: 'start' }))
        await settle(page)
        await capture(page, i === 2 ? '25-vectorscope' : '26-compare')
      }
      await summary.press('Enter')
      await expect(expanded).toHaveCount(0)
    }
    await summaries.first().click()
    await summaries.nth(1).click()
    await expect(expanded).toHaveCount(2)
    await page.getByRole('button', { name: 'Expand all' }).click()
    await expect(expanded).toHaveCount(4)
    await expect(page.locator('.algorithms dt')).toHaveText(['Haas', 'Velvet Noise', 'Chorus', 'Dimensional'])
    await expect(page.locator('.scope')).toBeVisible()
    await expect(page.locator('.control.split')).toHaveCount(3)
    await expect(page.locator('.settings')).toHaveCount(0)
    await settledPanels(page)
    await expect(page.locator('.presets span:visible')).toHaveCount(10)
    await noOverflow(page)
    await page.locator('#features').screenshot({ path: capturePath(page, '16-all-details') })
    await page.getByRole('button', { name: 'Collapse all' }).click()
    await expect(expanded).toHaveCount(0)
    await expect(page.locator('#expand')).toBeFocused()
  })
}

test('reversing a disclosure mid-flight, rewrapping and rapid bulk input leave intrinsic heights', async ({ page }) => {
  await open(page, '#features')
  const row = page.locator('.measure > details').first()
  const summary = row.locator('summary')
  await summary.focus()
  // Hold the actual opening animation midway before a slow browser round trip
  // can let it finish. The next key still has to reverse it from this height.
  await summary.evaluate(el => el.addEventListener('click', () => {
    const opening = el.nextElementSibling!.getAnimations()[0]
    opening.pause()
    opening.currentTime = 125
  }, { once: true }))
  await summary.press('Enter')
  const panel = row.locator('.panel')
  expect(await panel.evaluate(el => el.getAnimations().some(a => a.effect?.getTiming().duration === 250))).toBe(true)
  expect(await panel.evaluate(el => el.clientHeight > 0 && el.clientHeight < el.scrollHeight)).toBe(true)
  for (const key of ['Enter', 'Space', 'Space', 'Enter']) await page.keyboard.press(key)
  await page.setViewportSize({ width: 390, height: 844 })
  await settledPanels(page)
  await expect(summary).toBeFocused()
  await expect(row).toHaveAttribute('open', '')
  expect(await panel.evaluate((el: HTMLElement) => [el.style.height, el.style.overflow, el.inert, el.getAnimations().length])).toEqual(['', '', false, 0])
  await noOverflow(page)
  await page.locator('#expand').evaluate((button: HTMLButtonElement) => {
    for (let i = 0; i < 7; i++) button.click()
  })
  await settledPanels(page)
  await expect(page.locator('.measure > details[open]')).toHaveCount(4)
  await expect(page.locator('#expand')).toHaveText('Collapse all')
  await page.locator('#expand').click()
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await expect(page.locator('details[open]')).toHaveCount(0)
  await expect(page.locator('.closing, .panel[inert]')).toHaveCount(0)
})

test('orientation changes preserve a settled anchor, recalculate buffers and unpin constrained layouts', async ({ page }) => {
  await open(page, '#download')
  const rotations = [[390, 844], [844, 390], [667, 320], [320, 568], [768, 1024]]
  const atTarget = async (id: string) => {
    await settle(page)
    await expect.poll(() => page.locator(id).evaluate(el => Math.abs(el.getBoundingClientRect().top))).toBeLessThan(1.5)
  }
  for (const [width, height] of rotations) {
    await page.setViewportSize({ width, height })
    await atTarget('#download')
    if (height === 320) await expect(page.locator('.stage canvas')).toBeHidden()
    else {
      await expect(page.locator('.stage canvas')).toHaveAttribute('width', String(width))
      await expect(page.locator('.stage canvas')).toHaveAttribute('height', String(height))
    }
    await expect(page.locator('.icon')).toBeInViewport({ ratio: 1 })
    await expect(page.locator('.actions')).toHaveCSS('opacity', '1')
    await noOverflow(page)
  }
  await move(page, 0.645)
  await expect(page.locator('.conclusion')).toHaveCSS('opacity', '1')
  // A lingering fragment must not pull a visitor back after manual scrolling.
  await page.evaluate(() => dispatchEvent(new Event('resize')))
  await settle(page)
  await expect(page.locator('.conclusion')).toHaveCSS('opacity', '1')
  await page.getByRole('link', { name: 'Features' }).click()
  await atTarget('#features')
  for (const [width, height] of [...rotations, [667, 320]]) {
    await page.setViewportSize({ width, height })
    await atTarget('#features')
    await expect(page.locator('#features-title')).toBeInViewport()
  }
  await page.getByRole('link', { name: 'Back to top' }).click()
  await expect(page.locator('.stage')).not.toHaveCSS('position', 'sticky')
  await page.setViewportSize({ width: 390, height: 844 })
  await expect(page.locator('.stage')).toHaveCSS('position', 'sticky')
})

test('motion preference switches keep the same arrival point and remove interaction movement', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await open(page, '#download')
  await expect(page.locator('.stage')).not.toHaveCSS('position', 'sticky')
  await expect(page.locator('.still-wrap svg')).toHaveCount(2)
  await expect(page.locator('.mark img')).toBeVisible()
  await expect(page.locator('.stage canvas')).toBeHidden()
  await expect(page.locator('.actions')).toBeInViewport({ ratio: 1 })
  await capture(page, '17-reduced-motion', true)
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await expect(page.locator('.stage')).toHaveCSS('position', 'sticky')
  await expect(page.locator('.actions')).toHaveCSS('opacity', '1')
  await expect(page.locator('.actions')).toBeInViewport({ ratio: 1 })
  await move(page, 0.43)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await expect(page.locator('.stage')).not.toHaveCSS('position', 'sticky')
  for (const text of await page.locator('.words, .conclusion, .caption, h1, .actions').all()) {
    await expect(text).toHaveCSS('opacity', '1')
  }
  await page.locator('summary').first().click()
  await expect(page.locator('.algorithms')).toBeVisible()
  expect(await page.evaluate(() => document.getAnimations().length)).toBe(0)
  await noOverflow(page)
})

for (const fallback of ['disabled JS', 'no canvas', 'drawing error', 'lost context']) {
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
      await open(page, '', fallback !== 'disabled JS')
      if (fallback === 'lost context') {
        await expect(page.locator('.stage')).toHaveCSS('position', 'sticky')
        await move(page, 0.53)
        await page.locator('.stage canvas').dispatchEvent('contextlost')
      }
      await expect(page.locator('.stage')).not.toHaveCSS('position', 'sticky')
      await expect(page.locator('.stage canvas')).toBeHidden()
      await expect(page.locator('.still')).toHaveCount(3)
      await expect(page.locator('.mark img')).toBeVisible()
      await expect(page.locator('.actions')).not.toHaveAttribute('inert')
      if (fallback === 'disabled JS') await capture(page, '18-no-js', true)
      await noOverflow(page)
      await page.goto('./#download')
      await expect(page.locator('h1')).toBeInViewport()
      await expect(page.locator('.actions')).toBeInViewport({ ratio: 1 })
      await page.getByRole('link', { name: 'Features' }).click()
      await expect(page.locator('#features-title')).toBeInViewport()
      await page.locator('summary').first().click()
      await expect(page.locator('.algorithms').getByText('Velvet Noise')).toBeVisible()
      await page.getByRole('link', { name: 'Back to top' }).click()
      await expect(page.locator('.masthead')).toBeInViewport()
    } finally {
      await page.close()
    }
  })
}

test('double text size reflows the art, downloads and expanded copy on narrow screens', async ({ page }) => {
  await open(page)
  await page.addStyleTag({ content: 'html { font-size: 200% }' })
  await page.getByRole('button', { name: 'Expand all' }).click()
  await expect(page.locator('[data-demo][aria-busy=false]')).toHaveCount(3)
  await settledPanels(page)
  await expect(page.locator('.presets span:visible')).toHaveCount(10)
  for (const [width, height] of [[390, 844], [320, 568], [568, 320], [720, 450]]) {
    await page.setViewportSize({ width, height })
    await page.evaluate(() => scrollTo(0, 0))
    await settle(page)
    await expect(page.locator('.stage')).not.toHaveCSS('position', 'sticky')
    await noOverflow(page)
    const lines = await page.locator('.installer').evaluateAll(links => links.map(link => {
      const label = Array.from(link.childNodes).find(n => n.nodeType === Node.TEXT_NODE && n.textContent?.trim())!
      const range = document.createRange()
      range.selectNodeContents(label)
      return [...range.getClientRects()].filter(r => r.width > 0).length
    }))
    expect(lines).toEqual([1, 1, 1])
  }
})

test('English metadata, local assets, accessible controls and functional Features', async ({ page }) => {
  const requests: string[] = []
  page.on('request', request => requests.push(request.url()))
  await open(page)
  await expect(page.locator('html')).toHaveAttribute('lang', 'en')
  await expect(page.locator('[name=robots]')).toHaveAttribute('content', /noindex/)
  await expect(page.getByRole('heading', { level: 1 })).toHaveAccessibleName(/Anamorph.*Stereo imaging plug-in/i)
  await expect(page.locator('video, audio, iframe, #features :is(img, svg, picture), #features canvas:visible')).toHaveCount(0)
  const audio = () => requests.filter(url => url.endsWith('.mp3')).map(url => url.split('/').at(-1)!.split('-')[0])
  await expect.poll(audio).toHaveLength(Object.keys(sources).length)
  expect(audio().sort()).toEqual(Object.keys(sources).sort())
  expect(requests.every(url => url.startsWith(page.url()) && !url.includes('reference/'))).toBe(true)
  await page.getByRole('link', { name: 'Features' }).click()
  await expect(page.locator('#features-title')).toBeInViewport()
  await page.locator('#expand').click()
  await expect(page.locator('[data-demo][aria-busy=false]')).toHaveCount(3)
  await settledPanels(page)
  expect(audio().sort()).toEqual(Object.keys(sources).sort())
  const tooSmall = await page.evaluate(() => Array.from(document.querySelectorAll('a, button, input, select, summary, [role=slider]'))
    .filter(el => {
      const { width, height } = el.getBoundingClientRect()
      const minimum = el.matches('.plot .control') ? 24 : 44
      return width && (height < minimum || width < minimum)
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
      if (this.canvas.matches('.stage canvas')) stats.draws++
      clear.apply(this, args)
    }
  })
  const count = () => page.evaluate(() => Reflect.get(window, 'renderStats') as { draws: number, requests: number })
  await open(page)
  await move(page, 0.3)
  const duringHold = await count()
  expect(duringHold.draws).toBeGreaterThan(0)
  await move(page, 0.34)
  expect((await count()).draws).toBe(duringHold.draws)
  const resting = await count()
  await page.waitForTimeout(350)
  expect(await count()).toEqual(resting)
  await page.goto('./#features')
  await page.locator('#expand').click()
  await expect(page.locator('[data-demo][aria-busy=false]')).toHaveCount(3)
  await settledPanels(page)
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
  await move(page, 0.55)
  expect((await count()).draws).toBeGreaterThan(offscreen.draws)
})

const fixtures: Release['downloads'][] = [
  { Windows: 'https://installers.invalid/windows' },
  { macOS: 'https://installers.invalid/mac', Windows: 'https://installers.invalid/windows', Linux: 'https://installers.invalid/linux' },
]

async function enableFixture(page: Page, downloads: Release['downloads']) {
  const controlRow = (data: Release) => withRelease('<!-- downloads -->', data)
  await page.route('./', async route => {
    const response = await route.fetch()
    const body = (await response.text()).replace(controlRow(release), controlRow({ ...release, downloads }))
    await route.fulfill({ response, body })
  })
  await page.route('https://installers.invalid/**', route => route.fulfill({ contentType: 'text/plain', body: 'Local navigation fixture' }))
}

for (const downloads of fixtures) {
  const available = Object.keys(downloads).length
  test(`local installer fixture with ${available} enabled platform(s) supports keyboard and first-tap navigation`, async ({ browser, baseURL }) => {
    const page = await browser.newPage({ baseURL, hasTouch: true, viewport: { width: 390, height: 844 } })
    try {
      await enableFixture(page, downloads)
      await open(page)
      await expect(page.locator('.opening')).toHaveClass(/motion/)
      await expect(page.locator('.actions')).toHaveAttribute('inert', '')
      // Role locators can include links in inert trees. Exercise native
      // focus and keyboard navigation to verify the actual behavior.
      const first = page.locator('.installer[href]').first()
      await first.evaluate((el: HTMLElement) => el.focus())
      await expect(first).not.toBeFocused()
      await page.getByRole('link', { name: 'Features' }).focus()
      await page.keyboard.press('Tab')
      await expect(page.getByRole('link', { name: 'Audio demo' })).toBeFocused()
      await page.keyboard.press('Tab')
      await expect(page.locator('#expand')).toBeFocused()
      await page.goto('./#download')
      await expect(page.locator('.actions')).not.toHaveAttribute('inert')
      await expect(page.getByRole('link', { name: /Download Anamorph/ })).toHaveCount(available)
      await expect(page.locator('.installer[href^="#formats-"]')).toHaveCount(3 - available)
      await expect(page.locator('.installer:disabled, #availability')).toHaveCount(0)
      await noOverflow(page)
      await capture(page, available === 3 ? '19-enabled-fixture' : '20-partial-fixture')
      await page.locator('#download').focus()
      await page.keyboard.press('Tab')
      await expect(first).toBeFocused()
      await expect(first).toHaveCSS('outline-style', 'solid')
      const windows = page.getByRole('link', { name: 'Download Anamorph for Windows' })
      await expect(windows).not.toHaveAttribute('download')
      await windows.tap()
      await expect(page).toHaveURL(downloads.Windows!)
    } finally {
      await page.close()
    }
  })
}

for (const [width, height] of [[1440, 900], [390, 844]]) {
  test('download rims follow scroll and only legible actions accept input at ' + width, async ({ browser, baseURL }) => {
    const touch = width === 390
    const page = await browser.newPage({ baseURL, hasTouch: touch, viewport: { width, height } })
    try {
      await open(page)
      const actions = page.locator('.actions')
      const buttons = page.locator('.installer')
      await buttons.evaluateAll(links => links.forEach(el => el.addEventListener('click', event => {
        event.preventDefault()
        el.setAttribute('data-hit', 'true')
      })))
      const offsets = () => buttons.evaluateAll(links =>
        links.map(el => parseFloat(getComputedStyle(el, '::before').left)))
      async function activate() {
        for (const link of await buttons.all()) {
          const { x, y, width, height } = (await link.boundingBox())!
          if (touch) await page.touchscreen.tap(x + width / 2, y + height / 2)
          else await page.mouse.click(x + width / 2, y + height / 2)
        }
      }
      await move(page, .94)
      const early = await offsets()
      await expect(actions).toHaveAttribute('inert', '')
      await activate()
      await expect(page.locator('.installer[data-hit]')).toHaveCount(0)
      await move(page, .955)
      const partial = await offsets()
      const opacity = await actions.evaluate(el => Number(getComputedStyle(el).opacity))
      expect(opacity).toBeGreaterThan(.58)
      expect(opacity).toBeLessThan(.8)
      await expect(actions).not.toHaveAttribute('inert')
      await activate()
      await expect(page.locator('.installer[data-hit]')).toHaveCount(3)
      await buttons.first().focus()
      await expect(buttons.first()).toBeFocused()
      await move(page, 1)
      const final = await offsets()
      for (let i = 0; i < 3; i++) {
        expect(early[i] - partial[i]).toBeGreaterThan(10)
        expect(partial[i] - final[i]).toBeGreaterThan(10)
      }
      await move(page, .955)
      expect(await offsets()).toEqual(partial)
      await move(page, .94)
      await expect(actions).toHaveAttribute('inert', '')
      await expect(buttons.first()).not.toBeFocused()
      await page.emulateMedia({ reducedMotion: 'reduce' })
      await expect(page.locator('.opening')).not.toHaveClass(/motion/)
      await expect(actions).not.toHaveAttribute('inert')
      expect(await offsets()).toEqual(final)
    } finally {
      await page.close()
    }
  })
}

test('pointer, press and reduced motion on a local enabled fixture and the feature index', async ({ page }) => {
  await enableFixture(page, fixtures[1])
  await open(page, '#download')
  await expect(page.locator('.actions')).not.toHaveAttribute('inert')
  const windows = page.getByRole('link', { name: 'Download Anamorph for Windows' })
  const arrow = windows.locator('.download-arrow')
  await expect(arrow).toHaveCSS('transform', 'none')
  await capture(page, '19-enabled-fixture')
  const rim = await windows.evaluate(el => getComputedStyle(el).borderColor)
  await windows.hover()
  await expect.poll(() => arrow.evaluate(el => new DOMMatrix(getComputedStyle(el).transform).f)).toBe(2)
  await expect(windows).not.toHaveCSS('border-color', rim)
  expect(await windows.evaluate(el => new DOMMatrix(getComputedStyle(el, '::before').transform).e)).toBeGreaterThan(5)
  await capture(page, '20-hover-fixture')
  // Release over the link without starting a browser drag. Suppress
  // this one navigation so we can observe the release transition.
  await windows.evaluate(el => el.addEventListener('click', e => e.preventDefault(), { once: true }))
  await page.mouse.down()
  await expect.poll(() => windows.evaluate(el => new DOMMatrix(getComputedStyle(el).transform).a)).toBeCloseTo(0.985, 3)
  await page.mouse.up()
  await expect(windows).toHaveCSS('transform', 'none')

  await page.goto('./#features')
  const lines = page.locator('.measure > details > summary')
  for (const i of [0, 1]) {
    const row = lines.nth(i)
    await row.hover()
    await expect.poll(() => row.evaluate(el => getComputedStyle(el, '::before').opacity)).toBe('1')
    await page.evaluate(() => Promise.all(document.getAnimations().map(a => a.finished.catch(() => {}))))
    await capture(page, i ? '22-bands-hover' : '21-width-hover')
    await row.click()
    if (i === 1) await expect(page.locator('[data-demo=bands]')).toHaveAttribute('aria-busy', 'false')
    await settledPanels(page)
    await page.mouse.move(10, 10)
    await capture(page, i ? '24-multiband-pointer' : '23-algorithms-pointer')
    await row.click()
    await settledPanels(page)
  }

  await page.emulateMedia({ reducedMotion: 'reduce' })
  await expect(page.locator('.stage')).not.toHaveCSS('position', 'sticky')
  await page.goto('./#download')
  await windows.hover()
  await expect(arrow).toHaveCSS('transform', 'none')
  await expect(windows).toHaveCSS('transition-duration', '0s')
  await windows.press('Enter')
  await expect(page).toHaveURL(fixtures[1].Windows!)
})
test('the three OS marks lead to their highlighted formats until approved URLs are configured', async ({ page }) => {
  await open(page, '#download')
  for (const platform of release.formats) {
    if (release.downloads[platform.system]) continue
    const button = page.getByRole('link', { name: platform.system + ' formats' })
    await expect(button.locator('.os:first-child')).toBeVisible()
    await button.click()
    const row = page.locator('#formats-' + platform.system)
    await expect(row).toBeInViewport({ ratio: 1 })
    await expect(row).toBeFocused()
    await expect(row.locator('dt')).toHaveCSS('color', 'rgb(53, 208, 192)')
    await expect(row.locator('dd')).toHaveText(platform.formats)
    await page.goBack()
    await expect(page.locator('.platforms')).toBeInViewport({ ratio: 1 })
  }
})

test('Features and Back to top animate on activation, respecting reduced motion', async ({ page }) => {
  await open(page)
  for (const reduce of [false, true]) {
    await page.emulateMedia({ reducedMotion: reduce ? 'reduce' : 'no-preference' })
    await settle(page)
    for (const target of ['features', 'top']) {
      const link = page.locator('.jump[href="#' + target + '"]')
      await link.hover()
      await expect(link.locator('.arrow')).toHaveCSS('animation-name', reduce ? 'none' : 'travel')
      const behavior = await link.evaluate(el => new Promise<string>(resolve => {
        el.addEventListener('click', () => resolve(getComputedStyle(document.documentElement).scrollBehavior), { once: true })
        ;(el as HTMLAnchorElement).click()
      }))
      expect(behavior).toBe(reduce ? 'auto' : 'smooth')
      await expect.poll(() => page.locator('#' + target).evaluate(el => Math.abs(el.getBoundingClientRect().top))).toBeLessThan(1.5)
      await expect(page.locator('html')).toHaveCSS('scroll-behavior', 'auto')
    }
  }
})
