import { readFileSync } from 'node:fs'
import { PNG } from 'pngjs'
import type { Page } from '@playwright/test'
import { layout, type Frame, type Layout, type Point, type Rim } from '../src/geometry.ts'

export const master = JSON.parse(readFileSync('reference/b0-centerlines.json', 'utf8')) as {
  curves: { left: Rim, right: Rim }, flareAnchor: Point
}

type Geometry = Pick<Frame, 'left' | 'right' | 'gap' | 'radius' | 'flare'>
const reference = await import(new URL('../reference/reveal/arc-geometry.mjs', import.meta.url).href) as {
  pose: (p: number, master: unknown, scene: Layout) => Geometry
}

export async function measure(page: Page) {
  const bounds = await page.evaluate(() => {
    const rect = (s: string) => document.querySelector(s)!.getBoundingClientRect()
    const { width, height, top, left } = rect('.stage canvas')
    const slot = rect('.icon-slot')
    const opening = rect('.opening')
    return {
      width, height, top, left, p: -opening.top / (opening.height - height),
      headerBottom: rect('.masthead').bottom - top,
      captionTop: rect('.description').top - top,
      titleHeight: document.querySelector<HTMLElement>('.conclusion')!.offsetHeight,
      slot: { x: slot.x + slot.width / 2 - left, y: slot.y + slot.height / 2 - top, size: slot.width },
      nameTop: document.querySelector<HTMLElement>('h1')!.offsetTop,
    }
  })
  const scene = layout(bounds)
  return { ...bounds, scene, expected: reference.pose(bounds.p, master, scene) }
}

type Transform = [number, number, number, number, number, number]
type Arc = { x: number, y: number, r: number, matrix: Transform }
type Paths = { circles: Arc[], source: Point[] }

// Observe native path calls on the live stage, before any compositing.
// This instrumentation is installed by Playwright only.
export async function listen(page: Page) {
  await page.addInitScript(() => {
    const data: Paths = { circles: [], source: [] }
    Object.defineProperty(window, 'drawnPaths', { value: data })
    const proto = CanvasRenderingContext2D.prototype
    const { clearRect, arc, translate } = proto
    proto.clearRect = function (...args) {
      if (this.canvas.matches('.stage canvas')) { data.circles = []; data.source = [] }
      clearRect.apply(this, args)
    }
    proto.arc = function (...args) {
      const [x, y, r] = args
      if (this.canvas.matches('.stage canvas') && y > 0 && args[4] - args[3] === 2 * Math.PI) {
        const { a, b, c, d, e, f } = this.getTransform()
        data.circles.push({ x, y, r, matrix: [a, b, c, d, e, f] })
      }
      arc.apply(this, args)
    }
    proto.translate = function (...args) {
      if (this.canvas.matches('.stage canvas')) {
        const point = this.getTransform().transformPoint({ x: args[0], y: args[1] })
        data.source.push([point.x, point.y])
      }
      translate.apply(this, args)
    }
  })
}

export async function projection(page: Page) {
  return page.evaluate(() => {
    const canvas = document.querySelector<HTMLCanvasElement>('.stage canvas')!
    const paths = Reflect.get(window, 'drawnPaths') as Paths
    const bounds = canvas.getBoundingClientRect()
    // Compose all CSS ancestors. Translation is measured by the final
    // bounding rectangle. Check for rotation, skew and nonuniform scale.
    let css = new DOMMatrix()
    for (let el: HTMLElement | null = canvas; el; el = el.parentElement) {
      const style = getComputedStyle(el)
      if (style.scale !== 'none' || style.rotate !== 'none' || style.perspective !== 'none') {
        throw new Error('Unexpected individual transform on the canvas chain')
      }
      if (style.transform !== 'none') css = new DOMMatrix(style.transform).multiply(css)
    }
    if (!css.is2D || css.b || css.c || css.a <= 0 || css.d <= 0) throw new Error('Unexpected axis rotation or skew')
    const sx = bounds.width / canvas.width, sy = bounds.height / canvas.height
    const source = paths.source.map(([x, y]) => [bounds.left + x * sx, bounds.top + y * sy])
    const circles = paths.circles.map(({ x, y, r, matrix }) => {
      const m = new DOMMatrix().translate(bounds.left, bounds.top).scale(sx, sy).multiply(new DOMMatrix(matrix))
      const center = m.transformPoint({ x, y })
      const dx = 2 * r * Math.hypot(m.a, m.b), dy = 2 * r * Math.hypot(m.c, m.d)
      const dot = m.a * m.c + m.b * m.d
      return { cx: center.x, cy: center.y, dx, dy, dot, difference: Math.abs(dx - dy) }
    })
    return { circles, source, axes: [css.a, css.d] }
  })
}

// Superimpose the two independently predicted circles in CSS space, without
// using the observed path or its transform to determine their positions.
export async function overlay(page: Page, expected: Geometry) {
  await page.evaluate(rings => {
    const canvas = document.querySelector<HTMLCanvasElement>('.stage canvas')!
    const ctx = canvas.getContext('2d')!
    const rect = canvas.getBoundingClientRect()
    ctx.save()
    ctx.setTransform(canvas.width / rect.width, 0, 0, canvas.height / rect.height, 0, 0)
    ctx.lineWidth = 1
    ctx.setLineDash([5, 5])
    for (const [i, { cx, cy, radius }] of rings.entries()) {
      const guide = new Path2D()
      guide.arc(cx, cy, radius, 0, 2 * Math.PI)
      ctx.strokeStyle = i ? '#ffaf65' : '#eb81c6'
      ctx.stroke(guide)
    }
    ctx.restore()
  }, [expected.left, expected.right].map(({ cx, cy, radius }) => ({ cx, cy, radius })))
  return page.screenshot()
}

