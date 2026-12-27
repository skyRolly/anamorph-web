import { clamp, type BandSettings } from './bands.ts'

// A fourth-order Linkwitz–Riley split is two cascaded Butterworth sections.
// Web Audio uses dB for low/high-pass Q, but a linear Q for the all-pass.
const butterworth = Math.SQRT1_2
const ramp = .012

export function crossover(ctx: BaseAudioContext, source: AudioNode, state: BandSettings) {
  const poles = state.splits.map(() => [] as AudioParam[])
  const last = state.splits.slice()
  const widths: AudioParam[] = []
  const solos: AudioParam[] = []
  const gain = (node: AudioNode, value = 1) => {
    const g = ctx.createGain()
    g.gain.value = value
    node.connect(g)
    return g
  }
  function section(node: AudioNode, i: number, type: BiquadFilterType) {
    const f = ctx.createBiquadFilter()
    f.type = type
    f.Q.value = type === 'allpass' ? butterworth : 20 * Math.log10(butterworth)
    poles[i].push(f.frequency)
    node.connect(f)
    return f
  }
  const branch = (input: AudioNode, i: number, type: 'lowpass' | 'highpass') =>
    section(section(input, i, type), i, type)

  // Later splits rotate the phase of the remaining signal. Rotate the summed
  // lower bands by the same amount before the next addition.
  function split(input: AudioNode, gains: AudioParam[]) {
    let high = input
    let sum: AudioNode = ctx.createGain()
    for (let i = 0; i < poles.length; i++) {
      // Sum into a fresh junction AFTER the all-pass. Connecting the new
      // branches to the filter itself would rotate those bands a second time.
      if (i) sum = gain(section(sum, i, 'allpass'))
      const band = gain(branch(high, i, 'lowpass'))
      gains.push(band.gain)
      band.connect(sum)
      high = branch(high, i, 'highpass')
    }
    const top = gain(high)
    gains.push(top.gain)
    top.connect(sum)
    return sum
  }

  const input = ctx.createGain()
  source.connect(input)
  const channels = ctx.createChannelSplitter(2)
  input.connect(channels)
  const left = ctx.createGain(), right = ctx.createGain()
  channels.connect(left, 0)
  channels.connect(right, 1)
  const mid = gain(left, .5), side = gain(left, .5)
  right.connect(mid)
  gain(right, -1).connect(side)
  let aligned: AudioNode = mid
  for (let i = 0; i < poles.length; i++) aligned = section(aligned, i, 'allpass')
  const widened = split(side, widths)
  const stereo = ctx.createChannelMerger(2)
  aligned.connect(stereo, 0, 0)
  aligned.connect(stereo, 0, 1)
  widened.connect(stereo, 0, 0)
  gain(widened, -1).connect(stereo, 0, 1)

  // Solo monitors the processed stereo pair, downstream of Width.
  const processed = gain(stereo), dry = gain(input)
  const output = ctx.createGain()
  processed.connect(output)
  dry.connect(output)
  split(stereo, solos).connect(output)

  function update(settings: BandSettings, immediate = false) {
    const now = ctx.currentTime
    function set(param: AudioParam, value: number, time?: number) {
      const current = param.value
      param.cancelScheduledValues(now)
      if (immediate) param.value = value
      else if (time) param.setTargetAtTime(value, now, time)
      else {
        param.setValueAtTime(current, now)
        param.linearRampToValueAtTime(value, now + ramp)
      }
    }
    let prev = 0
    const upper = ctx.sampleRate * .45
    settings.splits.forEach((hz, i) => {
      last[i] = hz
      const remaining = settings.splits.length - 1 - i
      const target = clamp(hz, Math.max(20, prev * 1.1), upper / 1.1 ** remaining)
      for (const pole of poles[i]) set(pole, target, .02)
      prev = target
    })
    const mask = settings.enabled ? settings.solo : 0
    set(dry.gain, settings.enabled ? 0 : 1)
    set(processed.gain, settings.enabled && !mask ? 1 : 0)
    widths.forEach((level, i) => set(level, settings.widths[i], .02))
    solos.forEach((level, i) => set(level, mask & (1 << i) ? 1 : 0))
  }

  update(state, true)
  // The plug-in crossfades banks on large jumps instead of sweeping a
  // cutoff through the intermediate frequencies. Reuse the voice fade.
  function canGlide(splits: number[]) {
    return splits.length === last.length && splits.every((hz, i) => Math.abs(Math.log2(hz / last[i])) <= 1.5)
  }
  return { output, canGlide, update }
}
