import { Bloom } from './bloom.ts'
import { clamp, ease, mix, type Frame, type Point, type Ring } from './geometry.ts'

type Pen = CanvasRenderingContext2D
const bloom = new Bloom()
const pi = Math.PI
const single = [0.36, 0.55, 1.12, 1.46, 0.83, 0.55, 0.37, 0.23, 0.15, 0.12, 0.13, 0.2, 0.295]
const lens = [0.48, 0.55, 0.7, 0.95, 0.91, 1, 1, 0.9, 0.73, 0.52, 0.42, 0.4, 0.43]
const far = [0.48, 0.53, 0.65, 0.78, 0.6, 0.59, 0.56, 0.5, 0.43, 0.37, 0.37, 0.4, 0.43]

function sample(values: number[], index: number) {
  const i = Math.min(11, Math.floor(index))
  return mix(values[i], values[i + 1], index - i)
}

function lighting(ring: Ring, split: number, focus: number, open: number) {
  const outside = ease(0, 0.065, split)
  const distinct = ease(0.08, 0.35, split)
  return (angle: number) => {
    const t = Math.abs(angle)
    const mask = ring.light(angle)
    if (mask === 0) return 0
    const offset = ring.sign * Math.sign(angle) * Math.min(t, pi - t) * 12 / pi
    const frontIndex = clamp(6 + offset, 0, 12), backIndex = clamp(6 - offset, 0, 12)
    const front = mix(sample(single, frontIndex) * (ring.sign < 0 ? 0.82 : 1), sample(lens, frontIndex), Math.sqrt(split))
    const back = mix(sample(single, backIndex) * (ring.sign > 0 ? 0.82 : 1) * 0.44, 0.92 * sample(far, backIndex), split) * outside
    // At Mono the two inward semicircles meet at the poles. Complementary
    // weights share one exposure there, including the bloom samples between
    // gradient stops. Restore the two independent rims as they separate.
    const pole = pi / 2 - t
    const facing = mix(ease(-0.18, 0.18, pole), pole >= 0 ? 1 : 0, distinct)
    const stereo = mix(back, front, facing)
    // The master holds more light at the two upper tips. This exposure
    // curve takes effect on the open sectors only and preserves zeroes.
    const taper = open ? mask ** mix(1, angle < 0 ? 0.56 : 1.18, open) : mask
    return taper * mix(stereo, 1.19 - 0.75 * ease(0.35, 1.7, t), focus)
  }
}

// Conic stops control exposure only. Even the very last hint of the far
// shoulder follows the same full native circle as its bright inward edge.
function tint(ctx: Pen, ring: Ring, power: (angle: number) => number, rgb: string) {
  const gradient = ctx.createConicGradient(ring.sign > 0 ? -pi : 0, ring.cx, ring.cy)
  for (let i = 0; i <= 144; i++) {
    const q = i / 144
    const angle = (q * 2 - 1) * pi * ring.sign
    gradient.addColorStop(q, `rgba(${rgb},${clamp(power(angle))})`)
  }
  return gradient
}

// Sample the open sector with a subpixel chord error. Opposing offsets
// widen the ribbon without introducing a moving or off-center crest.
function ribbon(ring: Ring, frame: Frame, width: number) {
  const mid = new Path2D(), strip = new Path2D()
  const edge = new Path2D()
  const center: Point[] = [], angles: number[] = []
  const count = Math.ceil(9 * Math.sqrt(ring.radius))
  for (let i = 0; i <= count * 2; i++) {
    const half = i < count ? 0 : 1
    const { point, angle } = ring.facing(half, i / count - half)
    center.push(point)
    angles.push(angle)
    mid.lineTo(...point)
  }
  const inner: Point[] = []
  for (let i = 0; i < center.length; i++) {
    const angle = angles[i]
    let nx = ring.sign * Math.cos(angle), ny = Math.sin(angle)
    if (frame.finish > 0) {
      const before = center[Math.max(0, i - 1)], after = center[Math.min(center.length - 1, i + 1)]
      const dx = after[0] - before[0], dy = after[1] - before[1]
      const norm = ring.sign / Math.hypot(dx, dy)
      nx = norm * dy
      ny = -norm * dx
    }
    const t = angle / (angle < 0 ? ring.top : ring.bottom)
    const shoulder = mix(t ** 2, ease(0.18, 0.79, t), frame.open)
    const half = width * (1 - 0.24 * shoulder - 0.76 * ease(mix(0.88, 0.97, frame.open), 1, t)) / 2
    const [x, y] = center[i]
    strip.lineTo(x + nx * half, y + ny * half)
    edge.lineTo(x - nx * half * 0.69, y - ny * half * 0.69)
    inner.push([x - nx * half, y - ny * half])
  }
  for (let i = inner.length - 1; i >= 0; i--) strip.lineTo(...inner[i])
  strip.closePath()
  return { mid, strip, edge }
}

