import { analysisSize, duration, initialPreset } from './catalog.ts'
import { buffered, clearWindows, decodeBank, decodeLoop, headStart, pausedSignal, preferExcerpt, streamLoop, warmWait } from './audio.ts'
import { bankLoop, type Loop, signal } from './signal.ts'
import type { BandSettings } from './bands.ts'

export type Stereo = { left: Float32Array<ArrayBuffer>, right: Float32Array<ArrayBuffer>, rate: number }

// On iOS the Ring/Silent switch can silence ambient Web Audio. Request the
// media category only for an explicit Play, then restore the page's prior type.
function setSessionType(type: string) {
  try {
    const { audioSession } = navigator as Navigator & { audioSession?: { type: string } }
    if (!audioSession) return
    const previous = audioSession.type
    audioSession.type = type
    return previous
  } catch {
    // Some browsers expose the session but don't allow changing it.
  }
}

function monitor(ctx: AudioContext) {
  const input = ctx.createGain()
  // Phase rotation alone can push percussion over full scale, and Width
  // can double Side. Leave the same headroom on every preset and Bypass.
  // The instruments tap the signal before this speaker volume adjustment.
  const speakers = ctx.createGain()
  speakers.gain.value = .5
  input.connect(speakers)
  speakers.connect(ctx.destination)
  // Compute the sum and difference in the audio graph, while both channels
  // belong to the same samples. Subtracting separately polled L/R analysers
  // could give a mono signal a full render quantum of false Side.
  const splitter = ctx.createChannelSplitter(2)
  input.connect(splitter)
  const invert = ctx.createGain()
  invert.gain.value = -1
  splitter.connect(invert, 1)
  const sum = ctx.createAnalyser(), difference = ctx.createAnalyser()
  sum.fftSize = difference.fftSize = analysisSize
  splitter.connect(sum, 0)
  splitter.connect(sum, 1)
  splitter.connect(difference, 0)
  invert.connect(difference)
  const mid = new Float32Array(sum.fftSize), side = new Float32Array(sum.fftSize)
  function read(signal: Stereo) {
    // Retry once across a render boundary. Keep the last complete window
    // if the main thread was preempted again.
    for (let attempt = 0; attempt < 2; attempt++) {
      const time = ctx.currentTime
      sum.getFloatTimeDomainData(mid)
      difference.getFloatTimeDomainData(side)
      if (ctx.currentTime !== time) continue
      for (let i = 0; i < mid.length; i++) {
        signal.left[i] = (mid[i] + side[i]) * .5
        signal.right[i] = (mid[i] - side[i]) * .5
      }
      signal.rate = ctx.sampleRate
      break
    }
  }
  return { input, read }
}

function voice(ctx: AudioContext, loop: Loop, destination: AudioNode,
  offset: number, bands?: BandSettings, previous?: { start?: number, stop(time: number): void }) {
  const graph = signal(ctx, loop, bands)
  const { source, dry, bank, output } = graph
  const level = ctx.createGain()
  output.connect(level)
  level.connect(destination)
  // Building the filters can span several audio frames. Keep the original loop
  // clock and schedule both sides of the crossfade at the same instant.
  const now = ctx.currentTime
  const start = previous?.start ?? now - offset
  previous?.stop(now)
  level.gain.setValueAtTime(0, now)
  level.gain.linearRampToValueAtTime(1, now + .016)
  graph.start(now, (now - start) % duration)
  source.onended = () => {
    source.disconnect()
    dry?.disconnect()
    output.disconnect()
    level.disconnect()
  }
  return {
    loop, bands, bank, start,
    stop(t = ctx.currentTime) {
      const current = level.gain.value
      level.gain.cancelScheduledValues(t)
      level.gain.setValueAtTime(current, t)
      level.gain.linearRampToValueAtTime(0, t + .016)
      source.stop(t + .017)
      dry?.stop(t + .017)
    },
  }
}

interface Cue { preset: number, loop?: Loop, range?: AbortController }

export class Player {
  source = 'mix'
  preset = initialPreset
  bypass = false
  playing = false
  loading = false
  error = ''
  buffer?: AudioBuffer

  private signal: Stereo = { left: new Float32Array(analysisSize), right: new Float32Array(analysisSize), rate: 48000 }
  private request = 0
  private cue?: Cue
  private previewTimer?: number
  private ctx?: AudioContext
  private previousSessionType?: string
  private monitor?: ReturnType<typeof monitor>
  private current?: ReturnType<typeof voice>
  private offset = 0
  private frozen = false
  private display?: Stereo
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

  get render() { return this.bypass ? -1 : this.preset }
  get sounding() { return !!this.current }
  get waiting() { return this.loading && !this.cue?.loop }

  get output() {
    const loop = this.current?.loop
    return {
      source: loop?.source ?? this.source,
      preset: loop?.preset ?? this.render,
      bands: this.current ? this.current.bands : this.bypass ? undefined : this.settings(),
    }
  }

  private get loop() {
    return this.buffer ? bankLoop(this.source, this.render, this.buffer) : this.cue?.loop
  }

