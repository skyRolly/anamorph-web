import { clamp, frequency } from './bands.ts'
import { analysisSize as size } from './catalog.ts'
import type { Stereo } from './player.ts'

const half = size / 2
const window = Float32Array.from({ length: size }, (_, i) =>
  (1 - Math.cos(2 * Math.PI * i / (size - 1))) / (size - 1))
const cosine = Float32Array.from({ length: half }, (_, i) => Math.cos(Math.PI * i / half))
const sine = Float32Array.from({ length: half }, (_, i) => -Math.sin(Math.PI * i / half))
const order = new Uint16Array(size)
for (let i = 1; i < size; i++) order[i] = (order[i >> 1] >> 1) | ((i & 1) * half)

const rate = (amount: number, seconds: number) => 1 - (1 - amount) ** (seconds * 60)

// Web Audio's built-in frequency display uses a different window and smoothing.
// Transform the stereo sum with the plug-in's 8192-point normalized Hann instead.
export class Spectrum {
  private real = new Float32Array(size)
  private imag = new Float32Array(size)
  private clip = new Float32Array(half + 1)
  private binHz = 48000 / size
  db = new Float32Array(half + 1).fill(-90)

  update({ left, right, rate: sampleRate }: Stereo, dt: number, reset = false) {
    const { real, imag, db, clip } = this
    this.binHz = sampleRate / size
    imag.fill(0)
    for (let i = 0; i < size; i++) real[order[i]] = (left[i] + right[i]) * window[i]
    for (let step = 1; step < size; step *= 2) {
      for (let start = 0; start < size; start += 2 * step) {
        for (let j = start, k = 0; j < start + step; j++, k += half / step) {
          const pair = j + step
          const r = real[pair] * cosine[k] - imag[pair] * sine[k]
          const im = imag[pair] * cosine[k] + real[pair] * sine[k]
          real[pair] = real[j] - r
          imag[pair] = imag[j] - im
          real[j] += r
          imag[j] += im
        }
      }
    }
    const release = rate(.25, dt), rise = rate(.6, dt), decay = rate(.035, dt)
    for (let i = 0; i <= half; i++) {
      const power = real[i] ** 2 + imag[i] ** 2
      const target = Math.max(-90, 10 * Math.log10(power))
      db[i] += (target - db[i]) * (reset || target > db[i] ? 1 : release)
      const red = clamp((db[i] + 10) / 4, 0, 1)
      clip[i] += (red - clip[i]) * (reset ? 1 : red > clip[i] ? rise : decay)
    }
  }

  level(hz: number) { return this.clip[Math.min(half, Math.round(hz / this.binHz))] }

  column(leftHz: number, rightHz: number) {
    const a = leftHz / this.binHz, b = rightHz / this.binHz
    const { db } = this
    if (b - a >= 1.5) {
      const lo = Math.min(half, Math.floor(a)), hi = Math.min(half, Math.ceil(b))
      let total = 0
      for (let i = lo; i <= hi; i++) total += db[i]
      return total / (hi - lo + 1)
    }
    const mid = (a + b) / 2, i = Math.floor(mid), t = mid - i
    const m0 = db[clamp(i - 1, 0, half)], m1 = db[Math.min(i, half)]
    const m2 = db[Math.min(i + 1, half)], m3 = db[Math.min(i + 2, half)]
    return m1 + .5 * t * (m2 - m0 + t * (2 * m0 - 5 * m1 + 4 * m2 - m3
      + t * (3 * (m1 - m2) + m3 - m0)))
  }
}

export class Columns {
  width: number
  hz: Float32Array
  y: Float32Array
  red: Float32Array
  constructor(width: number) {
    this.width = width
    this.hz = Float32Array.from({ length: width * 2 }, (_, i) => frequency(i / 2, width))
    this.y = new Float32Array(width)
    this.red = new Float32Array(width)
  }
}

export class Meters {
  balance = 0
  correlation = 0
  private ll = 0
  private rr = 0
  private lr = 0

  update({ left, right, rate: sr }: Stereo, seconds: number, reset = false) {
    const count = reset ? left.length : clamp(Math.round(seconds * sr), 1, left.length)
    const c = 1 - Math.exp(-1 / (.6 * sr))
    if (reset) this.ll = this.rr = this.lr = 0
    for (let i = left.length - count; i < left.length; i++) {
      this.ll += c * (left[i] ** 2 - this.ll)
      this.rr += c * (right[i] ** 2 - this.rr)
      this.lr += c * (left[i] * right[i] - this.lr)
    }
    const energy = this.ll + this.rr
    const silent = energy < 6e-9
    const speed = reset ? 1 : rate(silent ? .03 : .165, seconds)
    const correlation = silent ? 0 : this.lr / Math.max(1e-12, Math.sqrt(this.ll * this.rr))
    const balance = silent ? 0 : (this.rr - this.ll) / energy
    this.correlation += (correlation - this.correlation) * speed
    this.balance += (balance - this.balance) * speed
  }
}
