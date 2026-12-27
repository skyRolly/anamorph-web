import { writeFile } from 'node:fs/promises'
import { test, expect, type Page } from '@playwright/test'
import { frameAt } from '../src/geometry.ts'
import { move, capture, capturePath, settle, viewports } from './browser.ts'
import { master, measure, percentile, pixels, ridge } from './optics.ts'

const moments = [
  [0, '01-mono'], [0.32, '02-stereo'], [0.471, '03-lens'], [0.5, '04-contact'],
  [0.551, '05-slit'], [0.645, '06-mark'], [0.71, '07-lip'], [0.735, '08-enclosure'],
  [0.804, '09-zoom'], [0.886, '10-name'], [1, '11-downloads'],
] as const

test('the Mono poles share the exposure of the adjacent rim through initial separation', async ({ page }) => {
  await page.goto('./')
  await page.evaluate(() => document.fonts.ready)
  for (const [width, height] of [[1440, 900], [390, 844]]) {
    await page.setViewportSize({ width, height })
    await expect(page.locator('.opening')).toHaveClass(/motion/)
    for (const progress of [0, .056, .068]) {
      await move(page, progress)
      const { p, scene } = await measure(page)
      const { x, y, radius } = frameAt(p, scene)
      const shot = pixels(await page.screenshot(), 1)
      for (const sign of [-1, 1]) {
        // Integrate a narrow strip across the crest to avoid sampling just
        // one antialiased pixel. Subtract the local sky and broad glow.
        function energy(dx: number) {
          let light = 0
          for (let i = -2; i <= 2; i++) {
            const u = x + dx + i
            const v = y + sign * Math.sqrt(radius ** 2 - (dx + i) ** 2)
            const sky = (shot.at(u, v - 10, 1) + shot.at(u, v + 10, 1)) / 2
            for (let k = -4; k <= 4; k++) light += shot.at(u, v + k, 1) - sky
          }
          return light
        }
        const neighbours = (energy(-.055 * radius) + energy(.055 * radius)) / 2
        expect(neighbours).toBeGreaterThan(300)
        const ratio = energy(0) / neighbours
        expect(Math.abs(ratio - 1), width + ' at ' + p + ', pole ' + sign).toBeLessThan(.21)
      }
    }
  }
})

for (const [width, height] of viewports) {
  test(`reveal, landing and feature index at ${width} × ${height}`, async ({ page }) => {
    const errors: string[] = []
    page.on('pageerror', error => errors.push(error.message))
    page.on('response', response => { if (response.status() >= 400) errors.push(response.url()) })
    await page.setViewportSize({ width, height })
    await page.goto('./')
    await page.evaluate(() => document.fonts.ready)
    await settle(page)
    if (height <= 320) {
      await expect(page.locator('.stage')).not.toHaveCSS('position', 'sticky')
      await expect(page.locator('.mark img')).toBeVisible()
      await page.goto('./#download')
    } else {
      await expect(page.locator('.opening')).toHaveClass(/motion/)
      for (const [p, name] of moments) {
        await move(page, p)
        await expect(page.locator('.masthead')).toBeInViewport({ ratio: 1 })
        await expect(page.locator('.description')).toHaveCSS('opacity', p < 0.65 ? '1' : '0')
        for (const [pose, selector] of [[0, '.mono .words'], [0.32, '.stereo .words'], [0.645, '.conclusion']] as const) {
          await expect(page.locator(selector)).toHaveCSS('opacity', p === pose ? '1' : '0')
          if (p === pose) await expect(page.locator(selector)).toBeInViewport({ ratio: 1 })
        }
        if (p >= 0.735) {
          const icon = (await page.locator('.icon').boundingBox())!
          expect(Math.abs(icon.width - icon.height)).toBeLessThan(0.01)
          expect(icon.x).toBeGreaterThan(0)
          expect(icon.x + icon.width).toBeLessThan(width)
          expect(icon.y).toBeGreaterThan(0)
          expect(icon.y + icon.height).toBeLessThan(height)
        }
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width)
        await capture(page, name)
      }
    }

    for (const selector of ['h1', '.motto', '.actions', '.icon']) {
      await expect(page.locator(selector)).toHaveCSS('opacity', '1')
      await expect(page.locator(selector)).toBeInViewport({ ratio: 1 })
    }
    await expect(page.locator('.actions')).not.toHaveAttribute('inert')
    await expect(page.locator('.platforms')).toBeInViewport({ ratio: 1 })
    await page.goto('./#features')
    await expect(page).toHaveURL(/#features$/)
    await expect(page.getByRole('heading', { name: 'Features' })).toBeInViewport()
    await expect.poll(() => page.locator('#features').evaluate(el => Math.abs(el.getBoundingClientRect().top))).toBeLessThan(2)
    const lines = page.locator('.measure > details > summary')
    await expect(lines).toHaveCount(4)
    if (height >= 700) await expect(lines.last()).toBeInViewport({ ratio: 1 })
    await page.waitForFunction(() => !document.querySelector('footer.waiting') || document.querySelector('footer')!.getBoundingClientRect().top >= innerHeight)
    await page.evaluate(() => Promise.all(document.getAnimations().map(animation => animation.finished.catch(() => {}))))
    await capture(page, '12-features')
    // The footer can start fading in while the index is still on screen.
    // Check the actual scroll position and painted crest before accepting it.
    await page.keyboard.press('End')
    await expect.poll(() => page.locator('footer').evaluate(el =>
      Math.abs(el.getBoundingClientRect().bottom - innerHeight))).toBeLessThan(1)
    await expect(page.getByRole('link', { name: 'Back to top' })).toBeInViewport({ ratio: 1 })
    await expect(page.locator('footer')).not.toHaveClass(/waiting/)
    await settle(page)
    await page.evaluate(() => Promise.all(document.getAnimations().map(animation => animation.finished.catch(() => {}))))
    const ending = pixels(await page.screenshot({ path: capturePath(page, '13-horizon') }), 1)
    const crown = height - (width <= 928 ? 56 : 104)
    const blue = [-2, -1, 0, 1, 2].map(dy => ending.at(width / 2, crown + dy + 0.5, 2))
    expect(Math.max(...blue)).toBeGreaterThan(90)
    if (height <= 320) await capture(page, 'normal-flow', true)
    expect(errors).toEqual([])
  })
}

