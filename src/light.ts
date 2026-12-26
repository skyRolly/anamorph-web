import { Bloom } from './bloom.ts'
import { clamp, mix, type Frame, type Rim, type Side } from './geometry.ts'

const bloom = new Bloom()

type Pen = CanvasRenderingContext2D

// Relative exposure, every 15° from north to south. Read in reverse
// for the lower-left return. The outer halves recede independently.
const single = [0.36, 0.55, 1.12, 1.46, 0.83, 0.55, 0.37, 0.23, 0.15, 0.12, 0.13, 0.2, 0.295]
const lens = [0.48, 0.55, 0.7, 0.95, 0.91, 1, 1, 0.9, 0.73, 0.52, 0.42, 0.4, 0.43]
const far = [0.48, 0.53, 0.65, 0.78, 0.6, 0.59, 0.56, 0.5, 0.43, 0.37, 0.37, 0.4, 0.43]
const mark = [0, 0, 0.175, 0.63, 1.03, 1.27, 1.42, 1.27, 1.03, 0.63, 0.175, 0, 0]

function lighting(frame: Frame, side: Side, outside: boolean) {
  const { split, light, fit } = frame
  const reverse = (side === 'right') !== outside
  return single.map((_, i) => {
    const j = reverse ? 12 - i : i
    const mono = i === 0 ? 0.36 : i === 12 ? 0.295 : single[j] * (reverse ? 0.82 : 1)
    if (i === 0 || i === 12) {
      const tip = mix(mono, lens[j], Math.sqrt(split)) * (1 - Math.sqrt(fit)) * light
      return outside ? tip * frame.outside : tip
    }
    if (outside) return mix(mono * 0.44, far[j], split) * light * frame.outside * (0.92 - 0.21 * fit)
    // Begin concentrating towards the waist before the edges touch.
    const stereo = mix(mono, lens[j], Math.sqrt(split))
    return mix(stereo, mark[j], Math.sqrt(fit)) * light
  })
}

function pathFor(rim: Rim) {
  const path = new Path2D()
  path.moveTo(...rim[0])
  path.bezierCurveTo(...rim[1], ...rim[2], ...rim[3])
  path.bezierCurveTo(...rim[4], ...rim[5], ...rim[6])
  return path
}

function tint(ctx: Pen, rim: Rim, exposure: number[], rgb: string, strength: number) {
  const color = ctx.createLinearGradient(0, rim[0][1], 0, rim[6][1])
  exposure.forEach((intensity, i) => {
    const y = (1 - Math.cos(i * Math.PI / 12)) / 2
    color.addColorStop(y, `rgba(${rgb},${clamp(strength * intensity)})`)
  })
  return color
}

function strokes(ctx: Pen, path: Path2D, widths: number[], opacities: number[], scale: number) {
  for (let i = 0; i < widths.length; i++) {
    ctx.globalAlpha = opacities[i]
    ctx.lineWidth = widths[i] * scale
    ctx.stroke(path)
  }
  ctx.globalAlpha = 1
}

function paintRim(ctx: Pen, rim: Rim, exposure: number[], scale: number) {
  const path = pathFor(rim)
  bloom.add(rim, exposure, scale)

  const fine = clamp(Math.sqrt(scale), 0.71, 1.2)
  ctx.strokeStyle = tint(ctx, rim, exposure, '100,176,193', 0.55)
  strokes(ctx, path, [10, 7, 5, 3.5, 2.5], [0.025, 0.048, 0.075, 0.11, 0.16], fine)
  ctx.strokeStyle = tint(ctx, rim, exposure, '199,230,255', 0.89)
  strokes(ctx, path, [2.38, 1.16], [0.23, 0.97], fine)
}

function pool(ctx: Pen, rx: number, ry: number, color: string, power: number) {
  ctx.save()
  ctx.scale(rx, ry)
  const gradient = ctx.createRadialGradient(0, 0, 0, 0, 0, 1)
  gradient.addColorStop(0, `rgba(${color},${power})`)
  gradient.addColorStop(0.19, `rgba(${color},${power * 0.67})`)
  gradient.addColorStop(0.5, `rgba(${color},${power * 0.2})`)
  gradient.addColorStop(1, `rgba(${color},0)`)
  ctx.fillStyle = gradient
  ctx.fillRect(-1, -1, 2, 2)
  ctx.restore()
}

function grazingLight(ctx: Pen, x: number, y: number, radius: number, level: number) {
  ctx.save()
  ctx.translate(x, y)
  ctx.rotate(-Math.PI * 0.27)
  ctx.beginPath()
  ctx.arc(0, 0, radius, 0, 2 * Math.PI)
  ctx.clip()
  ctx.translate(radius, 0)
  pool(ctx, radius * 0.36, radius * 1.02, '36,135,255', level * 0.22)
  ctx.restore()
}

function bridge(ctx: Pen, frame: Frame) {
  ctx.save()
  ctx.translate(...frame.flare)
  const scale = frame.plane / 806
  ctx.scale(scale, scale)
  ctx.globalAlpha = frame.bridge
  pool(ctx, 191, 114, '126,170,196', 0.49)
  pool(ctx, 83, 47, '157,205,217', 0.37)
  pool(ctx, 40, 18, '181,222,230', 0.55)
  pool(ctx, 208, 4.2, '165,206,229', 0.21)
  pool(ctx, 86, 1.8, '242,253,255', 0.85)
  pool(ctx, 6, 44, '180,234,255', 0.26)
  pool(ctx, 12, 12, '255,255,255', 0.74)
  ctx.restore()
}

export function drawLight(ctx: Pen, glow: Pen, frame: Frame, width: number, height: number) {
  ctx.save()
  bloom.clear(glow, width, height)
  ctx.globalCompositeOperation = 'lighter'
  const scale = clamp(frame.radius / 322, 0.45, 1.5)
  for (const side of ['left', 'right'] as const) {
    const { outside, facing } = frame[side]
    if (frame.outside > 0) paintRim(ctx, outside, lighting(frame, side, true), scale)
    paintRim(ctx, facing, lighting(frame, side, false), scale)
  }
  bloom.paint(glow, frame.fit)
  const grazing = 1 - Math.sqrt(frame.leave)
  if (grazing > 0) {
    grazingLight(ctx, frame.x - frame.offset, frame.y, frame.radius, grazing * (1 - 0.35 * frame.split))
    if (frame.split > 0) grazingLight(ctx, frame.x + frame.offset, frame.y, frame.radius, grazing * frame.split * 0.55)
  }

  ctx.drawImage(glow.canvas, 0, 0, width, height)
  if (frame.bridge > 0) bridge(ctx, frame)
  ctx.restore()
}
