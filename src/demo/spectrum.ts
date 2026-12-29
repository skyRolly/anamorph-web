import { Columns, Spectrum } from './analysis.ts'
import { Bands, clamp, formatHz, labelWidth, widthY, xAt, type Control } from './bands.ts'
import { alpha, blue, dim, fit, gradient, line, mix, panel, scaleInk, teal, text, type Context } from './graphics.ts'

const ticks = [60, 100, 300, 600, 1000, 3000, 6000, 10000]
const major = (hz: number) => hz === 100 || hz === 1000 || hz === 10000

function scale(g: Context, w: number, y: number) {
  // Quiet the moving spectrum under the type without moving the ruler or
  // changing the plot coordinates used for split and readout gestures.
  const shade = gradient(g, y - 14, y + 14, '#09121b00', '#09121b00')
  shade.addColorStop(.3, '#09121bc9')
  shade.addColorStop(.7, '#09121bc9')
  g.fillStyle = shade
  g.fillRect(1, y - 14, w - 2, 28)
  g.font = '11px Arial, sans-serif'
  for (const hz of ticks) {
    if (!major(hz) && w < (hz === 60 ? 310 : 260)) continue
    g.fillStyle = major(hz) ? scaleInk : '#95aabd'
    g.fillText(hz >= 1000 ? hz / 1000 + 'k' : String(hz), xAt(hz, w), y + .5)
  }
  g.fillStyle = scaleInk
  if (w >= 260) g.fillText('Hz', w - 11, y + .5)
}

function spectrum(g: Context, bins: Spectrum, columns: Columns, height: number) {
  const { width, hz, y, red } = columns
  const path = new Path2D()
  let peak = 0
  for (let x = 1; x <= width - 1; x++) {
    const db = bins.column(hz[2 * x - 1], hz[2 * x + 1])
    y[x] = 1 - clamp(db, -90, 0) * (height + 6) / 90
    path.lineTo(x, y[x])
    red[x] = bins.level(hz[2 * x])
    peak = Math.max(peak, red[x])
  }
  const area = new Path2D(path)
  area.lineTo(width - 1, height + 1)
  area.lineTo(1, height + 1)
  g.fillStyle = gradient(g, 1, height - 1, alpha(teal, .2), alpha(teal, .012))
  g.fill(area)
  g.strokeStyle = alpha(teal, .55)
  g.lineWidth = 1.4
  g.stroke(path)
  if (peak <= .012) return
  for (let x = 1; x < width - 2; x += 2) {
    let amount = 0
    for (let i = -22; i <= 22; i++) amount += red[clamp(x + i, 1, width - 1)] * (23 - Math.abs(i))
    amount /= 529
    if (amount <= .012) continue
    const top = Math.min(y[x], y[x + 2]) - 2
    g.fillStyle = gradient(g, top, height - 1, alpha('#ff5b4b', .78 * amount), alpha('#ff5b4b', .14 * amount))
    g.beginPath()
    g.moveTo(x, y[x] - 2)
    g.lineTo(x + 2, y[x + 2] - 2)
    g.lineTo(x + 2, height)
    g.lineTo(x, height)
    g.fill()
  }
}

function response(g: Context, hz: Float32Array, h: number, splits: number[], band: number, color: string, a: number) {
  if (a < .01 || band > splits.length) return
  const top = 1 + (h - 2) * .66
  const l = splits[band - 1], r = splits[band]
  const path = new Path2D()
  let first = 0, last = 0
  for (let x = 1; x < hz.length / 2; x++) {
    const f = hz[x * 2]
    const attenuation = (l ? 1 + (l / f) ** 6 : 1) * (r ? 1 + (f / r) ** 6 : 1)
    const y = top + 20 / 22 * Math.log10(attenuation) * (h - 1 - top)
    if (y >= h - 1.5) continue
    if (!first) {
      first = x
      if (x > 2) path.moveTo(x, h - 1)
    }
    path.lineTo(x, y)
    last = x
  }
  if (!first) return
  if (last < hz.length / 2 - 2) path.lineTo(last, h - 1)
  g.lineWidth = 2.6
  g.strokeStyle = alpha(color, .18 * a)
  g.stroke(path)
  g.lineWidth = 1.3
  g.strokeStyle = alpha(color, .9 * a)
  g.stroke(path)
  path.lineTo(last, h)
  path.lineTo(first, h)
  g.fillStyle = gradient(g, top, h, alpha(color, .14 * a), alpha(color, 0))
  g.fill(path)
}

