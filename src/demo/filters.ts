import { clamp, type BandSettings } from './bands.ts'

// A fourth-order Linkwitz–Riley split is two cascaded Butterworth sections.
// Web Audio uses dB for low/high-pass Q, but a linear Q for the all-pass.
const butterworth = Math.SQRT1_2
const ramp = .012
const ease = .02
const rate = 4 * Math.LN2 // 4 octaves/s in natural log Hz
const knee = 300
const quarterOctave = 2 ** .25

// Anamorph ADR-0015: a moving LR4 all-pass bends pitch. Limit the 20 ms
// follower to 4 * max(1, f/300) octaves/s. Schedule the entire trajectory
// on the audio clock so it keeps moving between events and after release.
function glide(poles: AudioParam[], target: number, now: number) {
  // Retarget from the audible frequency, including mid-ramp reversals. Mid,
  // Side, phase compensation and the Solo monitor all use this same path.
  let hz = poles[0].value
  const tolerance = .05 + .0002 * target
  if (Math.abs(hz - target) <= tolerance) hz = target
  for (const pole of poles) {
    pole.cancelScheduledValues(now)
    pole.setValueAtTime(hz, now)
  }
  if (hz === target) return

  function rampTo(next: number, time = now) {
    // An exponential ramp has a constant octave speed. The lower endpoint
    // sets the tightest limit, even on segments sampled from the one-pole.
    const limit = rate * Math.max(1, Math.min(hz, next) / knee)
    now = Math.max(time, now + Math.abs(Math.log(next / hz)) / limit)
    for (const pole of poles) pole.exponentialRampToValueAtTime(next, now)
    hz = next
  }

  // In WebKit setTargetAtTime can advance differently on each channel of
  // a stereo biquad. Use absolute ramp endpoints even for the one-pole
  // sections. Space them farther apart as the curve flattens.
  function easeTo(end: number) {
    const start = now
    const gap = hz - target
    const remaining = Math.max(tolerance, Math.abs(end - target))
    const duration = ease * Math.log(Math.abs(gap) / remaining)
    let step = ease / 8
    for (let t = step; t < duration; t += step) {
      rampTo(target + gap * Math.exp(-t / ease), start + t)
      step *= 1.5
    }
    rampTo(end, start + duration)
  }

  // The cap applies where |target - f| / ease > rate * f * max(1, f/knee).
  // Solve for the frequency at which the ordinary one-pole takes over.
  const direction = Math.sign(target - hz)
  const k = rate * ease
  const discriminant = 1 + 4 * direction * k * target / knee
  if (discriminant > 0) {
    const root = Math.sqrt(discriminant)
    const bass = target / (1 + direction * k)
    const end = bass < knee ? bass : 2 * target / (1 + root)

    // A downward sweep from the treble can start above the limited region.
    const top = knee * (1 + root) / (2 * k)
    if (direction < 0 && hz > top) easeTo(top)

    // Below the knee the cap is constant. Above it, start with short
    // ramps to stay close to the changing cap during rapid retargeting.
    let ratio = 2 ** (1 / 32)
    while (direction * (end - hz) > 0) {
      const low = hz < knee || (hz === knee && direction < 0)
      let next: number
      if (low) next = Math.min(knee, end)
      else if (direction > 0) next = Math.min(end, hz * ratio)
      else next = Math.max(end, knee, hz / ratio)
      rampTo(next)
      if (!low) ratio = Math.min(quarterOctave, ratio * ratio)
    }
  }

  // Land exactly at the plug-in's terminal tolerance, even at high sample rates.
  easeTo(target)
}

export function crossover(ctx: BaseAudioContext, source: AudioNode, state: BandSettings) {
  const poles = state.splits.map(() => [] as AudioParam[])
  const targets = state.splits.slice()
  let last = state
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
      const remaining = settings.splits.length - 1 - i
      const target = clamp(hz, Math.max(20, prev * 1.1), upper / 1.1 ** remaining)
      if (immediate) {
        for (const pole of poles[i]) set(pole, target)
      } else if (target !== targets[i]) glide(poles[i], target, now)
      targets[i] = target
      prev = target
    })
    // A split drag must not restart unrelated width or solo ramps.
    const previous = last
    last = settings
    if (!immediate && settings.enabled === previous.enabled && settings.solo === previous.solo
      && settings.widths.every((w, i) => w === previous.widths[i])) return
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
    return splits.length === last.splits.length && splits.every((hz, i) => Math.abs(Math.log2(hz / last.splits[i])) <= 1.5)
  }
  return { output, canGlide, update }
}
