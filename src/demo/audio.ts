import { analysisSize, duration, loopStart, presets, sources } from './catalog.ts'
import { loopFrames, windowStart } from './mp3.ts'
import type { Stereo } from './player.ts'

const urls = import.meta.glob<string>('./audio/*.mp3', { query: '?url', import: 'default', eager: true })
const files = new Map<string, Promise<ArrayBuffer> | ArrayBuffer | null>()

export function downloaded(source: string) {
  return files.get(source) instanceof ArrayBuffer
}

// Keep the compressed bytes for this page, including requests still in flight.
// A selection can go straight to a file that the background queue hasn't reached.
async function audioFile(source: string, priority: 'low' | 'high') {
  const cached = files.get(source)
  if (cached) return cached
  // Bypass a bad HTTP cache entry on retry, including a 200 with damaged audio.
  const cache = cached === null ? 'reload' : 'default'
  const request = fetch(urls['./audio/' + source + '.mp3'], { priority, cache }).then(async response => {
    if (!response.ok) throw new Error('Audio request failed')
    const bytes = await response.arrayBuffer()
    files.set(source, bytes)
    paused?.queue(source, bytes)
    return bytes
  }).catch(error => {
    files.set(source, null)
    throw error
  })
  files.set(source, request)
  return request
}

export async function preloadAudio() {
  const queue = Object.keys(sources)
  async function download() {
    while (queue.length) {
      const source = queue.shift()!
      // Failed background requests are retried on demand.
      await audioFile(source, 'low').catch(() => {})
    }
  }
  await Promise.all([download(), download()])
}

let decoder: OfflineAudioContext | undefined
let decoding: Promise<AudioBuffer> | undefined

function decode(bytes: ArrayBuffer) {
  decoder ??= new OfflineAudioContext(2, 1, 48000)
  return decoder.decodeAudioData(bytes)
}

export interface Loop { buffer: AudioBuffer, start: number }

export async function decodeLoop(source: string, preset: number, selected: () => boolean): Promise<Loop | undefined> {
  const bytes = await audioFile(source, 'high')
  if (!selected()) return
  return excerpt(bytes, preset)
}

async function excerpt(bytes: ArrayBuffer, preset: number, sample?: number) {
  const clip = loopFrames(bytes, preset, sample)
  if (!clip) return
  const buffer = await decode(clip.bytes)
  if (buffer.sampleRate === 48000 && buffer.numberOfChannels === 2 && buffer.length === clip.length) {
    return { buffer, start: clip.start }
  }
}

function samples({ buffer, start }: Loop, offset = 0): Stereo {
  const first = Math.round(start * buffer.sampleRate) + offset
  const left = new Float32Array(analysisSize), right = new Float32Array(analysisSize)
  buffer.copyFromChannel(left, 0, first)
  buffer.copyFromChannel(right, 1, first)
  return { left, right, rate: buffer.sampleRate }
}

// One stereo window per downloaded source at the current preset and position.
// Keep only the 64 KiB of samples, never the decoded excerpts or extra banks.
let paused: ReturnType<typeof analysisWindows> | undefined

function analysisWindows(preset: number, sample: number, refresh: () => void, scrubbing: boolean) {
  const signals = new Map<string, Stereo | undefined>()
  let selected: string
  async function fill(source: string, bytes: ArrayBuffer) {
    if (paused?.signals !== signals || document.hidden || signals.has(source)) return
    // Reserve the slot while decoding. A playable loop can still fill it first.
    signals.set(source, undefined)
    const clip = await excerpt(bytes, preset, sample).catch(() => undefined)
    if (!clip || paused?.signals !== signals || signals.get(source) || files.get(source) !== bytes) return
    signals.set(source, samples(clip))
    if (source === selected) refresh()
  }

  // Prioritize the selection. Warm the others one at a time, including
  // later preload completions. Coalesce seeks while dragging the playhead.
  let pending = new Promise<void>(resolve => setTimeout(resolve, scrubbing ? 60 : 0))
  function queue(source: string, bytes: ArrayBuffer) {
    if (source === selected) void fill(source, bytes)
    else pending = pending.then(() => fill(source, bytes))
  }
  function select(source: string, loop?: Loop) {
    selected = source
    if (signals.get(source)) return
    if (loop) signals.set(source, samples(loop, sample))
    else {
      const bytes = files.get(source)
      if (bytes instanceof ArrayBuffer) void fill(source, bytes)
    }
  }
  for (const [source, bytes] of files) if (bytes instanceof ArrayBuffer) queue(source, bytes)
  return { preset, sample, signals, queue, select }
}

export function clearWindows() { paused = undefined }

export function pausedSignal(source: string, preset: number, offset: number, loop: Loop | undefined,
  refresh: () => void, scrubbing: boolean) {
  const sample = windowStart(offset)
  if (paused?.preset !== preset || paused.sample !== sample) paused = analysisWindows(preset, sample, refresh, scrubbing)
  paused.select(source, loop)
  return paused.signals.get(source)
}

export async function decodeBank(source: string, selected: () => boolean) {
  const bytes = await audioFile(source, 'high')
  // A decoded bank is ~42 MB. Skip stale selections and serialize the
  // non-cancellable decoder even when the user scrolls through many sources.
  if (decoding) await decoding.catch(() => {})
  if (!selected()) return
  try {
    // decodeAudioData takes ownership of its input. Keep the cached original.
    decoding = decode(bytes.slice(0))
    const buffer = await decoding
    if (buffer.numberOfChannels !== 2 || buffer.duration < loopStart(presets.length - 1, buffer.duration) + duration) {
      throw new Error('Incomplete audio')
    }
    return buffer
  } catch (error) {
    files.set(source, null)
    paused?.signals.delete(source)
    throw error
  } finally {
    decoding = undefined
  }
}