async function compareMark(page: Page, density: number, at: number) {
  await move(page, at)
  const { scene: { x, endY, plane } } = await measure(page)
  const shot = await page.screenshot()
  const image = pixels(shot, density)
  // Independently scale the unmodified, verified PNG into an identical
  // backing store. The centerlines below come from the supplied JSON.
  const original = await page.evaluate(({ x, endY, plane }) => {
    const stage = document.querySelector<HTMLCanvasElement>('.stage canvas')!
    const ctx = document.createElement('canvas').getContext('2d')!
    ctx.canvas.width = stage.width
    ctx.canvas.height = stage.height
    ctx.scale(stage.width / stage.clientWidth, stage.height / stage.clientHeight)
    ctx.drawImage(document.querySelector<HTMLImageElement>('.icon')!, x - plane / 2, endY - plane / 2, plane, plane)
    return ctx.canvas.toDataURL().split(',')[1]
  }, { x, endY, plane })
  const canonical = pixels(Buffer.from(original, 'base64'), await page.evaluate(() =>
    document.querySelector<HTMLCanvasElement>('.stage canvas')!.width / innerWidth))
  const scale = plane / 1024
  const offsets: number[] = [], widths: number[] = [], samples: number[] = []
  for (const side of Object.values(master.curves)) {
    for (let i = 12; i < 189; i++) {
      const k = i < 100 ? 0 : 3
      const t = i / 100 - k / 3, s = 1 - t
      const axis = (n: number) => s ** 3 * side[k][n] + 3 * s * s * t * side[k + 1][n] +
        3 * s * t * t * side[k + 2][n] + t ** 3 * side[k + 3][n]
      const derivative = (n: number) => s * s * (side[k + 1][n] - side[k][n]) +
        2 * s * t * (side[k + 2][n] - side[k + 1][n]) + t * t * (side[k + 3][n] - side[k + 2][n])
      const dx = derivative(0), dy = derivative(1), length = Math.hypot(dx, dy)
      const cx = x + (axis(0) - 512) * scale, cy = endY + (axis(1) - 512) * scale
      const normal = [cx, cy, dy / length, -dx / length, Math.ceil(8 * scale)] as const
      const actual = ridge(image, ...normal), expected = ridge(canonical, ...normal)
      offsets.push(Math.abs(actual.center))
      widths.push(Math.abs(actual.width - expected.width))
      samples.push(Math.abs(actual.high - expected.high))
    }
  }
  const error: number[] = []
  for (let i = -120; i <= 120; i += 2) for (let j = -40; j <= 40; j += 2) {
    for (const channel of [0, 1, 2]) {
      const point = [x + i * scale, endY + j * scale, channel] as const
      error.push(Math.abs(image.at(...point) - canonical.at(...point)))
    }
  }
  const flare = image.at(x + (master.flareAnchor[0] - 512) * scale, endY + (master.flareAnchor[1] - 512) * scale)
  return {
    at, flare, median: percentile(offsets, 0.5), p95: percentile(offsets, 0.95),
    width95: percentile(widths, 0.95), crest95: percentile(samples, 0.95),
    profileError: error.reduce((sum, v) => sum + v) / error.length,
  }
}

