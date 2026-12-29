import { Meters } from './analysis.ts'
import { alpha, blue, fit, gradient, line, mix, panel, scaleInk, teal, type Context } from './graphics.ts'
import type { Stereo } from './player.ts'

const persistence = .5 ** .737
const points = Math.floor(1200 + 6800 * persistence)
const colors = Array.from({ length: 256 }, (_, i) => mix(blue, teal, i / 255))

function grid(g: Context, side: number) {
  panel(g, side, side, 8, '#1c2027', '#0e1014')
  const c = side / 2, radius = c - 18
  g.strokeStyle = '#2a313d80'
  for (const scale of [.33, .66, 1]) {
    g.beginPath()
    g.arc(c, c, radius * scale, 0, 2 * Math.PI)
    g.stroke()
  }
  line(g, c, 18, c, side - 18, '#2a313d99')
  line(g, 18, c, side - 18, c, '#2a313d99')
  const d = radius * Math.SQRT1_2
  line(g, c - d, c - d, c + d, c + d, '#2a313d59')
  line(g, c + d, c - d, c - d, c + d, '#2a313d59')
  g.fillStyle = scaleInk
  g.font = '12px Arial, sans-serif'
  g.fillText('M', c, 9)
  g.fillText('L', c - d - 8, c - d - 7)
  g.fillText('R', c + d + 8, c - d - 7)
}

function trace(g: Context, side: number, { left, right }: Stereo) {
  const c = side / 2, radius = c - 18
  const start = left.length - points
  let peak = 0
  for (let i = start; i < left.length; i++) {
    const l = left[i], r = right[i]
    const horizontal = (r - l) * Math.SQRT1_2
    const vertical = -(l + r) * Math.SQRT1_2
    const scale = radius / Math.max(1 / 1.4, Math.sqrt(horizontal ** 2 + vertical ** 2))
    peak = Math.max(peak, Math.abs(l), Math.abs(r))
    g.globalAlpha = (.22 + .28 * persistence) * (.15 + .85 * (i - start) / points)
    g.fillStyle = colors[Math.min(255, Math.round(Math.abs(horizontal) * 408))]
    g.fillRect(c + horizontal * scale - .8, c + vertical * scale - .8, 1.6, 1.6)
  }
  g.globalAlpha = 1
  if (peak > .95) {
    const amount = Math.min(1, (peak - .95) / .35)
    g.strokeStyle = alpha('#e0584a', .15 + .55 * amount)
    g.lineWidth = 1.5 + 2.5 * amount
    g.beginPath()
    g.arc(c, c, radius, 0, Math.PI * 2)
    g.stroke()
  }
}

function meter(g: Context, side: number, value: number, vertical: boolean) {
  g.save()
  g.translate(vertical ? side + 8 : 0, vertical ? 0 : side + 8)
  const w = vertical ? 26 : side, h = vertical ? side : 26
  panel(g, w, h, 4, '#1c2027', '#12151a')
  if (vertical) line(g, 4, h / 2, w - 4, h / 2, '#545c67')
  else line(g, w / 2, 4, w / 2, h - 4, '#545c67')
  // Leave both endpoint labels clear, including a fully correlated mono signal.
  const position = 20 + (side - 40) * (1 + (vertical ? -value : value)) / 2
  const color = vertical && value < 0 ? mix(blue, '#d8704a', -value) : mix(teal, '#e0a94a', Math.abs(value) * .85)
  const x = vertical ? 4 : position - 1.5, y = vertical ? position - 1.5 : 4
  g.shadowColor = color
  g.shadowBlur = 4
  g.fillStyle = gradient(g, y, y + (vertical ? 3 : 18), mix(color, '#ffffff', .26), mix(color, '#000000', .12))
  g.beginPath()
  g.roundRect(x, y, vertical ? 18 : 3, vertical ? 3 : 18, 1.5)
  g.fill()
  g.shadowBlur = 0
  g.font = '11px Arial, sans-serif'
  g.fillStyle = scaleInk
  g.fillText(vertical ? '+1' : 'L', vertical ? 13 : 10, vertical ? 10 : 13)
  g.fillText(vertical ? '-1' : 'R', vertical ? 13 : w - 10, vertical ? h - 10 : 13)
  g.restore()
}

export function scopeDisplay(canvas: HTMLCanvasElement) {
  const meters = new Meters()
  const background = document.createElement('canvas')
  let ctx: Context | undefined, size = 0
  function resize(width: number) {
    // A transient resize can be smaller than the meter rail and its labels.
    if (width <= 34 + 2 * 20) return
    size = width
    ctx = fit(canvas, size, size)
    const backdrop = fit(background, size, size)
    if (backdrop) {
      backdrop.clearRect(0, 0, size, size)
      grid(backdrop, size - 34)
    }
  }
  function paint(signal: Stereo | undefined, dt: number, reset: boolean) {
    if (!ctx) return
    if (signal) meters.update(signal, dt, reset)
    ctx.clearRect(0, 0, size, size)
    ctx.drawImage(background, 0, 0, size, size)
    if (signal) trace(ctx, size - 34, signal)
    meter(ctx, size - 34, meters.correlation, true)
    meter(ctx, size - 34, meters.balance, false)
  }
  return { resize, paint }
}
