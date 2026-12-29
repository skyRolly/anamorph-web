import { analysisSize, duration, encoderDelay, guard, presets, stride } from './catalog.ts'

const frameSamples = 1152
const framesPerLoop = Math.round(stride * 48000 / frameSamples)
const bitrates = [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320]

// Show a full window before playback. At the seam use the wrapped guard
// at either end so the whole window stays inside this preset's slot.
export function windowStart(seconds: number) {
  const first = Math.round((seconds === 0 ? .18 : seconds) * 48000) - analysisSize
  return first < -guard * 48000 ? first + duration * 48000 : first
}

// Both local excerpts and HTTP ranges need the same bit reservoir pre-roll.
export function frameWindow(preset: number, windowSample?: number) {
  const slot = (preset + 1) * framesPerLoop
  const sample = slot * frameSamples + Math.round((guard + encoderDelay) * 48000) + (windowSample ?? 0)
  const whole = windowSample === undefined
  const first = Math.max(0, (whole ? slot : Math.floor(sample / frameSamples)) - 16)
  const end = (whole ? slot + framesPerLoop : Math.ceil((sample + analysisSize) / frameSamples)) + 1
  // Without the file header the decoder retains the encoder delay.
  return { first, end, length: (end - first) * frameSamples, start: (sample - first * frameSamples) / 48000 }
}

// Fast path only for the bundled 48 kHz MPEG-1 Layer III banks. A different
// encoding can still play via the normal full-bank decoder.
export function loopFrames(bytes: ArrayBuffer, preset: number, windowSample?: number) {
  if (!Number.isInteger(preset) || preset < -1 || preset >= presets.length) return
  const data = new Uint8Array(bytes)
  if (data.length < 10 || data[0] !== 0x49 || data[1] !== 0x44 || data[2] !== 0x33) return // ID3
  // The four ID3 size bytes each hold seven bits. The first stereo frame
  // then carries the Xing tag with the number of frames and bytes in the bank.
  let pos = 10 + data.subarray(6, 10).reduce((size, byte) => size * 128 + byte, 0)
  const header = new DataView(bytes)
  const xing = pos + 36
  if (xing + 16 > data.length || header.getUint32(xing) !== 0x58696e67 ||
    header.getUint32(xing + 8) !== framesPerLoop * (presets.length + 1) + 1 ||
    header.getUint32(xing + 12) !== data.length - pos) return

  const { first, end, length, start } = frameWindow(preset, windowSample)
  let begin = 0
  for (let i = -1; i < end; i++) { // frame -1 holds the Xing header
    if (i === first) begin = pos
    const rate = bitrates[data[pos + 2] >> 4]
    if (!rate || data[pos] !== 0xff || data[pos + 1] !== 0xfb || (data[pos + 2] & 0x0e) !== 0x04) return
    pos += 3 * rate // 144 * bitrate / 48000, no padding
  }
  if (pos > data.length) return
  return { bytes: bytes.slice(begin, pos), offset: begin, length, start }
}
