import { initialPreset, presets } from './catalog.ts'

export const clamp = (x: number, low: number, high: number) => Math.max(low, Math.min(high, x))
const defaults = [180, 800, 3000]
const gap = 46
export const labelWidth = 38

// In PresetManager only Wide Master overrides the per-band width defaults.
// The global Width of each preset is already in its audio render.
function factoryWidths(preset: number) {
  return presets[preset] === 'Wide Master' ? [.9, 1, 1, 1.25] : [1, 1, 1, 1]
}

// The plug-in's ruler isn't a straight log axis. Interpolate its measured anchors
// with cubic Hermite segments in log Hz. Use the same curve for drag and paint.
const logHz = [20, 50, 100, 300, 600, 1000, 3000, 6000, 10000, 20000].map(Math.log)
const stops = [0, .083333, .166667, .333333, .416667, .5, .666667, .791667, .875, 1]
const slopes = stops.slice(1).map((v, i) => (v - stops[i]) / (logHz[i + 1] - logHz[i]))
const tangent = stops.map((_, i) => i === 0 ? slopes[0] : i === slopes.length ? slopes[i - 1]
  : (slopes[i - 1] + slopes[i]) * .5)

function fraction(f: number) {
  let i = 0
  while (i < slopes.length - 1 && f > logHz[i + 1]) i++
  const h = logHz[i + 1] - logHz[i]
  const t = (f - logHz[i]) / h
  return stops[i] + (stops[i + 1] - stops[i]) * t * t * (3 - 2 * t)
    + h * t * (1 - t) * ((1 - t) * tangent[i] - t * tangent[i + 1])
}

export function xAt(hz: number, width: number) {
  return 1 + (width - 2) * fraction(Math.log(clamp(hz, 20, 20000)))
}

export function frequency(x: number, width: number) {
  const ratio = (x - 1) / (width - 2)
  if (ratio <= 0) return 20
  if (ratio >= 1) return 20000
  let a = logHz[0], b = logHz[logHz.length - 1]
  for (let i = 0; i < 30; i++) {
    const middle = .5 * (a + b)
    if (fraction(middle) < ratio) a = middle
    else b = middle
  }
  return Math.exp((a + b) / 2)
}

export const formatHz = (hz: number) => hz >= 1000 ? (hz / 1000).toFixed(2) + 'k' : String(Math.round(hz))

// Reserve space for the remaining targets before placing each one. This
// keeps their order even when several splits crowd the same plot edge.
function targetCenters(xs: number[], width: number, size: number) {
  if (!xs.length) return []
  const step = Math.min(size, (width - 2) / xs.length)
  let next = 1 + step / 2
  return xs.map((x, i) => {
    const center = clamp(x, next, width - 1 - step * (xs.length - i - .5))
    next = center + step
    return center
  })
}

function nearest(xs: number[], x: number, reach: number) {
  let index = -1
  xs.forEach((px, i) => {
    const distance = Math.abs(x - px)
    if (distance < reach) {
      index = i
      reach = distance
    }
  })
  return index
}

export function parseHz(input: string) {
  const cleaned = input.toLowerCase().replace(/[^\p{L}\p{N}.\-]/gu, '').replace(/(?!^)-/g, '')
  const match = /^(-?(?:\d+\.?\d*|\.\d+))(k|khz|hz)?$/.exec(cleaned)
  if (!match) return
  const n = Number(match[1])
  const kilo = match[2]?.startsWith('k') || (!match[2] && n > 0 && n < 20)
  return clamp(kilo ? n * 1000 : n, 20, 20000)
}

export const widthY = (value: number, height: number) => height - 39 - value * .5 * (height - 64)

export interface BandSettings {
  splits: number[]
  widths: number[]
  solo: number
  enabled: boolean
}

export function edited(settings: BandSettings, preset: number) {
  return settings.splits.length !== defaults.length ||
    defaults.some((hz, i) => hz !== settings.splits[i]) ||
    factoryWidths(preset).some((width, i) => width !== settings.widths[i])
}

