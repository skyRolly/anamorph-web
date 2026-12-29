import { advanced, mixesDry } from './advanced.ts'
import type { BandSettings } from './bands.ts'
import { analysisSize, duration, guard, loopStart } from './catalog.ts'
import { crossover } from './filters.ts'
import type { Stereo } from './player.ts'

export interface Clip { buffer: AudioBuffer, start: number }
export interface Loop extends Clip { source: string, preset: number, dry?: Clip }

export function bankLoop(source: string, preset: number, buffer: AudioBuffer): Loop {
  const clip = (index: number) => ({ buffer, start: loopStart(index, buffer.duration) })
  return { source, preset, ...clip(preset), dry: mixesDry(preset) ? clip(-1) : undefined }
}

// Playback and paused instruments use the same signal path. A voice retains
// its own source, preset and dry reference while another selection loads.
export function signal(ctx: BaseAudioContext, loop: Loop, bands?: BandSettings, repeat = true) {
  function node(clip: Clip) {
    const source = ctx.createBufferSource()
    source.buffer = clip.buffer
    if (repeat) {
      source.loop = true
      source.loopStart = clip.start
      source.loopEnd = clip.start + duration
    }
    return source
  }
  const source = node(loop)
  const dry = loop.dry && node(loop.dry)
  const bank = bands && crossover(ctx, source, bands, advanced(loop.source, loop.preset), dry)
  return {
    source, dry, bank, output: bank?.output ?? source,
    start(time: number, offset: number) {
      if (dry && loop.dry) dry.start(time, loop.dry.start + offset)
      source.start(time, loop.start + offset)
    },
  }
}

export async function windowSignal(loop: Loop, bands: BandSettings, sample: number, offset = 0): Promise<Stereo> {
  const rate = loop.buffer.sampleRate
  // Never pull filter history from a neighbouring preset. Analysis excerpts
  // already start at the requested sample; complete loops need the offset.
  const history = Math.min(4096, Math.round(guard * rate) + sample)
  const ctx = new OfflineAudioContext(2, history + analysisSize, rate)
  const graph = signal(ctx, loop, loop.preset < 0 ? undefined : bands, false)
  graph.output.connect(ctx.destination)
  graph.start(0, (offset - history) / rate)
  const result = await ctx.startRendering()
  const channel = (i: number) => result.getChannelData(i).slice(history)
  return { left: channel(0), right: channel(1), rate }
}
