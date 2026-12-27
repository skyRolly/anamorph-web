import { duration, initialPreset, loopStart, presets } from './catalog.ts'
import { crossover } from './filters.ts'
import type { BandSettings } from './bands.ts'

const urls = import.meta.glob<string>('./audio/*.mp3', { query: '?url', import: 'default', eager: true })
export type Mode = 'bands' | 'presets'
export type Stereo = { left: Float32Array<ArrayBuffer>, right: Float32Array<ArrayBuffer>, rate: number }

function monitor(ctx: AudioContext) {
  const input = ctx.createGain()
  input.connect(ctx.destination)
  const splitter = ctx.createChannelSplitter(2)
  input.connect(splitter)
  const taps = [ctx.createAnalyser(), ctx.createAnalyser()]
  taps.forEach((tap, i) => {
    tap.fftSize = 8192
    splitter.connect(tap, i)
  })
  return { input, taps }
}

function voice(ctx: AudioContext, buffer: AudioBuffer, destination: AudioNode, preset: number,
  position: number, bands?: BandSettings) {
  const source = ctx.createBufferSource()
  source.buffer = buffer
  source.loop = true
  source.loopStart = loopStart(preset, buffer.duration)
  source.loopEnd = source.loopStart + duration
  const bank = bands && crossover(ctx, source, bands)
  const level = ctx.createGain()
  const now = ctx.currentTime
  level.gain.setValueAtTime(0, now)
  level.gain.linearRampToValueAtTime(1, now + .016)
  const output = bank?.output ?? source
  output.connect(level)
  level.connect(destination)
  source.start(now, source.loopStart + position)
  source.onended = () => {
    source.disconnect()
    output.disconnect()
    level.disconnect()
  }
  return {
    bank, start: now - position,
    stop() {
      const t = ctx.currentTime
      const current = level.gain.value
      level.gain.cancelScheduledValues(t)
      level.gain.setValueAtTime(current, t)
      level.gain.linearRampToValueAtTime(0, t + .016)
      source.stop(t + .017)
    },
  }
}

export class Player {
  source = 'mix'
  preset = initialPreset
  bypass = false
  mode: Mode = 'presets'
  playing = false
  loading = false
  error = ''
  buffer?: AudioBuffer
  signal: Stereo = { left: new Float32Array(8192), right: new Float32Array(8192), rate: 48000 }

  private request?: AbortController
  private decoder?: OfflineAudioContext
  private ctx?: AudioContext
  private monitor?: ReturnType<typeof monitor>
  private current?: ReturnType<typeof voice>
  private offset = 0
  private frozen = false
  private idle?: number
  private settings: () => BandSettings
  private notify: () => void

  constructor(settings: () => BandSettings, notify: () => void) {
    this.settings = settings
    this.notify = notify
  }

  get position() {
    return this.current ? (this.ctx!.currentTime - this.current.start) % duration : this.offset
  }

  get render() { return this.mode === 'bands' || this.bypass ? -1 : this.preset }

  // One bank per source keeps all eleven versions sample-aligned. Only the
  // selected source is fetched, with no AudioContext or sound until a gesture.
  async load(source = this.source) {
    this.request?.abort()
    const request = this.request = new AbortController()
    this.remember()
    this.buffer = undefined
    this.loading = true
    this.source = source
    this.error = ''
    this.notify()
    try {
      const response = await fetch(urls['./audio/' + source + '.mp3'], { signal: request.signal })
      if (!response.ok) throw new Error('Audio request failed')
      const bytes = await response.arrayBuffer()
      this.decoder ??= new OfflineAudioContext(2, 1, 48000)
      const decoded = await this.decoder.decodeAudioData(bytes)
      if (request.signal.aborted) return
      if (decoded.numberOfChannels !== 2 || decoded.duration < loopStart(presets.length - 1, decoded.duration) + duration) {
        throw new Error('Incomplete audio')
      }
      this.buffer = decoded
      this.loading = false
      this.sync()
    } catch {
      if (request.signal.aborted) return
      this.loading = false
      this.error = 'Audio could not load. Press play to retry.'
      this.pause()
    }
  }

  async toggle(mode: Mode) {
    if (this.playing && this.mode === mode) return this.pause()
    this.mode = mode
    this.error = ''
    clearTimeout(this.idle)
    try {
      this.ctx ??= new AudioContext()
      this.monitor ??= monitor(this.ctx)
      const ready = this.ctx.resume()
      this.playing = true
      if (!this.buffer && !this.loading) void this.load()
      this.sync()
      await ready
    } catch {
      this.error = 'Audio playback could not start.'
      this.pause()
    }
  }

  private remember() {
    this.offset = this.position
    this.current?.stop()
    this.current = undefined
  }

  pause() {
    if (this.current) {
      this.read()
      this.frozen = true
    }
    this.remember()
    this.playing = false
    // Let the stop ramp finish, then relinquish the audio device.
    clearTimeout(this.idle)
    if (this.ctx) this.idle = window.setTimeout(() => { void this.ctx?.suspend() }, 100)
    this.notify()
  }

  seek(seconds: number) {
    this.remember()
    this.offset = Math.min(seconds, duration - .01)
    this.sync()
  }

  sync() {
    this.remember()
    this.frozen = false
    if (this.mode === 'bands') this.bypass = false
    if (this.playing && this.buffer) {
      this.current = voice(this.ctx!, this.buffer, this.monitor!.input, this.render, this.offset,
        this.mode === 'bands' ? this.settings() : undefined)
    }
    this.notify()
  }

  updateBands() {
    const bank = this.current?.bank
    if (!bank) return
    const settings = this.settings()
    if (bank.canGlide(settings.splits)) bank.update(settings)
    else this.sync()
  }

  read() {
    const { signal, buffer } = this
    if (!buffer) return
    if (this.current) {
      this.monitor!.taps[0].getFloatTimeDomainData(signal.left)
      this.monitor!.taps[1].getFloatTimeDomainData(signal.right)
      signal.rate = this.ctx!.sampleRate
    } else if (!this.frozen) {
      // A stationary window of the same music keeps the instruments legible
      // before play. On pause retain the actual processed samples above,
      // including a solo or live split. On seek read the new position.
      const time = this.offset === 0 ? .18
        : this.offset < signal.left.length / buffer.sampleRate ? this.offset + duration : this.offset
      const end = Math.round((loopStart(this.render, buffer.duration) + time) * buffer.sampleRate)
      buffer.copyFromChannel(signal.left, 0, end - signal.left.length)
      buffer.copyFromChannel(signal.right, 1, end - signal.right.length)
      signal.rate = buffer.sampleRate
    }
    return signal
  }
}
