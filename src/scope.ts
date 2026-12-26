import { clamp, mix } from './geometry.ts'
import { example } from './study.ts'

// Additive light is order independent. Keep each sample's persistence,
// then group by Side magnitude so the pen changes color at most 24 times.
const points = example()
  .map(([side, negativeMid], i, all) => ({ side, negativeMid, age: (i + 1) / all.length }))
  .sort((a, b) => Math.abs(a.side) - Math.abs(b.side))
const colors = Array.from({ length: 24 }, (_, i) => {
  const t = i / 23
  return `rgb(${mix(90, 53, t)}, ${mix(166, 208, t)}, ${mix(255, 192, t)})`
})

function graticule(ctx: CanvasRenderingContext2D, r: number, alpha: number) {
  const d = r * Math.SQRT1_2
  ctx.globalAlpha = alpha
  ctx.strokeStyle = '#1e334c'
  ctx.lineWidth = clamp(r / 190, 1, 1.55)
  ctx.beginPath()
  for (const size of [0.33, 0.66, 1]) {
    ctx.moveTo(size * r, 0)
    ctx.arc(0, 0, size * r, 0, 2 * Math.PI)
  }
  ctx.moveTo(-d, -d)
  ctx.lineTo(d, d)
  ctx.moveTo(d, -d)
  ctx.lineTo(-d, d)
  ctx.stroke()
  ctx.strokeStyle = '#28415f'
  ctx.beginPath()
  ctx.moveTo(0, -r)
  ctx.lineTo(0, r)
  ctx.moveTo(-r, 0)
  ctx.lineTo(r, 0)
  ctx.stroke()

  const size = clamp(r * 0.046, 11, 15)
  ctx.font = `500 ${size}px Geist, sans-serif`
  ctx.fillStyle = '#aabfcd'
  ctx.textBaseline = 'middle'
  ctx.textAlign = 'center'
  ctx.fillText('M', 0, -r - size * 1.25)
  ctx.fillText('L', -d - size, -d - size * 0.9)
  ctx.fillText('R', d + size, -d - size * 0.9)
}

export function drawScope(ctx: CanvasRenderingContext2D, radius: number, width: number,
  trace = 1, spread = 1, grid = 1) {
  ctx.save()
  if (grid > 0) graticule(ctx, radius, grid)
  const gain = spread * width / 100
  const size = clamp(radius / 220, 0.71, 1.5)
  const energy = trace * Math.min(1, 0.06 + gain * 4)
  ctx.globalCompositeOperation = 'lighter'
  let previous = -1
  for (const { side, negativeMid, age } of points) {
    const x = side * gain * radius
    const y = negativeMid * radius * trace
    const color = Math.min(colors.length - 1, Math.floor(Math.abs(side * gain) * 72))
    if (color !== previous) {
      ctx.fillStyle = colors[color]
      previous = color
    }
    ctx.globalAlpha = energy * (0.024 + age * 0.046)
    ctx.fillRect(x - 1.6 * size, y - 1.6 * size, size * 3.2, size * 3.2)
    ctx.globalAlpha = energy * (0.49 + age * 0.51)
    ctx.fillRect(x - size / 2, y - size / 2, size, size)
  }
  ctx.restore()
}
