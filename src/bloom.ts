import { clamp, ease, mix, type Ring } from './geometry.ts'

// Accumulate diffuse light at quarter resolution. A floating point sum
// avoids bands from repeatedly painting very faint gradients into 8 bits.
// Each sample has a small, local Gaussian footprint. No screen-sized filters.
export class Bloom {
  private width = 0
  private scaleX = 1
  private scaleY = 1
  private field = new Float32Array()
  private mantle = new Float32Array()
  private pixels?: ImageData
  private kernel = new Float32Array()

  clear(ctx: CanvasRenderingContext2D, cssWidth: number, cssHeight: number) {
    const { width, height } = ctx.canvas
    // Rounding the smaller buffer to whole pixels affects the two axes
    // differently. Keep the glow centered on the full-resolution core.
    this.scaleX = width / cssWidth
    this.scaleY = height / cssHeight
    if (this.pixels?.width !== width || this.pixels.height !== height) {
      this.pixels = ctx.createImageData(width, height)
      this.field = new Float32Array(width * height)
      this.mantle = new Float32Array(width * height)
      this.width = width
      this.kernel = new Float32Array(width)
    }
    this.field.fill(0)
    this.mantle.fill(0)
  }

  private spot(x: number, y: number, sigma: number, energy: number, field: Float32Array) {
    const r = sigma * 3
    const first = Math.max(0, Math.floor(x - r))
    const last = Math.min(this.width, Math.ceil(x + r))
    const bottom = Math.min(this.field.length / this.width, Math.ceil(y + r))
    const scale = -0.5 / (sigma * sigma)
    for (let i = first; i < last; i++) this.kernel[i] = Math.exp(scale * (i - x) ** 2)
    for (let j = Math.max(0, Math.floor(y - r)); j < bottom; j++) {
      const gain = energy * Math.exp(scale * (j - y) ** 2)
      const row = j * this.width
      for (let i = first; i < last; i++) field[row + i] += gain * this.kernel[i]
    }
  }

  add(ring: Ring, exposure: (angle: number) => number, scale: number, focus: number, open: number) {
    const density = (this.scaleX + this.scaleY) / 2
    const { radius } = ring
    // Keep the broad haze on the concave shoulder as the slit opens.
    for (const [blur, power, shift, pearl] of [
      [6, mix(20, 23, focus), 0],
      [18, mix(13, 16, focus), -7 * open],
      [51, mix(10, 17, focus) + 10 * open, -42 * open],
      [9, 41 * open, -7, 1],
    ]) {
      if (!power) continue
      const sigma = Math.max(1.1, blur * scale * density)
      const span = open > 0 ? ring.bottom - ring.top : 2 * Math.PI
      const count = Math.ceil(span * radius * density / sigma)
      for (let i = 0; i < count; i++) {
        const u = (i + 0.5) / count
        const facing = open > 0 ? ring.facing(u < 0.5 ? 0 : 1, u * 2 % 1) : null
        const angle = facing ? facing.angle : (u - 0.5) * span
        const fade = pearl ? ease(0.05, 0.55, Math.abs(angle)) : open * 0.75 * ease(0.29, 0.94, Math.abs(angle))
        const energy = exposure(angle) * (1 - fade)
        if (!energy) continue
        const [cx, cy] = facing ? facing.point : ring.point(angle)
        const x = cx + ring.sign * Math.cos(angle) * shift * scale
        const y = cy + Math.sin(angle) * shift * scale
        this.spot(x * this.scaleX - 0.5, y * this.scaleY - 0.5, sigma, 0.399 * power * energy, pearl ? this.mantle : this.field)
      }
    }
  }

  paint(ctx: CanvasRenderingContext2D, focus: number) {
    if (!this.pixels) return
    const pixels = this.pixels.data
    const red = mix(15, 11, focus)
    const green = mix(228, 209, focus)
    for (let i = 0; i < this.field.length; i++) {
      const base = this.field[i] * 1.12, mantle = this.mantle[i]
      const sum = base + mantle
      pixels[4 * i] = mantle ? (red * base + 160 * mantle) / sum : red
      pixels[4 * i + 1] = green
      pixels[4 * i + 2] = 255
      pixels[4 * i + 3] = clamp(sum, 0, 255)
    }
    ctx.putImageData(this.pixels, 0, 0)
  }
}