for (const [width, height] of [[1440, 900], [390, 844]]) for (const density of [1, 2]) {
  test(`registered B0 silhouette, tips, light profile and exposure at ${width} × ${height} @${density}x`, async ({ browser, baseURL }, info) => {
    test.setTimeout(90_000)
    const page = await browser.newPage({ baseURL, viewport: { width, height }, deviceScaleFactor: density })
    try {
      await page.goto('./')
      await page.evaluate(() => document.fonts.ready)
      await expect(page.locator('.opening')).toHaveClass(/motion/)
      const measurements = []
      for (const p of [0.488, 0.5, 0.521, 0.551, 0.588, 0.606, 0.612, 0.627, 0.642, 0.645]) {
        if (p >= 0.612) measurements.push(await compareMark(page, density, p))
        else await move(page, p)
        await capture(page, `optics-${p}-${density}x`)
      }
      const json = JSON.stringify(measurements)
      await info.attach('B0 optical profile', { body: json, contentType: 'application/json' })
      await writeFile(capturePath(page, `profile-${density}x`).replace('.png', '.json'), json)
      for (const result of measurements) {
        expect(result.flare).toBeGreaterThan(125)
        expect(result.median).toBeLessThan(0.8)
        expect(result.p95).toBeLessThan(1.6)
        expect(result.profileError).toBeLessThan(18)
        expect(result.width95).toBeLessThan(1.6)
        if (result.at === 0.645) {
          expect(result.profileError).toBeLessThan(4)
          expect(result.crest95).toBeLessThan(20)
          expect(result.width95).toBeLessThan(0.85)
        }
      }
    } finally {
      await page.close()
    }
  })
}

test('fast jumps, reversal and restoration keep the same points, source, scale and opacity', async ({ page }) => {
  test.setTimeout(90_000)
  await page.goto('./')
  await page.evaluate(() => document.fonts.ready)
  await expect(page.locator('.opening')).toHaveClass(/motion/)
  const samples = [0, 0.159, 0.32, 0.41, 0.435, 0.455, 0.488, 0.5, 0.521, 0.588, 0.606, 0.612,
    0.627, 0.645, 0.71, 0.735, 0.76, 0.8, 0.83, 0.855, 0.875, 0.9, 0.91, 0.97, 1]
  const frames: string[] = []
  for (const p of [...samples, ...samples.toReversed()]) {
    await move(page, p)
    frames.push(await page.evaluate(() => JSON.stringify([
      document.querySelector<HTMLCanvasElement>('.stage canvas')!.toDataURL(),
      ...Array.from(document.querySelectorAll('.product *, .words, .description, .conclusion, .identity, .maker'),
        n => [getComputedStyle(n).opacity, getComputedStyle(n).transform]),
    ])))
  }
  for (let i = 0; i < samples.length; i++) {
    expect(frames[i] === frames[frames.length - 1 - i], `frame at ${samples[i]} changed on reversal`).toBe(true)
    if (i) expect(frames[i] !== frames[i - 1], `frozen frame at ${samples[i]}`).toBe(true)
  }
  await move(page, 1)
  await expect(page.locator('.stage')).toBeInViewport({ ratio: 1 })
  await move(page, 0.32)
  const position = await page.evaluate(() => window.scrollY)
  // WebKit persists the last scroll to session history asynchronously.
  await page.waitForTimeout(450)
  await page.reload()
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(position)
  await expect(page.locator('.stereo .words')).toHaveCSS('opacity', '1')
})

