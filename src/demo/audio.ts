import { mixesDry } from './advanced.ts'
import type { BandSettings } from './bands.ts'
import { duration, loopStart, presets, sources } from './catalog.ts'
import { frameWindow, loopFrames, windowStart } from './mp3.ts'
import type { Stereo } from './player.ts'
import { type Clip, type Loop, windowSignal } from './signal.ts'
import waveforms from './waveforms.json'

const urls = import.meta.glob<string>('./audio/*.mp3', { query: '?url', import: 'default', eager: true })
const files = new Map<string, Promise<ArrayBuffer> | ArrayBuffer | null>()
// A/B can revisit a loop before its full download finishes. Keep only
// encoded frames, released as soon as the shared request settles.
const fragments = new Map<string, Map<number, ArrayBuffer>>()
const wholeOnly = new Set<string>()
export const warmWait = 400
let warmingSince: number | undefined

export function preferExcerpt(source: string) {
  return !files.has(source) && warmingSince !== undefined && performance.now() - warmingSince > warmWait
}

// Grant a transfer a bounded head start. A stalled response must never
// prevent its fallback (or the rest of the preload queue) from starting.
export function headStart(task: Promise<unknown>, ms: number) {
  return new Promise<void>(resolve => {
    const timer = setTimeout(resolve, ms)
    function done() { clearTimeout(timer); resolve() }
    task.then(done, done)
  })
}

function cachedParts(source: string, preset: number) {
  const parts = fragments.get(source)
  if (parts?.has(preset) && (!mixesDry(preset) || parts.has(-1))) return parts
}

export function buffered(source: string, preset: number) {
  return files.get(source) instanceof ArrayBuffer || !!cachedParts(source, preset)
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
  }).finally(() => fragments.delete(source))
  files.set(source, request)
  return request
}

export async function preloadAudio() {
  // Give Full Mix first use of the connection. A stalled first response
  // must not prevent the other seven sources from ever warming up.
  const [first, ...queue] = Object.keys(sources)
  warmingSince = performance.now()
  const initial = audioFile(first, 'low').catch(() => {}).finally(() => { warmingSince = undefined })
  async function download() {
    while (queue.length) {
      const source = queue.shift()!
      // Failed background requests are retried on demand.
      await audioFile(source, 'low').catch(() => {})
    }
  }
  await Promise.all([initial.then(download), headStart(initial, 8000).then(download)])
}

let decoder: OfflineAudioContext | undefined
let decoding: Promise<AudioBuffer> | undefined

function decode(bytes: ArrayBuffer) {
  decoder ??= new OfflineAudioContext(2, 1, 48000)
  return decoder.decodeAudioData(bytes)
}

async function decodeClip(bytes: ArrayBuffer, { length, start }: { length: number, start: number }) {
  const buffer = await decode(bytes)
  if (buffer.sampleRate === 48000 && buffer.numberOfChannels === 2 && buffer.length === length) {
    return { buffer, start }
  }
}

async function excerpt(source: string, preset: number,
  part: (index: number) => Promise<Clip | undefined>): Promise<Loop | undefined> {
  const blend = mixesDry(preset)
  const [wet, dry] = await Promise.all([part(preset), blend ? part(-1) : undefined])
  if (wet && (!blend || dry)) return { source, preset, ...wet, dry }
}

function localLoop(source: string, preset: number, bytes: ArrayBuffer, sample?: number) {
  return excerpt(source, preset, async index => {
    const clip = loopFrames(bytes, index, sample)
    if (clip) return decodeClip(clip.bytes, clip)
  })
}

export async function decodeLoop(source: string, preset: number, selected: () => boolean) {
  const cached = cachedParts(source, preset)
  if (cached) {
    return excerpt(source, preset, index => decodeClip(cached.get(index)!.slice(0), frameWindow(index)))
  }
  const bytes = await audioFile(source, 'high')
  if (selected()) return localLoop(source, preset, bytes)
}

// The optional cold-start request never replaces the shared complete file.
// Accept only the exact frame-aligned range, including the reservoir pre-roll.
export async function streamLoop(source: string, preset: number, signal: AbortSignal) {
  if (wholeOnly.has(source)) return
  const { clips, size } = waveforms.ranges[source as keyof typeof waveforms.ranges]
  const cached = fragments.get(source) ?? new Map<number, ArrayBuffer>()
  fragments.set(source, cached)
  return excerpt(source, preset, async index => {
    const part = cached.get(index)
    if (part) return decodeClip(part.slice(0), frameWindow(index))
    const range = clips[index + 1]
    const response = await fetch(urls['./audio/' + source + '.mp3'], {
      headers: { Range: 'bytes=' + range }, cache: 'no-store', priority: 'high', signal,
    })
    if (response.status !== 206 || response.headers.get('Content-Range') !== 'bytes ' + range + '/' + size) {
      if (response.ok || response.status === 416) wholeOnly.add(source)
      await response.body?.cancel()
      return
    }
    const bytes = await response.arrayBuffer()
    const [from, to] = range.split('-').map(Number)
    if (signal.aborted || bytes.byteLength !== to - from + 1) return
    const clip = await decodeClip(bytes.slice(0), frameWindow(index))
    if (clip && !signal.aborted) cached.set(index, bytes)
    return clip
  })
}

// One stereo window per downloaded source at the current preset and position.
// Keep only the 64 KiB of samples, never the decoded excerpts or extra banks.
let paused: ReturnType<typeof analysisWindows> | undefined

function analysisWindows(preset: number, sample: number, bands: BandSettings, refresh: () => void, scrubbing: boolean) {
  const signals = new Map<string, Stereo | undefined>()
  let selected: string
  let selectedLoop: Loop | undefined
  async function fill(source: string, data: ArrayBuffer | Loop) {
    if (paused?.signals !== signals || document.hidden || signals.has(source)) return
    signals.set(source, undefined)
    const local = data instanceof ArrayBuffer
    // Let Play or a newer selection in this turn cancel the offline graph
    // even if the selected bank is already decoded.
    const clip = await (local ? localLoop(source, preset, data, sample).catch(() => undefined) : data)
    if (paused?.signals !== signals) return
    const signal = clip && await windowSignal(clip, bands, sample, local ? 0 : sample).catch(() => undefined)
    if (paused?.signals !== signals || (local && files.get(source) !== data)) return
    if (!signal) {
      signals.delete(source)
      // The complete loop may have arrived while a decoder was rejecting
      // the analysis excerpt. Retry once from those already decoded samples.
      if (local && source === selected && selectedLoop) void fill(source, selectedLoop)
      return
    }
    signals.set(source, signal)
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
    selectedLoop = loop
    if (signals.get(source)) return
    if (loop) void fill(source, loop)
    else {
      const bytes = files.get(source)
      if (bytes instanceof ArrayBuffer) void fill(source, bytes)
    }
  }
  for (const [source, bytes] of files) if (bytes instanceof ArrayBuffer) queue(source, bytes)
  return { preset, sample, bands, signals, queue, select }
}

export function clearWindows() { paused = undefined }

export function pausedSignal(source: string, preset: number, offset: number, loop: Loop | undefined, bands: BandSettings,
  refresh: () => void, scrubbing: boolean) {
  const sample = windowStart(offset)
  if (paused?.preset !== preset || paused.sample !== sample || paused.bands !== bands) {
    paused = analysisWindows(preset, sample, bands, refresh, scrubbing)
  }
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
