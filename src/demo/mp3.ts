import { encoderDelay, guard, presets, stride } from './catalog.ts'

const frameSamples = 1152
const framesPerLoop = Math.round(stride * 48000 / frameSamples)
const bitrates = [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320]

// Fast path only for the bundled 48 kHz MPEG-1 Layer III banks. Start on a
// frame boundary well before the guard so the MP3 bit reservoir can refill.
// A different encoding can still play via the normal full-bank decoder.
export function loopFrames(bytes: ArrayBuffer, preset: number) {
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

  const slot = (preset + 1) * framesPerLoop
  const first = Math.max(0, slot - 16)
  const end = slot + framesPerLoop + 1
  let begin = 0
  for (let i = -1; i < end; i++) { // frame -1 holds the Xing header
    if (i === first) begin = pos
    const rate = bitrates[data[pos + 2] >> 4]
    if (!rate || data[pos] !== 0xff || data[pos + 1] !== 0xfb || (data[pos + 2] & 0x0e) !== 0x04) return
    pos += 3 * rate // 144 * bitrate / 48000, no padding
  }
  if (pos > data.length) return
  // Without the file header, the decoder retains the encoder delay.
  const start = (slot - first) * frameSamples / 48000 + guard + encoderDelay
  return { bytes: bytes.slice(begin, pos), length: (end - first) * frameSamples, start }
}
