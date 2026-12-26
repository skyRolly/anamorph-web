import { readFileSync } from 'node:fs'
import { move, capture } from './browser.ts'
import { test, expect, type Page } from '@playwright/test'
import type { Point, Rim } from '../src/geometry.ts'

const reference = JSON.parse(readFileSync('reference/b0-centerlines.json', 'utf8')) as {
  curves: { left: Rim, right: Rim }, flareAnchor: Point
}
const viewports = [
  [1920, 1080], [1440, 900], [1366, 768], [390, 844], [360, 800], [320, 568], [768, 1024],
  [1024, 768], [844, 390], [667, 320], [568, 320],
]
const moments = [
  [0, '01-mono', '.mono .words'],
  [0.43, '02-stereo', '.stereo .words'],
  [0.64, '03-lens', null],
  [0.85, '04-mark', '.mark .conclusion'],
  [1, '05-field', '.field .conclusion'],
] as const

async function checkMark(page: Page, plane: number, cy: number) {
  // Sample the rendered cores, independent of the site's Bézier and layout
  // functions. Only the nearly invisible terminal fades are omitted.
  const result = await page.evaluate(({ reference, plane, cy }) => {
    const canvas = document.querySelector('canvas')!
    const { width, height } = canvas
    const ratio = width / canvas.clientWidth
    const data = canvas.getContext('2d')!.getImageData(0, 0, width, height).data
    function brightness(x: number, y: number) {
      const offset = 4 * (Math.floor(y) * width + Math.floor(x))
      return data[offset] * data[offset + 3] / 255
    }
    const atX = (x: number) => width / 2 + (x - 512) * plane / 1024 * ratio
    const atY = (y: number) => (cy + (y - 512) * plane / 1024) * ratio
    const errors: number[] = []
    for (const side of Object.values(reference.curves)) {
      for (let i = 12; i < 189; i++) {
        const k = i < 100 ? 0 : 3
        const t = i / 100 - (k ? 1 : 0)
        const s = 1 - t
        const position = (axis: number) => s ** 3 * side[k][axis] + 3 * s * s * t * side[k + 1][axis]
          + 3 * s * t * t * side[k + 2][axis] + t ** 3 * side[k + 3][axis]
        const x = atX(position(0))
        const y = atY(position(1))
        let best = 0
        let peak = -1
        for (let j = Math.floor(x - 4 * ratio); j <= Math.ceil(x + 4 * ratio); j++) {
          const red = brightness(j, y)
          if (red > best) {
            best = red
            peak = j + 0.5
          }
        }
        errors.push(Math.abs(peak - x) / ratio)
      }
    }
    errors.sort((a, b) => a - b)
    const [x, y] = reference.flareAnchor
    return {
      median: errors[Math.floor(errors.length / 2)],
      p95: errors[Math.floor(errors.length * 0.95)],
      flare: brightness(atX(x), atY(y)),
    }
  }, { reference, plane, cy })
  expect(result.flare).toBeGreaterThan(230)
  expect(result.median).toBeLessThan(0.8)
  expect(result.p95).toBeLessThan(1.6)
  await test.info().attach('B0 rendered core offsets in CSS pixels', { body: JSON.stringify(result), contentType: 'application/json' })
}

for (const [width, height] of viewports) {
  test(`landmarks and feature index at ${width} × ${height}`, async ({ page }) => {
    const errors: string[] = []
    page.on('pageerror', error => errors.push(error.message))
    page.on('response', response => { if (response.status() >= 400) errors.push(response.url()) })
    await page.setViewportSize({ width, height })
    await page.goto('./')
    await page.evaluate(() => document.fonts.ready)
    await expect(page.locator('.opening')).toHaveClass(/motion/)
    for (const [p, name, visible] of moments) {
      await move(page, p)
      await expect(page.locator('.masthead')).toBeInViewport({ ratio: 1 })
      await expect(page.locator('.description')).toHaveCSS('opacity', p < 1 ? '1' : '0')
      await expect(page.locator('.axes')).toHaveCSS('opacity', p < 1 ? '0' : '1')
      for (const [, , selector] of moments) {
        if (selector) await expect(page.locator(selector)).toHaveCSS('opacity', selector === visible ? '1' : '0')
      }
      if (visible) await expect(page.locator(visible)).toBeInViewport({ ratio: 1 })
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width)
      if (p === 0.85 && width === 1440) await checkMark(page, 806, 374)
      if (p === 0.85 && width === 390) await checkMark(page, width * 1.29, height * 374 / 900)
      await capture(page, name)
    }

    await page.getByRole('link', { name: 'Features' }).click()
    await expect(page).toHaveURL(/#features$/)
    await expect(page.getByRole('heading', { name: 'Features' })).toBeInViewport()
    const lines = page.locator('.measure > details > summary')
    await expect(lines).toHaveCount(4)
    if (height >= 700) await expect(lines.last()).toBeInViewport({ ratio: 1 })
    await capture(page, '06-features')
    expect(errors).toEqual([])
  })
}

test('reverse and fast direct jumps produce the same drawing, including at the crossing', async ({ page }) => {
  await page.goto('./')
  await page.evaluate(() => document.fonts.ready)
  const samples = [0, 0.18, 0.43, 0.64, 0.683, 0.85, 0.943, 1]
  const frames: string[] = []
  for (const p of [...samples, ...samples.toReversed()]) {
    await move(page, p)
    frames.push(await page.evaluate(() => document.querySelector('canvas')!.toDataURL()))
  }
  for (let i = 0; i < samples.length; i++) {
    expect(frames[i] === frames[frames.length - 1 - i], `frame at ${samples[i]} changed on reversal`).toBe(true)
    if (i) expect(frames[i] !== frames[i - 1]).toBe(true)
  }
  await move(page, 1)
  await expect(page.locator('.stage')).toBeInViewport({ ratio: 1 })
  await move(page, 0.43)
  // WebKit persists the last scroll to session history asynchronously.
  await page.waitForTimeout(450)
  await page.reload()
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(774)
  await expect(page.locator('.stereo .words')).toHaveCSS('opacity', '1')
})

test('no bright edge reaches the words as the lens narrows', async ({ page }) => {
  await page.goto('./')
  await page.evaluate(() => document.fonts.ready)
  for (const [width, height] of [[1440, 900], [390, 844], [768, 1024], [568, 320]]) {
    await page.setViewportSize({ width, height })
    await move(page, 0)
    await expect(page.locator('.opening')).toHaveClass(/motion/)
    for (const p of [0.21, 0.23, 0.235, 0.43, 0.5, 0.52, 0.53, 0.535, 0.68, 0.79]) {
      await move(page, p)
      const brightest = await page.evaluate(() => {
        const ctx = document.querySelector('canvas')!.getContext('2d')!
        let max = 0
        for (const el of document.querySelectorAll('.words, .brand, nav, .conclusion, .caption')) {
          if (Number(getComputedStyle(el).opacity) < 0.01) continue
          const text = document.createRange()
          text.selectNodeContents(el)
          for (const rect of text.getClientRects()) {
            if (!rect.width || !rect.height) continue
            const rgba = ctx.getImageData(rect.x, rect.y, Math.ceil(rect.width), Math.ceil(rect.height)).data
            for (let i = 0; i < rgba.length; i += 4) {
              max = Math.max(max, rgba[i + 1] * rgba[i + 3] / 255)
            }
          }
        }
        return max
      })
      expect(brightest, `unexpected light under text at ${width} × ${height}, p = ${p}`).toBeLessThan(88)
    }
  }
})
