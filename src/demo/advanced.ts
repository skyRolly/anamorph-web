import { presets } from './catalog.ts'

// The shipped loops end at global Width. Advanced's editable crossover,
// phase-matched dry mix and post-Mix Mono Maker run in the browser.
const monoMaker: Partial<Record<string, number>> = {
  'Mono To Stereo': 120, 'Drum Spread': 150, 'Bass Guard': 200, 'Wide Master': 90, 'Super Wide': 130,
}

export const mixesDry = (preset: number) => presets[preset] === 'Vocal Air'

// Fixed level matching for the bundled material, in catalog order. Each trim
// is the pre-band / Advanced loudness ratio at factory settings. Vocal Air's
// dry stem needs its relative level restored before the 90/10 blend. These
// are audition gains, not plug-in parameters. See README for regeneration.
const levels: Record<string, { dry: number, trims: number[] }> = {
  mix: { dry: 1.48415, trims: [0.99998, 0.99998, 1.0995, 0.97678, 0.99994, 1.06163, 1.0749, 0.99993, 1.0175, 1.18816] },
  drums: { dry: 1.53436, trims: [1.00003, 1.00501, 1.13457, 0.9736, 0.99992, 1.09424, 1.10016, 1.0, 1.02787, 1.27035] },
  bass: { dry: 1.6889, trims: [0.99977, 0.99978, 1.27876, 0.96593, 0.99995, 1.12384, 1.15037, 0.99993, 1.05495, 1.58406] },
  keys: { dry: 1.36399, trims: [0.9998, 0.99982, 1.0127, 0.98411, 0.99979, 1.01756, 1.02799, 0.99988, 1.00388, 1.02243] },
  guitar: { dry: 1.38595, trims: [1.0, 1.0, 1.00089, 0.9827, 0.99999, 1.00091, 1.00349, 0.99999, 0.99472, 1.00164] },
  pad: { dry: 1.34226, trims: [1.00001, 1.00002, 1.01098, 0.98544, 0.99997, 1.0158, 1.04246, 0.99998, 1.00414, 1.01807] },
  percussion: { dry: 1.39943, trims: [1.00007, 1.00007, 1.00275, 0.97772, 1.00014, 1.00376, 1.00736, 1.00004, 0.95815, 1.00525] },
  lead: { dry: 1.37537, trims: [1.00006, 1.00007, 1.0022, 0.98368, 1.00004, 1.00261, 1.00784, 1.00505, 1.00024, 0.99914] },
}

export function advanced(source: string, preset: number) {
  const level = levels[source]
  return {
    cutoff: monoMaker[presets[preset]],
    dry: mixesDry(preset) ? .1 * level.dry : 0,
    trim: level.trims[preset],
  }
}