export interface Point { x: number, y: number }
export interface Control {
  kind: 'split' | 'width' | 'solo' | 'remove' | 'add' | 'empty'
  index: number
}

// Project from the press positions on every move so a pushed neighbour returns
// to its original frequency when the pointer reverses direction.
function project(xs: number[], pin: number, width: number, mode: 'drag' | 'insert' | 'edit') {
  const last = xs.length - 1
  // Text entry needs space only between splits. Drag and reset also
  // reserve a gap at each edge of the plot.
  const gaps = mode === 'edit' ? Math.max(1, last) : last + 2
  const spacing = Math.min(gap, (width - 2) / gaps)
  const low = 1 + (mode === 'edit' ? 0 : spacing)
  const high = width - low
  if (mode === 'insert') {
    xs[pin] = clamp(xs[pin], low, high)
  } else {
    for (let i = 0; i <= last; i++) xs[i] = clamp(xs[i], low + i * spacing, high - (last - i) * spacing)
  }
  for (let i = pin - 1; i >= 0; i--) xs[i] = Math.min(xs[i], xs[i + 1] - spacing)
  for (let i = pin + 1; i <= last; i++) xs[i] = Math.max(xs[i], xs[i - 1] + spacing)
  if (mode === 'insert') {
    const shift = Math.min(Math.max(0, low - xs[0]), high - xs[last])
    return xs.map(x => clamp(x + shift, low, high))
  }
  return xs
}

export class Bands implements BandSettings {
  splits = defaults.slice()
  widths = factoryWidths(initialPreset)
  solo = 0
  preview = -1
  enabled = true
  width = 904
  height = 144

  get mask() { return this.preview < 0 ? this.solo : 1 << this.preview }
  get positions() { return this.splits.map(hz => xAt(hz, this.width)) }
  get edges() { return [1, ...this.positions, this.width - 1] }

  labelCenters(positions = this.positions) {
    return targetCenters(positions, this.width, labelWidth)
  }

  loadPreset(preset: number) {
    this.splits = defaults.slice()
    this.widths = factoryWidths(preset)
    this.solo = 0
    this.preview = -1
    this.enabled = true
  }

  // Typed limits can collapse the first or last band. Keep the targets in
  // band order and space their centres 24 px apart, even at an edge.
  get removeTargets(): Point[] {
    if (!this.splits.length) return []
    const xs = [1, ...this.positions].map(x => x + 12)
    return targetCenters(xs, this.width, 24).map(x => ({ x, y: this.height - 30 }))
  }

  settings(): BandSettings {
    return { splits: this.splits.slice(), widths: this.widths.slice(), solo: this.mask, enabled: this.enabled }
  }

  matches(settings: BandSettings) {
    return this.enabled === settings.enabled && (!this.enabled || (
      this.mask === settings.solo && this.splits.length === settings.splits.length &&
      this.splits.every((v, i) => v === settings.splits[i]) &&
      this.widths.every((v, i) => v === settings.widths[i])
    ))
  }

  // The painted 15 px label overlaps the enlarged touch target of the ×.
  // Use its full height for both taps, including rounded touch coordinates.
  frequencyLabel({ x, y }: Point) {
    if (Math.abs(y - (this.height - 14.5)) > 7.5) return -1
    // This identifies the label slot. A bare line can occupy the same space.
    return nearest(this.labelCenters(), x, 22)
  }

