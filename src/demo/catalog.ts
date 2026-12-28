// Every bank has an unprocessed loop followed by these ten plug-in renders, in order.
export const presets = [
  'Default', 'Gentle Width', 'Mono To Stereo', 'Vocal Air', 'Synth Dimension',
  'Drum Spread', 'Bass Guard', 'Tape Chorus', 'Wide Master', 'Super Wide',
]
export const sources = {
  mix: 'Full Mix', drums: 'Drums', bass: 'Bass', keys: 'Electric Piano',
  guitar: 'Guitar', pad: 'Synth Pad', percussion: 'Percussion', lead: 'Mono Lead',
}
export const initialPreset = 8
export const analysisSize = 8192
export const duration = 9.6 // four bars at 100 BPM
export const guard = 0.12 // wrapped audio on either side isolates the loop from MP3 frame boundaries
export const stride = duration + 2 * guard
export const encoderDelay = 1105 / 48000

export function loopStart(preset: number, length: number) {
  // Some WebKit decoders retain LAME's encoder delay and end padding.
  const delay = length > stride * (presets.length + 1) + 0.01 ? encoderDelay : 0
  return delay + guard + (preset + 1) * stride
}