function headphones(g: Context, cx: number, on: boolean, active: number) {
  g.save()
  g.translate(cx, 0)
  g.globalAlpha = on ? 1 : .4 + .5 * active
  g.strokeStyle = g.fillStyle = on ? teal : dim
  g.lineWidth = 1.8
  g.beginPath()
  g.ellipse(0, 12.84, 8, 7.84, 0, -Math.PI / 2 - 1.5, -Math.PI / 2 + 1.5)
  g.stroke()
  for (const x of [-8, 8]) {
    g.beginPath()
    g.roundRect(x - 2.1, 11.78, 4.2, 6.4, 1.8)
    g.fill()
  }
  g.restore()
}

function pin(g: Context, x: number, h: number, active: number, held: number, dropping: boolean) {
  const fade = dropping ? .2 : 1
  const a = fade * active, p = fade * held
  const size = 1.2 + .9 * a
  const tip = 20, glow = .55 * a + .3 * p
  g.save()
  if (glow > .01) {
    // SpectrumImager rounds only the nine halo strokes. Their caps extend
    // behind the pin, while the solid line meets its unoutlined flat base.
    g.lineCap = 'round'
    for (let i = 8; i >= 0; i--) {
      const t = i / 8
      const strength = glow * Math.exp(-1.9 * t * t) * .4
      line(g, x, tip, x, h - 3, alpha(teal, strength), 1.4 + t * (13.6 + 5 * p))
    }
  }
  g.lineCap = 'butt'
  const opacity = .45 * fade * (1 - a) + a
  line(g, x, tip, x, h - 3, alpha(mix(text, teal, a / opacity), opacity), size)
  const w = 5 + 1.1 * a + .8 * p
  g.globalAlpha = fade
  g.beginPath()
  g.moveTo(x - size / 2, tip)
  g.lineTo(x - w, 10 + p)
  g.lineTo(x - w, 5.5)
  g.quadraticCurveTo(x - w, 3, x - w + 2.5, 3)
  g.lineTo(x + w - 2.5, 3)
  g.quadraticCurveTo(x + w, 3, x + w, 5.5)
  g.lineTo(x + w, 10 + p)
  g.lineTo(x + size / 2, tip)
  if (a > .02 || p > .02) {
    g.shadowColor = alpha(teal, .45 * active + .5 * held)
    // JUCE applies 2r passes of a three-pixel box blur. Canvas shadowBlur
    // is twice the Gaussian sigma and ignores the backing-store transform.
    const radius = Math.floor(7 + 3 * p)
    g.shadowBlur = 2 * Math.sqrt(4 * radius / 3) * g.getTransform().a
  }
  g.fillStyle = gradient(g, 3, 10 + p, mix(teal, '#ffffff', 1 - 1 / (1.35 + .3 * p)), '#22877d')
  g.fill()
  g.shadowBlur = 0
  g.lineWidth = 1
  g.strokeStyle = alpha('#ffffff', .25 + .45 * Math.max(a, p))
  g.stroke()
  g.restore()
}

const addHalfWidth = 23
function chip(g: Context, x: number, y: number, value: number, a: number, adding = false) {
  const half = adding ? addHalfWidth : labelWidth / 2
  g.fillStyle = alpha('#161a21', .9 * a)
  g.beginPath()
  g.roundRect(x - half, y - 7, 2 * half, 15, 3)
  g.fill()
  g.fillStyle = alpha(adding ? '#6edbcc' : '#e4e8ef', a)
  g.fillText(formatHz(value), x, y + .5)
}

const empty = (): number[] => [0, 0, 0, 0]

export class Imager {
  model: Bands
  bins = new Spectrum()
  hover?: Control
  pressed?: Control
  held = false
  dropping = false
  editing = -1
  addX = 0
  sweep = false
  private touch = matchMedia('(hover: none) and (pointer: coarse)')
  private ctx?: Context
  private columns?: Columns
  private splits: number[] = []
  private widths: number[] = []
  private handle = empty()
  private press = empty()
  private line = empty()
  private grab = empty()
  private flip = empty()
  private remove = empty()
  private solo = empty()
  private soloBand = -1
  private ui = [0, 0, 1, 0] // add, panel hover, enable, solo curve

