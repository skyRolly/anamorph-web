export type Context = CanvasRenderingContext2D
export const teal = '#35d0c0', blue = '#5aa6ff', dim = '#8b94a3', text = '#d7dde6'
export const scaleInk = '#a8c4d8'
export const mix = (a: string, b: string, t: number) => {
  const from = parseInt(a.slice(1), 16), to = parseInt(b.slice(1), 16)
  const channel = (shift: number) => Math.round((from >> shift & 255) * (1 - t) + (to >> shift & 255) * t)
  return '#' + (0x1000000 + channel(16) * 65536 + channel(8) * 256 + channel(0)).toString(16).slice(1)
}
export const alpha = (color: string, a: number) => color + Math.round(255 * a).toString(16).padStart(2, '0')

export function fit(canvas: HTMLCanvasElement, w: number, h: number) {
  const ctx = canvas.getContext('2d')
  if (!w || !h || !ctx) return
  const scale = Math.min(devicePixelRatio, 3)
  const width = Math.round(w * scale), height = Math.round(h * scale)
  if (canvas.width !== width) canvas.width = width
  if (canvas.height !== height) canvas.height = height
  ctx.setTransform(width / w, 0, 0, height / h, 0, 0)
  ctx.textBaseline = 'middle'
  ctx.textAlign = 'center'
  ctx.lineJoin = 'round'
  return ctx
}

export function line(g: Context, x: number, y: number, x1: number, y1: number, color: string, thickness = 1) {
  g.beginPath()
  g.moveTo(x, y)
  g.lineTo(x1, y1)
  g.lineWidth = thickness
  g.strokeStyle = color
  g.stroke()
}

export function gradient(g: Context, top: number, bottom: number, from: string, to: string) {
  const result = g.createLinearGradient(0, top, 0, bottom)
  result.addColorStop(0, from)
  result.addColorStop(1, to)
  return result
}

export function panel(g: Context, w: number, h: number, radius: number, from: string, to: string) {
  g.beginPath()
  g.roundRect(.5, .5, w - 1, h - 1, radius)
  g.fillStyle = gradient(g, 0, h, from, to)
  g.fill()
  const rim = g.createLinearGradient(0, 0, w, h)
  rim.addColorStop(0, '#545a65')
  rim.addColorStop(.5, '#2a313d')
  rim.addColorStop(1, '#3c434e')
  g.strokeStyle = rim
  g.lineWidth = 1
  g.stroke()
}