test('clearance keeps the bright rim out of the words and the icon above the title', async ({ page }) => {
  test.setTimeout(90_000)
  await page.goto('./')
  await page.evaluate(() => document.fonts.ready)
  for (const [width, height] of [[1440, 900], [390, 844], [768, 1024], [320, 568], [844, 390]]) {
    await page.setViewportSize({ width, height })
    await move(page, 0)
    await expect(page.locator('.opening')).toHaveClass(/motion/)
    for (const p of [0.15, 0.167, 0.175, 0.32, 0.36, 0.37, 0.38, 0.51, 0.588, 0.612, 0.645, 0.675, 0.735, 0.855, 0.87, 0.885, 0.91, 1]) {
      await move(page, p)
      const result = await page.evaluate(() => {
        const ctx = document.querySelector<HTMLCanvasElement>('.stage canvas')!.getContext('2d')!
        let max = 0
        for (const el of document.querySelectorAll('.words, .identity, nav, .conclusion, .caption')) {
          if (Number(getComputedStyle(el).opacity) < 0.01) continue
          const text = document.createRange()
          text.selectNodeContents(el)
          for (const rect of text.getClientRects()) {
            if (!rect.width || !rect.height) continue
            const rgba = ctx.getImageData(rect.x, rect.y, Math.ceil(rect.width), Math.ceil(rect.height)).data
            for (let i = 0; i < rgba.length; i += 4) max = Math.max(max, rgba[i + 1] * rgba[i + 3] / 255)
          }
        }
        const title = document.querySelector('h1')!
        const icon = document.querySelector('.icon')!.getBoundingClientRect()
        return { max, overlap: +getComputedStyle(title).opacity > 0 && title.getBoundingClientRect().top < icon.bottom }
      })
      expect(result.max, `light under text at ${width} × ${height}, p = ${p}`).toBeLessThan(88)
      expect(result.overlap).toBe(false)
    }
  }
})

// Sample the composited light one physical scroll step either side of
// each material change. The DOM icon and the canvas share this same axis.
for (const [width, height] of [[1440, 900], [390, 844]]) {
  test(`the glint and product stay registered through handoffs and release at ${width} × ${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height })
    await page.goto('./')
    await page.evaluate(() => document.fonts.ready)
    await expect(page.locator('.opening')).toHaveClass(/motion/)
    const travel = await page.locator('.opening').evaluate(el => el.getBoundingClientRect().height - innerHeight)
    for (const p of [0.612, 0.642, 0.735, 0.76, 0.91, 0.98]) {
      const readings = []
      for (const y of [Math.ceil(travel * p) - 1, Math.floor(travel * p) + 1]) {
        await page.evaluate(y => scrollTo(0, y), y)
        await settle(page)
        const { scene } = await measure(page)
        const rect = (await page.locator('.icon').boundingBox())!
        const x = p < 0.7 ? scene.x : rect.x + rect.width / 2
        const cy = p < 0.7 ? scene.endY : rect.y + rect.height / 2
        const size = p < 0.7 ? scene.plane : rect.width
        const image = pixels(await page.screenshot(), 1)
        let power = 0, mx = 0, my = 0, peak = 0
        for (let i = -55; i <= 55; i++) for (let j = -38; j <= 38; j++) {
          const gain = Math.max(0, image.at(x + i * size / 1024, cy + j * size / 1024) - 40)
          power += gain
          mx += i * gain
          my += j * gain
          peak = Math.max(peak, gain)
        }
        expect(peak).toBeGreaterThan(60)
        readings.push({ power, x: x + mx / power * size / 1024, y: cy + my / power * size / 1024 })
      }
      const [a, b] = readings
      expect(Math.abs(a.power / b.power - 1), `exposure step at ${p}`).toBeLessThan(0.12)
      expect(Math.hypot(a.x - b.x, a.y - b.y), `light jump at ${p}`).toBeLessThan(1.5)
    }

    await move(page, 1)
    const positions = () => page.evaluate(() =>
      ['.stage', '.icon', 'h1', '.motto', '.platforms', '#features'].map(s => document.querySelector(s)!.getBoundingClientRect().top))
    const rest = await positions()
    expect(Math.abs(rest.at(-1)! - height)).toBeLessThan(1)
    await page.evaluate(() => scrollBy(0, 32))
    await settle(page)
    const released = await positions()
    for (const [i, top] of rest.entries()) expect(Math.abs(top - released[i] - 32)).toBeLessThan(1)
  })
}