  constructor(model: Bands) { this.model = model }

  labelVisible = (i: number) => this.handle[i] > .05 && this.editing !== i &&
    !(this.dropping && this.pressed?.index === i)

  resize(canvas: HTMLCanvasElement) {
    this.ctx = fit(canvas, this.model.width, this.model.height)
    this.columns = new Columns(this.model.width)
  }

  advance(dt: number, reduced: boolean) {
    const { model: m, hover, pressed } = this
    const n = m.widths.length
    let moving = false
    const ease = (arr: number[], i: number, target: number) => {
      const delta = target - arr[i]
      if (reduced || Math.abs(delta) < .004) arr[i] = target
      else {
        arr[i] += delta * (1 - Math.exp(-dt / (delta > 0 ? .075 : .15)))
        moving = true
      }
    }
    if (m.preview >= 0) this.soloBand = m.preview
    ease(this.ui, 0, hover?.kind === 'add' && !pressed ? 1 : 0)
    ease(this.ui, 1, hover || pressed ? 1 : 0)
    ease(this.ui, 2, m.enabled ? 1 : 0)
    ease(this.ui, 3, m.preview >= 0 ? 1 : 0)
    const over = (kind: Control['kind'], i: number) => hover?.kind === kind && hover.index === i
    const down = (kind: Control['kind'], i: number) => pressed?.kind === kind && pressed.index === i
    const band = hover?.kind === 'split' ? hover.index + 1 : hover?.index
    for (let i = 0; i < 4; i++) {
      ease(this.handle, i, over('split', i) || down('split', i) ? 1 : 0)
      ease(this.press, i, down('split', i) && this.held ? 1 : 0)
      ease(this.line, i, over('width', i) || down('width', i) ? 1 : 0)
      ease(this.grab, i, down('width', i) ? 1 : 0)
      ease(this.flip, i, widthY(m.widths[i], m.height) < 45 ? 1 : 0)
      ease(this.solo, i, m.mask & (1 << i) ? 1 : over('solo', i) ? .55 : 0)
      ease(this.remove, i, over('remove', i) ? 1 : i === band ? .5 : 0)
    }
    if (!this.sweep || reduced || pressed || this.widths.length !== n) {
      this.splits = m.splits.slice()
      this.widths = m.widths.slice()
      this.sweep = false
    } else {
      const a = 1 - Math.exp(-dt / .105)
      this.sweep = false
      this.splits = this.splits.map((v, i) => {
        const hz = m.splits[i], next = v * (hz / v) ** a
        if (Math.abs(xAt(hz, m.width) - xAt(next, m.width)) < .3) return hz
        this.sweep = true
        return next
      })
      this.widths = this.widths.map((v, i) => {
        const w = m.widths[i], next = v + (w - v) * a
        if (Math.abs(widthY(w, m.height) - widthY(next, m.height)) < .3) return w
        this.sweep = true
        return next
      })
    }
    return moving || this.sweep
  }