  async load(source = this.source) {
    if (this.source === source && (this.loading || this.buffer)) return
    const request = ++this.request
    this.source = source
    this.error = ''
    this.loading = true
    this.buffer = undefined
    this.cancelRange()
    // A failed bank can leave a complete range ready to resume. Retry the
    // bank in parallel without replacing that loop or requesting it again.
    const loop = this.cue?.loop
    const retained = loop?.source === source && loop.preset === this.render ? this.cue : undefined
    // On a slow initial download, an explicit choice can skip ahead of
    // the queue. Avoid making its own full bank compete with the excerpt.
    const range = !retained && preferExcerpt(source) ? new AbortController() : undefined
    const first = range && { preset: this.render, range }
    this.cue = retained ?? first
    this.sync()
    try {
      if (first) {
        await headStart(this.prepareLoop(first, first.range.signal), 4000)
        if (this.request !== request) return
        if (this.cue === first && !this.cue.loop) void this.prepareLoop(first)
      }
      const decoded = await decodeBank(source, () => this.request === request)
      if (!decoded || this.request !== request) return
      this.ready(decoded)
    } catch {
      if (this.request !== request) return
      this.cancelRange()
      this.loading = false
      if (this.loop) {
        // A complete, validated loop is still usable if the background bank
        // fails later. Keep the clock and retry the bank on the next choice.
        this.error = 'Only this loop is available. Change preset or press play to retry.'
        return this.refresh()
      }
      this.cue = undefined
      this.error = 'Audio could not load. Press play to retry.'
      this.pause()
    }
  }

  private ready(bank: AudioBuffer) {
    this.buffer = bank
    this.loading = false
    // An early loop is already sample-aligned. Don't restart it just because
    // the other ten renders are now available for instant preset changes.
    const started = this.cue?.loop && this.current
    this.cancelRange()
    this.cue = undefined
    if (started || !this.playing) this.refresh()
    else this.sync()
  }

  async toggle() {
    if (this.playing) return this.pause()
    this.error = ''
    clearTimeout(this.idle)
    this.previousSessionType ??= setSessionType('playback')
    try {
      this.ctx ??= new AudioContext()
      this.monitor ??= monitor(this.ctx)
      const ready = this.ctx.resume()
      this.playing = true
      clearWindows()
      if (!this.buffer && !this.loading) void this.load()
      else this.sync()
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
    this.cancelRange()
    if (this.current) {
      this.read()
      // If the outgoing source is still sounding, let the incoming one
      // replace it on the displays as soon as samples are available.
      this.frozen = !!this.loop
    }
    this.remember()
    this.playing = false
    // Let the stop ramp finish, then relinquish the audio device.
    clearTimeout(this.idle)
    if (this.ctx || this.previousSessionType !== undefined) {
      this.idle = window.setTimeout(() => {
        void this.ctx?.suspend()
        if (this.previousSessionType !== undefined) {
          setSessionType(this.previousSessionType)
          this.previousSessionType = undefined
        }
      }, 100)
    }
    this.refresh()
  }

  seek(seconds: number) {
    this.offset = Math.min(seconds, duration - .01)
    if (!this.current) {
      this.frozen = false
      return this.refresh(true)
    }
    // The selected source or preset may still be loading. Crossfade the
    // sounding loop with its own settings, starting a new clock at the seek.
    const { loop, bands, stop } = this.current
    this.current = voice(this.ctx!, loop, this.monitor!.input, this.offset, bands, { stop })
    this.notify()
  }

  sync() {
    this.frozen = false
    const preset = this.render
    // Queue the short loop first even when paused. A serial decoder would
    // otherwise put an immediate Play behind the full bank.
    if (this.cue && this.cue.preset !== preset && !this.loading) {
      void this.load()
      return
    }
    if (this.loading && this.cue?.preset !== preset) {
      this.cancelRange()
      const cue: Cue = this.cue = { preset }
      void this.prepareLoop(cue)
    }
    if (this.playing && this.waiting && this.cue && !this.cue.range && !buffered(this.source, preset)) {
      this.prioritize(this.cue)
    }
    const loop = this.loop
    if (!this.playing) this.remember()
    else if (loop) this.play(loop)
    this.refresh()
  }

  private cancelRange() {
    const cue = this.cue
    if (cue?.range) {
      cue.range.abort()
      cue.range = undefined
    }
  }

  private prioritize(cue: Cue) {
    // Let a warm or fast download win without a second request. Only a
    // pending Play may race an existing download with a short loop.
    const controller = cue.range = new AbortController()
    const timer = window.setTimeout(() => {
      if (!buffered(this.source, cue.preset)) void this.prepareLoop(cue, controller.signal)
    }, warmWait)
    controller.signal.addEventListener('abort', () => clearTimeout(timer), { once: true })
  }

  private async prepareLoop(cue: Cue, range?: AbortSignal) {
    const selected = () => this.cue === cue && !cue.loop && !range?.aborted
    const task = range ? streamLoop(this.source, cue.preset, range) : decodeLoop(this.source, cue.preset, selected)
    const loop = await task.catch(() => undefined)
    if (!loop || !selected()) return
    this.cancelRange()
    cue.loop = loop
    if (this.playing) this.sync()
    else this.refresh()
  }

  private play(loop: Loop) {
    this.current = voice(this.ctx!, loop, this.monitor!.input, this.offset,
      this.bypass ? undefined : this.settings(), this.current)
  }

  updateBands() {
    if (!this.playing && !this.bypass) {
      this.frozen = false
      clearTimeout(this.previewTimer)
      this.previewTimer = window.setTimeout(() => this.refresh(), 75)
      return
    }
    const current = this.current
    if (!current?.bank || !this.loop) return
    const settings = this.settings()
    if (!current.bank.canGlide(settings.splits)) return this.sync()
    current.bank.update(settings)
    current.bands = settings
  }

  refresh(scrubbing = false) {
    clearTimeout(this.previewTimer)
    if (document.hidden) clearWindows()
    else if (!this.playing) {
      // Keep the last complete display until the selected samples are ready.
      // On pause keep the live output, including any solo or split edits.
      const still = pausedSignal(this.source, this.render, this.offset, this.loop, this.settings(), () => this.refresh(), scrubbing)
      if (still && !this.frozen) this.display = still
    }
    this.notify()
  }

  read() {
    if (this.current) {
      this.monitor!.read(this.signal)
      this.display = this.signal
    }
    return this.display
  }
}