// Re-stroke the observed native path, using its recorded CTM in the very
// same canvas. Translate it to expose otherwise offscreen extrema.
export async function diagnostic(page: Page, index: number, offset: number, dy = 0) {
  await page.evaluate(({ index, offset, dy }) => {
    const canvas = document.querySelector<HTMLCanvasElement>('.stage canvas')!
    const { circles } = Reflect.get(window, 'drawnPaths') as Paths
    const ctx = canvas.getContext('2d')!
    ctx.save()
    ctx.resetTransform()
    ctx.globalCompositeOperation = 'source-over'
    ctx.globalAlpha = 1
    ctx.fillStyle = '#000'
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    const { x, y, r, matrix } = circles[index]
    ctx.setTransform(...matrix)
    const ring = new Path2D()
    ring.arc(x + offset, y + dy, r, 0, 2 * Math.PI)
    ctx.strokeStyle = '#fff'
    ctx.lineWidth = 2
    ctx.stroke(ring)
    ctx.restore()
  }, { index, offset, dy })
  return page.screenshot()
}

// Decode actual viewport PNGs outside the browser. Bilinear interpolation
// samples at the physical pixel centers along a CSS-space radial normal.
export function pixels(bytes: Buffer, density: number) {
  const { width, height, data } = PNG.sync.read(bytes)
  function at(x: number, y: number, channel = 0) {
    const fx = x * density - 0.5, fy = y * density - 0.5
    const ix = Math.floor(fx), iy = Math.floor(fy)
    const a = fx - ix, b = fy - iy
    const index = (iy * width + ix) * 4 + channel
    const next = index + width * 4
    return (1 - b) * ((1 - a) * data[index] + a * data[index + 4]) +
      b * ((1 - a) * data[next] + a * data[next + 4])
  }
  return { at, width: width / density, height: height / density }
}

type Image = ReturnType<typeof pixels>

export function diameters(first: Image, last: Image, cx: number, cy: number, r: number, offset: number) {
  // Subpixel centroid of a two-pixel white stroke on black, averaged
  // across three parallel scanlines to suppress raster quantization.
  function crest(x: number, y: number, horizontal: boolean, shot: Image) {
    let sum = 0, position = 0
    for (let k = -1; k <= 1; k++) for (let j = -100; j <= 100; j++) {
      const delta = j / 10
      const weight = shot.at(x + (horizontal ? delta : k), y + (horizontal ? k : delta))
      position += delta * weight
      sum += weight
    }
    if (!(sum > 2500)) throw new Error(`Missing diagnostic circle near ${x}, ${y}`)
    return position / sum + (horizontal ? x : y)
  }
  const dx = crest(cx + offset + r, cy, true, last) - offset - crest(cx - r, cy, true, first)
  const dy = crest(cx, cy + r, false, first) - crest(cx, cy - r, false, first)
  return { dx, dy, difference: Math.abs(dx - dy) }
}

export function percentile(values: number[], fraction: number) {
  return values.toSorted((a, b) => a - b)[Math.floor((values.length - 1) * fraction)]
}

// For a broad or flat crest, use its half-maximum center. Also track the
// brightest sample independently so a doubled highlight cannot pass unnoticed.
export function ridge(image: Image, x: number, y: number, nx: number, ny: number, span: number) {
  const profile: number[] = []
  for (let i = -span * 8; i <= span * 8; i++) profile.push(image.at(x + nx * i / 8, y + ny * i / 8))
  const high = Math.max(...profile)
  const half = (high + Math.min(profile[0], profile.at(-1)!)) / 2
  const start = profile.findIndex(n => n >= half)
  const end = profile.findLastIndex(n => n >= half)
  const peak = profile.indexOf(high)
  return { high, center: (start + end) / 16 - span, peak: peak / 8 - span, width: (end - start + 1) / 8 }
}

export function sampleCircles(image: Image, bounds: Awaited<ReturnType<typeof measure>>) {
  const { left, top, expected } = bounds
  const offsets: number[] = [], peaks: number[] = [], outliers: number[][] = []
  for (const [ring, other, sign] of [[expected.left, expected.right, 1], [expected.right, expected.left, -1]] as const) {
    for (let i = -360; i < 360; i++) {
      const angle = i * Math.PI / 360
      if (ring.light(angle) < 0.05) continue
      const [x, y] = ring.point(angle)
      if (Math.abs(Math.hypot(x - other.cx, y - other.cy) - other.radius) < 12) continue
      if (x < 8 || y < 8 || x > image.width - 8 || y > image.height - 8) continue
      const result = ridge(image, left + x, top + y, sign * Math.cos(angle), Math.sin(angle), 6)
      if (result.high < 28) continue
      offsets.push(Math.abs(result.center))
      peaks.push(Math.abs(result.peak))
      if (Math.max(Math.abs(result.center), Math.abs(result.peak)) > 1.5) {
        outliers.push([sign, i / 2, result.center, result.peak])
      }
    }
  }
  return {
    samples: offsets.length, within: 1 - outliers.length / offsets.length,
    p95: percentile(offsets, 0.95), maximum: Math.max(...offsets), peak95: percentile(peaks, 0.95), outliers,
  }
}