function drawRing(ctx: Pen, ring: Ring, frame: Frame, scale: number, focus: number) {
  const { open, finish, split, p } = frame
  const energy = lighting(ring, split, focus, open)
  bloom.add(ring, energy, scale, focus, open)
  const fine = clamp(Math.sqrt(scale), 0.71, 1.2)
  const band = p > 0.42 ? ribbon(ring, frame, mix(3.15 * fine, 7.24 * scale, open)) : null
  if (!finish) {
    ctx.beginPath()
    ctx.arc(ring.cx, ring.cy, ring.radius, 0, pi * 2)
  }
  function stroke(width: number, alpha: number) {
    ctx.lineWidth = width
    ctx.globalAlpha = alpha
    if (finish && band) ctx.stroke(band.mid)
    else ctx.stroke()
  }
  ctx.strokeStyle = tint(ctx, ring, t => energy(t) * 0.54, '98,191,221')
  stroke(10 * scale, 0.035 + 0.08 * focus)
  stroke(7 * scale, 0.063 + 0.08 * focus)
  stroke(4.5 * fine, 0.115 + 0.07 * focus)
  stroke(2.6 * fine, 0.22)
  const touch = 1 - ease(0, 15 * scale, Math.abs(frame.gap))
  const strength = (t: number) => energy(t) * (1 - 0.27 * touch * (1 - ease(0, 0.2, Math.abs(t))))
  ctx.strokeStyle = tint(ctx, ring, t => strength(t) * 0.94, '202,237,255')
  stroke(2.35 * fine, mix(0.3, 0.05, open))
  stroke(1.21 * fine, (1 - 0.18 * focus) * (1 - open))
  if (band) {
    // Keep the narrow reflection inside the tapered ribbon.
    ctx.fillStyle = tint(ctx, ring, angle => {
      const t = angle / (angle < 0 ? ring.top : ring.bottom)
      const stripe = 0.64 - 0.095 * ease(0.03, 0.16, t) * (1 - ease(0.35, 0.58, t))
      return strength(angle) * mix(0.8 * (1 - ease(0.8, 1, t)), stripe, open)
    }, '198,229,253')
    ctx.globalAlpha = ease(0.42, 0.5, p)
    ctx.fill(band.strip)
    if (open) {
      // Keep the crest on the centerline even at the widest part of the ribbon.
      stroke(2.2 * scale, 0.23 * open)
      ctx.strokeStyle = tint(ctx, ring, t => energy(t) * (1 - ease(0.18, 0.57, Math.abs(t))), '172,245,255')
      ctx.lineWidth = 1.8 * scale
      ctx.globalAlpha = 0.11 * open
      ctx.stroke(band.edge)
    }
  }
  ctx.globalAlpha = 1
}

function glow(ctx: Pen, x: number, y: number, rx: number, ry: number, color: string, intensity: number) {
  if (intensity <= 0) return
  ctx.save()
  ctx.translate(x, y)
  ctx.scale(rx, ry)
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 1)
  for (const [stop, power] of [[0, 1], [0.18, 0.72], [0.42, 0.29], [0.7, 0.06], [1, 0]]) {
    g.addColorStop(stop, `rgba(${color},${power * intensity})`)
  }
  ctx.fillStyle = g
  ctx.fillRect(-1, -1, 2, 2)
  ctx.restore()
}

function grazingLight(ctx: Pen, { cx, cy, radius }: Ring, power: number) {
  ctx.save()
  ctx.translate(cx, cy)
  ctx.rotate(-pi * 0.27)
  ctx.beginPath()
  ctx.arc(0, 0, radius, 0, 2 * pi)
  ctx.clip()
  glow(ctx, radius, 0, radius * 0.36, radius * 1.02, '36,135,255', power * 0.22)
  ctx.restore()
}

function filament(ctx: Pen, { gap, flare, plane, open, x }: Frame) {
  const s = plane / 1024
  const proximity = ease(-60 * s, 0, gap)
  if (!proximity) return
  const haze = ease(0, 0.66, open), spark = ease(0.16, 0.9, open)
  ctx.save()
  ctx.translate(...flare)
  ctx.scale(s, s)
  const slit = gap / s
  glow(ctx, 0, 0, 13 + 21 * open, 110 - 46 * open, '30,214,245', proximity * 0.18 * (1 - haze))
  if (open > 0) {
    glow(ctx, -10 * open, 0, 40 + 102 * open, 55 + 48 * haze, '0,246,248', 0.26 * haze)
    glow(ctx, 1, -1, 16 + slit, 22 + 35 * open, '87,231,225', 0.48 * haze)
    for (const sign of [-1, 1]) {
      glow(ctx, sign * (slit / 2 + 8 * open) - (flare[0] - x) / s, 0,
        8 + open * 17, 53 + open * 43, '145,221,231', 0.48 * haze)
    }
    glow(ctx, -22 * open, 1, 15 + open * 20, 6 + 17 * open, '161,233,242', 0.48 * spark)
    glow(ctx, -12 * open, -1.247, 24 + 144 * open, 1.8 + 3 * haze, '110,246,255', 0.28 * haze)
    glow(ctx, -14 * open, 5.163, 19 + 84 * open, 1 + 3.2 * open, '155,243,246', 0.225 * spark)
    glow(ctx, -8 * open, -1.247, 14 + 64 * open, 3.5, '186,255,255', 0.32 * ease(0.04, 0.6, open))
    glow(ctx, 3 * open, 0, 13 + 12 * open, 8 + 14 * open, '235,255,255', 0.61 * spark)
    glow(ctx, 2 * open, -0.8, 3 + 5 * open, 2 + 3 * open, '255,255,255', 0.58 * spark)
  }
  ctx.restore()
}

export function drawLight(ctx: Pen, glow: Pen, frame: Frame, width: number, height: number) {
  ctx.save()
  bloom.clear(glow, width, height)
  ctx.globalCompositeOperation = 'screen'
  const scale = mix(clamp(frame.radius / 322, 0.45, 1.5), frame.plane / 1024, frame.open)
  const focus = ease(0.366, 0.476, frame.p)
  drawRing(ctx, frame.left, frame, scale, focus)
  drawRing(ctx, frame.right, frame, scale, focus)
  bloom.paint(glow, focus)
  ctx.drawImage(glow.canvas, 0, 0, width, height)
  if (focus < 1) {
    grazingLight(ctx, frame.left, (1 - focus) * (1 - 0.35 * frame.split))
    if (frame.split > 0) grazingLight(ctx, frame.right, (1 - focus) * frame.split * 0.55)
  }
  filament(ctx, frame)
  ctx.restore()
}