  paint() {
    const { ctx: g, columns, widths, splits, model: m } = this
    if (!g || !columns) return
    const { width: w, height: h, mask, removeTargets } = m
    const ruler = h - 15
    const positions = splits.map(f => xAt(f, w))
    const edges = [1, ...positions, w - 1]
    const colors = widths.map(v => mix(blue, teal, v / 2))
    const [add, hover, enabled, soloCurve] = this.ui
    g.clearRect(0, 0, w, h)
    panel(g, w, h, 6, mix('#16191e', '#181b21', hover), mix('#0b0e11', '#0d1014', hover))
    g.save()
    g.beginPath()
    g.roundRect(1, 1, w - 2, h - 2, 5)
    g.clip()
    widths.forEach((v, i) => {
      let opacity = .04 + .025 * v + .06 * this.line[i]
      if (mask) opacity = mask & (1 << i) ? opacity + .10 : opacity * .4
      g.fillStyle = alpha(colors[i], opacity)
      g.fillRect(edges[i], 1, edges[i + 1] - edges[i], h - 2)
    })
    for (const hz of ticks) {
      const x = Math.round(xAt(hz, w))
      line(g, x + .5, 1, x + .5, ruler + 2, alpha('#2a313d', major(hz) ? .42 : .20))
    }
    spectrum(g, this.bins, columns, h)
    for (const y of [25, h - 39]) line(g, 3, y, w - 3, y, '#2a313d38')
    g.setLineDash([3, 3])
    line(g, 1, widthY(1, h), w - 1, widthY(1, h), '#2a313d66')
    g.setLineDash([])
    g.font = '11px Arial, sans-serif'
    widths.forEach((v, i) => {
      const y = widthY(v, h), x = edges[i], end = edges[i + 1], cx = (x + end) / 2
      const a = this.line[i], p = this.grab[i], active = Math.max(a, p)
      if (active > .01) {
        const glow = gradient(g, y - 9, y + 9, alpha(colors[i], 0), alpha(colors[i], 0))
        glow.addColorStop(.5, alpha(colors[i], .4 * a + .45 * p))
        g.fillStyle = glow
        g.fillRect(x, y - 9, end - x, 18)
      }
      const color = mix(colors[i], '#ffffff', p * .17)
      line(g, x + 3, y, end - 3, y, alpha(color, .55 + .4 * active), 1.6 + .8 * a + .7 * p)
      g.beginPath()
      g.arc(cx, y, 3, 0, 2 * Math.PI)
      g.fillStyle = mix(colors[i], '#ffffff', .17 * active)
      g.fill()
      g.lineWidth = 1
      g.strokeStyle = alpha('#ffffff', .2 + .35 * active)
      g.stroke()
      if (active > .2 && end - x > 40) {
        g.fillStyle = alpha(text, active)
        g.fillText(Math.round(v * 100) + '%', cx, y - 10.5 + this.flip[i] * 22)
      }
    })
    splits.forEach((_, i) => {
      response(g, columns.hz, h, splits, i, blue, this.press[i])
      response(g, columns.hz, h, splits, i + 1, teal, this.press[i])
    })
    if (this.soloBand >= 0 && this.soloBand < widths.length) {
      response(g, columns.hz, h, splits, this.soloBand, mix(colors[this.soloBand], '#ffffff', .17), soloCurve)
    }
    widths.forEach((_, i) => {
      const x = edges[i], end = edges[i + 1]
      if (end - x > 30) headphones(g, (x + end) / 2, !!(mask & (1 << i)), this.solo[i])
      // A touchscreen cannot reveal the delete targets by hovering.
      const a = Math.max(this.remove[i], this.touch.matches || end - x < 24 ? .5 : 0)
      if (a > .02 && splits.length) {
        const c = alpha(mix(dim, '#ffffff', a * .17), .95 * a)
        const target = removeTargets[i]
        line(g, target.x - 4.5, target.y - 4.5, target.x + 4.5, target.y + 4.5, c, 1.6)
        line(g, target.x + 4.5, target.y - 4.5, target.x - 4.5, target.y + 4.5, c, 1.6)
      }
    })
    const dropping = this.dropping ? this.pressed?.index : undefined
    positions.forEach((x, i) => pin(g, x, h, this.handle[i], this.press[i], dropping === i))
    if (enabled < .999) {
      g.fillStyle = alpha('#0e1014', .5 * (1 - enabled))
      g.fillRect(1, 1, w - 2, h - 2)
    }
    scale(g, w, ruler)
    // Paint readouts above every line, including neighbours after a resize.
    m.labelCenters(positions).forEach((x, i) => {
      if (this.labelVisible(i)) chip(g, x, ruler, splits[i], this.handle[i])
    })
    if (add > .02 && splits.length < 3 && !this.pressed) {
      const x = this.addX
      line(g, x - 6, 10, x + 6, 10, alpha(teal, .95 * add), 2)
      line(g, x, 4, x, 16, alpha(teal, .95 * add), 2)
      g.setLineDash([3, 3])
      line(g, x, 20, x, ruler - 9, alpha(teal, .55 * add), 1.3)
      g.setLineDash([])
      chip(g, clamp(x, 1 + addHalfWidth, w - 1 - addHalfWidth), ruler, columns.hz[Math.round(x * 2)], add, true)
    }
    g.restore()
  }
}
