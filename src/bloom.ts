import { clamp, mix, type Rim } from './geometry.ts'

// Accumulate diffuse light at quarter resolution. A floating point sum
// avoids bands from repeatedly painting very faint gradients into 8 bits.
// Each sample has a small, local Gaussian footprint. No screen-sized filters.
export class Bloom {
  private width = 0
  private scaleX = 1
  private scaleY = 1
  private field = new Float32Array()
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
      this.width = width
      this.kernel = new Float32Array(width)
    }
    this.field.fill(0)
  }

  private spot(x: number, y: number, sigma: number, energy: number) {
    const r = sigma * 3
    const first = Math.max(0, Math.floor(x - r))
    const last = Math.min(this.width, Math.ceil(x + r))
    const bottom = Math.min(this.field.length / this.width, Math.ceil(y + r))
    const scale = -0.5 / (sigma * sigma)
    for (let i = first; i < last; i++) this.kernel[i] = Math.exp(scale * (i - x) ** 2)
    for (let j = Math.max(0, Math.floor(y - r)); j < bottom; j++) {
      const gain = energy * Math.exp(scale * (j - y) ** 2)
      const row = j * this.width
      for (let i = first; i < last; i++) this.field[row + i] += gain * this.kernel[i]
    }
  }

  add(rim: Rim, exposure: number[], scale: number) {
    const density = (this.scaleX + this.scaleY) / 2
    const length = (rim[6][1] - rim[0][1]) * Math.PI / 2
    for (const [blur, power] of [[6, 20], [18, 13], [51, 10]]) {
      const sigma = Math.max(1.1, blur * scale * density)
      const count = Math.ceil(length * density / sigma)
      for (let i = 0; i < count; i++) {
        const progress = (i + 0.5) / count
        const k = progress < 0.5 ? 0 : 3
        const t = progress * 2 - (k ? 1 : 0)
        const s = 1 - t
        const at = (axis: 0 | 1) => s ** 3 * rim[k][axis] + 3 * s * s * t * rim[k + 1][axis]
          + 3 * s * t * t * rim[k + 2][axis] + t ** 3 * rim[k + 3][axis]
        const index = Math.floor(progress * 12)
        const intensity = mix(exposure[index], exposure[index + 1], progress * 12 - index)
        this.spot(at(0) * this.scaleX - 0.5, at(1) * this.scaleY - 0.5, sigma, 0.399 * power * intensity)
      }
    }
  }

  paint(ctx: CanvasRenderingContext2D, fit: number) {
    if (!this.pixels) return
    const pixels = this.pixels.data
    const red = mix(15, 39, fit)
    const green = mix(228, 197, fit)
    const blue = mix(255, 237, fit)
    for (let i = 0; i < this.field.length; i++) {
      const value = this.field[i]
      pixels[4 * i] = red
      pixels[4 * i + 1] = green
      pixels[4 * i + 2] = blue
      pixels[4 * i + 3] = clamp(value * 1.12, 0, 255)
    }
    ctx.putImageData(this.pixels, 0, 0)
  }
}
