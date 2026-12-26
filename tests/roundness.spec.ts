import { writeFile } from 'node:fs/promises'
import { test, expect } from '@playwright/test'
import { capturePath, move, settle, viewports } from './browser.ts'
import { diagnostic, diameters, listen, measure, overlay, pixels, projection, sampleCircles } from './optics.ts'

test.describe.configure({ mode: 'parallel' })

// The two 320px-high layouts intentionally use stills in normal flow.
const sizes = viewports.filter(([, height]) => height > 320)

for (const [width, height] of sizes) for (const density of [1, 2]) {
  test(`composited parent diameters, radial ridges and contact at ${width} × ${height} @${density}x`,
    async ({ browser, baseURL }, info) => {
      test.setTimeout(120_000)
      const page = await browser.newPage({ baseURL, viewport: { width, height }, deviceScaleFactor: density })
      const results = []
      try {
        await listen(page)
        await page.goto('./')
        await page.evaluate(() => document.fonts.ready)
        await expect(page.locator('.opening')).toHaveClass(/motion/)
        await settle(page)
        const full = width === 1440 || width === 390
        const poses = full ? [0.35, 0.41, 0.435, 0.455, 0.471, 0.488, 0.495, 0.499, 0.5, 0.501, 0.521, 0.551, 0.588]
          : [0.435, 0.455, 0.5, 0.551, 0.588]
        for (const p of poses) {
          // Round down to the final circular frame before the correction.
          if (p === 0.588) {
            await page.evaluate(() => {
              const travel = document.querySelector('.opening')!.getBoundingClientRect().height -
                document.querySelector('.stage')!.getBoundingClientRect().height
              scrollTo(0, Math.floor(0.588 * travel))
            })
            await settle(page)
          } else await move(page, p)
          const bounds = await measure(page)
          const { expected } = bounds
          const { circles, source, axes } = await projection(page)
          expect(circles, `p = ${p}`).toHaveLength(2)
          expect(axes[0]).toBe(axes[1])
          for (const [i, r] of [expected.left, expected.right].entries()) {
            expect(circles[i].dot).toBeCloseTo(0, 7)
            expect(circles[i].difference).toBeLessThan(0.01)
            expect(circles[i].dx).toBeCloseTo(2 * r.radius, 3)
            expect(circles[i].cx).toBeCloseTo(r.cx + bounds.left, 3)
            expect(circles[i].cy).toBeCloseTo(r.cy + bounds.top, 3)
          }
          const shot = await page.screenshot()
          const image = pixels(shot, density)
          const stats = sampleCircles(image, bounds)
          const tag = `${p} @${density}x`
          expect(stats.samples, tag).toBeGreaterThan(80)
          expect(stats.within, tag).toBeGreaterThanOrEqual(0.95)
          expect(stats.peak95, tag).toBeLessThanOrEqual(1.5)
          let contactError: number | undefined, crestError: number | undefined
          if (p >= 0.488) {
            expect(source.length, tag).toBeGreaterThan(0)
            expect(source[0][0]).toBeCloseTo(expected.flare[0], 3)
            expect(source[0][1]).toBeCloseTo(expected.flare[1], 3)
            if (p === 0.5) {
              const axis = bounds.scene.x
              contactError = Math.hypot(source[0][0] - axis, source[0][1] - bounds.scene.y)
              expect(contactError).toBeLessThan(1)
              let power = 0, moment = 0
              for (let i = -20; i <= 20; i++) {
                const red = image.at(axis + i / 4, bounds.scene.y)
                power += red
                moment += red * i / 4
              }
              crestError = Math.abs(moment / power)
              expect(crestError).toBeLessThan(1)
              expect(image.at(axis, bounds.scene.y)).toBeGreaterThan(150)
            }
          }
          if (p === 0.435 || p === 0.455) {
            await writeFile(capturePath(page, `overlay-${p}-${density}x`), await overlay(page, expected))
          }
          const raster = []
          if ([0.435, 0.455, 0.5, 0.588].includes(p)) {
            // Remove text from the white-on-black scanlines only. Keep
            // the same layout, CSS ancestors, backing store and browser zoom.
            const hidden = await page.addStyleTag({ content: '.masthead, .moment { visibility: hidden }' })
            for (const [i, { cx, cy, radius }] of [expected.left, expected.right].entries()) {
              const center = Math.max(width / 2, radius + 15)
              const offset = width - 2 * center
              const first = pixels(await diagnostic(page, i, center - cx, height / 2 - cy), density)
              // When the parent is wider than the phone, sample its other
              // extremum after translating by a known amount, never scaling.
              const last = offset === 0 ? first : pixels(await diagnostic(page, i, center - cx + offset, height / 2 - cy), density)
              const measured = diameters(first, last, center, height / 2, radius, offset)
              expect(measured.difference, tag).toBeLessThanOrEqual(1)
              expect(Math.abs(measured.dx - radius * 2), tag).toBeLessThanOrEqual(1)
              expect(Math.abs(measured.dy - radius * 2), tag).toBeLessThanOrEqual(1)
              raster.push(measured)
            }
            await hidden.evaluate(el => el.parentNode!.removeChild(el))
          }
          results.push({ target: p, actual: bounds.p, circles, raster, stats, contactError, crestError })
        }
        const json = JSON.stringify(results)
        await writeFile(capturePath(page, `roundness-${density}x`).replace('.png', '.json'), json)
        await info.attach('screen measurements', { body: json, contentType: 'application/json' })
      } finally {
        await page.close()
      }
    })
}

test('the transform and screenshot checks both reject a temporary two-percent stretch', async ({ page }) => {
  await listen(page)
  await page.goto('./')
  await expect(page.locator('.opening')).toHaveClass(/motion/)
  await move(page, 0.435)
  const { expected } = await measure(page)
  const { cx, cy, radius } = expected.left
  await page.locator('.frame').evaluate(el => { el.style.transform = 'scaleX(1.02)' })
  try {
    const { circles } = await projection(page)
    expect(circles[0].difference).toBeCloseTo(radius * 0.04, 2)
    const shot = pixels(await diagnostic(page, 0, 720 - cx), 1)
    expect(diameters(shot, shot, 720, cy, radius, 0).difference).toBeGreaterThan(10)
  } finally {
    await page.locator('.frame').evaluate(el => { el.style.transform = '' })
  }
  await move(page, 0.455)
  expect((await projection(page)).circles[0].difference).toBeLessThan(0.01)
})
