import { duration, loopStart, presets, sources } from './catalog.ts'
import { loopFrames } from './mp3.ts'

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
  const clip = loopFrames(bytes, preset)
  if (!clip) return
  const buffer = await decode(clip.bytes)
  if (buffer.sampleRate === 48000 && buffer.numberOfChannels === 2 && buffer.length === clip.length) {
    return { buffer, start: clip.start }
  }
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
    throw error
  } finally {
    decoding = undefined
  }
}
