// Run with Node and FFmpeg when changing the audition material. The website
// and normal builds use the checked-in peaks without decoding audio.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'
import { duration, guard, presets, sources, stride } from '../src/demo/catalog.ts'
import { loopFrames } from '../src/demo/mp3.ts'

const rate = 48000
const frames = Math.round(duration * rate)
const windowSize = 900 // one 3px bar at a 1536px rail, twice the normal desktop width

function envelope(path: string) {
  // The original display measures the left channel of the dry loop. Keep
  // its trailing wrap for the partial bar at the right edge.
  const raw = execFileSync('ffmpeg', [
    '-v', 'error', '-i', path, '-t', String(stride), '-af', 'pan=mono|c0=c0',
    '-ar', String(rate), '-f', 'f32le', '-',
  ], { maxBuffer: 3_000_000 })
  const start = Math.round(guard * rate)
  const samples = new Float32Array(raw.buffer, raw.byteOffset, raw.byteLength / 4).subarray(start)
  assert.equal(samples.length, frames + start)
  const heights = Uint8Array.from(samples, s => Math.round(255 * Math.min(1, Math.abs(s) * 1.55)))

  // Keep the maximum of every sliding window. Any wider bar is a union of
  // such windows, so its peak survives even when resizing moves a boundary.
  const peaks: number[] = []
  let best = -1, previous = 0
  for (let end = windowSize; end <= heights.length; end++) {
    const left = end - windowSize
    if (best < left) {
      best = left
      for (let i = left + 1; i < end; i++) if (heights[i] >= heights[best]) best = i
    } else if (heights[end - 1] > heights[best]) {
      best = end - 1
    } else continue
    const delta = best - previous
    peaks.push(delta >> 8, delta & 255, heights[best])
    previous = best
  }
  return Buffer.from(peaks).toString('base64')
}

const peaks: Record<string, string> = {}, hashes: Record<string, string> = {}
const ranges: Record<string, { size: number, clips: string[] }> = {}
for (const key of Object.keys(sources)) {
  const path = 'src/demo/audio/' + key + '.mp3'
  peaks[key] = envelope(path)
  const bytes = Uint8Array.from(readFileSync(path)).buffer
  hashes[key] = createHash('sha256').update(new Uint8Array(bytes)).digest('hex')
  // Inclusive byte ranges for Bypass, then each preset. VBR offsets cannot
  // be inferred from time without downloading the intervening MP3 frames.
  const clips = Array.from({ length: presets.length + 1 }, (_, i) => {
    const clip = loopFrames(bytes, i - 1)
    assert(clip, 'Expected a guarded MP3 loop in ' + path)
    return clip.offset + '-' + (clip.offset + clip.bytes.byteLength - 1)
  })
  ranges[key] = { size: bytes.byteLength, clips }
}
writeFileSync('src/demo/waveforms.json', JSON.stringify({ frames, windowSize, hashes, ranges, peaks }, null, 2) + '\n')