  hit(point: Point, touch = false, labelVisible?: (index: number) => boolean): Control {
    const { x, y } = point
    const positions = this.positions
    const close = nearest(positions, x, touch ? 12 : 7)
    const label = this.frequencyLabel(point)
    if (label >= 0) {
      // A displaced readout takes precedence over a line only while painted.
      return { kind: 'split', index: close >= 0 && !labelVisible?.(label) ? close : label }
    }
    const edges = [1, ...positions, this.width - 1]
    const b = positions.filter(px => x >= px).length
    const offset = x - edges[b]
    const span = edges[b + 1] - edges[b]
    if (span > 30 && Math.abs(offset - span / 2) <= (touch ? 15 : 9) && Math.abs(y - 11.5) <= (touch ? 12 : 7.5)) {
      return { kind: 'solo', index: b }
    }
    const reach = touch ? 10 : 7
    const remove = this.removeTargets.findIndex(p => Math.abs(x - p.x) <= reach && Math.abs(y - p.y) <= reach)
    if (remove >= 0) return { kind: 'remove', index: remove }
    if (close >= 0) return { kind: 'split', index: close }
    if (Math.abs(y - widthY(this.widths[b], this.height)) < (touch ? 13 : 8)) return { kind: 'width', index: b }
    return { kind: this.splits.length < 3 && span > 12 ? 'add' : 'empty', index: b }
  }

  setWidth(index: number, value: number) {
    this.widths[index] = Math.round(clamp(value, 0, 2) * 1000) / 1000
  }

  toggleSolo(index: number, exclusive: boolean) {
    const flag = 1 << index
    // Native Option-click clears the entire mask on any already-soloed band.
    this.solo = exclusive ? (this.solo & flag ? 0 : flag) : this.solo ^ flag
  }

  add(index: number, x: number) {
    if (this.splits.length >= 3) return
    const edges = this.edges
    const px = clamp(x, edges[index] + 6, edges[index + 1] - 6)
    const xs = this.positions
    xs.splice(index, 0, px)
    this.splits = project(xs, index, this.width, 'insert').map(p => frequency(p, this.width))
    this.widths.splice(index, 0, this.widths[index])
    // Only the lower half inherits a solo. Other bands keep their identity.
    const keep = (2 << index) - 1
    this.solo = (this.solo & keep) | ((this.solo & ~keep) << 1)
  }

  remove(index: number) {
    if (!this.splits.length) return
    this.splits.splice(Math.max(0, index - 1), 1)
    this.widths.splice(index, 1)
    const keep = (1 << index) - 1
    this.solo = (this.solo & keep) | ((this.solo >> 1) & ~keep)
  }

  setFrequency(index: number, hz?: number) {
    const value = clamp(hz ?? defaults[index], 20, 20000)
    // An equivalent entry must not re-project other splits after a resize.
    if (!Number.isFinite(value) || (hz !== undefined && value === this.splits[index])) return false
    const px = xAt(value, this.width)
    const xs = this.positions
    xs[index] = px
    const projected = project(xs, index, this.width, hz === undefined ? 'insert' : 'edit')
    const primary = projected[index] === px ? value : frequency(projected[index], this.width)
    return this.apply(projected, { index, hz: primary })
  }

  moveSplit(origins: number[], index: number, x: number) {
    const xs = origins.slice()
    xs[index] = x
    this.apply(project(xs, index, this.width, 'drag'))
  }

  moveBand(origins: number[], index: number, delta: number) {
    const last = origins.length - 1
    if (last < 0) return 0
    const l = Math.max(0, index - 1), r = Math.min(index, last)
    const low = 1 + (l + 1) * gap - origins[l]
    const high = this.width - 1 - (last - r + 1) * gap - origins[r]
    const shift = low > high ? 0 : clamp(delta, low, high)
    const xs = origins.slice()
    xs[l] += shift
    if (r !== l) xs[r] += shift
    this.apply(project(xs, l, this.width, 'drag'))
    return shift
  }

  private apply(xs: number[], edit?: { index: number, hz: number }) {
    let changed = false
    this.positions.forEach((old, i) => {
      // SpectrumImager exempts the typed or reset pin from the half-pixel
      // movement threshold, including when the requested value hits a limit.
      const primary = i === edit?.index
      if (!primary && Math.abs(old - xs[i]) <= .5) return
      const hz = primary ? edit.hz : frequency(xs[i], this.width)
      if (this.splits[i] === hz) return
      this.splits[i] = hz
      changed = true
    })
    return changed
  }
}
