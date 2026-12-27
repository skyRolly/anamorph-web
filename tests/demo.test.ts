import assert from 'node:assert/strict'
import { readdirSync } from 'node:fs'
import test from 'node:test'
import { Meters, Spectrum } from '../src/demo/analysis.ts'
import { Bands, formatHz, frequency, parseHz, widthY, xAt } from '../src/demo/bands.ts'
import { duration, loopStart, presets, sources } from '../src/demo/catalog.ts'

const near = (a: number, b: number, tolerance = .0001) =>
  assert.ok(Math.abs(a - b) < tolerance, a + ' differs from ' + b)

test('native frequency ruler, width lane and inline entry units', () => {
  for (const width of [268, 339, 640, 904]) {
    let previous = 0
    for (let x = 1; x < width; x++) {
      const hz = frequency(x, width)
      near(xAt(hz, width), x)
      assert.ok(hz > previous)
      previous = hz
    }
    near(xAt(1000, width), width / 2)
    near(xAt(3000, width), 1 + (width - 2) * 2 / 3, .001)
  }
  assert.deepEqual([0, 1, 2].map(value => widthY(value, 144)), [105, 65, 25])
  assert.deepEqual(['1.25', '1,250 Hz', '1.25 kHz', '19', '19hz', '20', '.3K', '-105', '40k'].map(parseHz),
    [1250, 1250, 1250, 19000, 20, 20, 300, 20, 20000])
  for (const invalid of ['hz', '', '.', '--', '1.2.3', '2MHz', '1e5']) assert.equal(parseHz(invalid), undefined)
  assert.deepEqual([1250, 125.4].map(formatHz), ['1.25k', '125'])
})

// Measured by replaying this gesture sequence in the 904 x 144 JUCE imager.
test('crossover drag, push, reversal and rigid solo drag match the native editor', () => {
  const b = new Bands()
  const origin = b.positions
  origin.forEach((v, i) => near(v, [232.037, 418.468, 602.334][i], .002))
  b.moveSplit(origin, 1, origin[1] + 75)
  near(b.splits[1], 1353.59, .01)
  b.moveSplit(origin, 1, origin[1] + 437)
  near(b.positions[1], 811)
  near(b.positions[2], 857)
  b.moveSplit(origin, 1, origin[1])
  near(b.splits[1], 800)
  near(b.splits[2], 3000)
  b.toggleSolo(1, false)
  b.preview = 2
  b.moveBand(origin, 2, 40)
  near(b.splits[1], 1046.92, .02)
  near(b.splits[2], 3856.86, .02)
  assert.equal(b.mask, 4)
  b.preview = -1
  assert.equal(b.mask, 2)
  b.setWidth(2, 1.45)
  b.remove(1)
  assert.equal(b.mask, 0)
  assert.deepEqual(b.widths, [.9, 1.45, 1.25])
  b.add(0, 295)
  near(b.splits[0], 284.377, .002)
  assert.deepEqual(b.widths, [.9, .9, 1.45, 1.25])
})

test('typed endpoints, reset, drag spacing and movement thresholds on narrow and wide instruments', () => {
  for (const width of [268, 339, 610, 904]) {
    const b = new Bands()
    b.width = width
    b.setFrequency(0, 20)
    b.setFrequency(2, 20000)
    assert.deepEqual(b.splits, [20, 800, 20000])
    b.setFrequency(1, 800.01)
    assert.equal(b.splits[1], 800.01)
    b.setFrequency(1)
    // With both typed endpoints, native reset slides the row in from
    // the right edge before clamping the two outer handles.
    near(b.positions[1], xAt(800, width) - 46)
    b.moveSplit(b.positions, 1, width / 2)
    const start = b.positions
    b.moveSplit(start, 1, start[1] + .4)
    near(start[1], b.positions[1])
    for (const i of [2, 1, 0]) {
      for (let x = -100; x < width + 100; x += 5) {
        b.moveSplit(start, i, x)
        const e = b.edges
        for (let j = 1; j < e.length; j++) assert.ok(e[j] - e[j - 1] >= 45.499)
      }
    }
    b.setWidth(0, -1)
    b.setWidth(1, 2.5)
    assert.deepEqual(b.widths.slice(0, 2), [0, 2])
  }
})

test('adding and removing splits preserves the identity of the surviving bands and their solos', () => {
  for (let index = 0; index < 4; index++) {
    const b = new Bands()
    const original = b.widths.slice()
    b.solo = 15
    b.remove(index)
    assert.deepEqual(b.widths, original.filter((_, i) => i !== index))
    assert.equal(b.mask, 7)
    const i = Math.max(0, index - 1)
    b.add(i, (b.edges[i] + b.edges[i + 1]) / 2)
    assert.equal(b.mask, 15 ^ (2 << i))
    b.add(0, 40)
    assert.equal(b.splits.length, 3)
    b.toggleSolo(i + 1, true)
    assert.equal(b.mask, 2 << i)
    b.toggleSolo(i + 1, true)
    assert.equal(b.mask, 0)
    for (let j = 0; j < 4; j++) b.remove(0)
    assert.equal(b.widths.length, 1)
    assert.equal(b.hit({ x: 145, y: 41 }).kind, 'add')
  }
})

test('the 8192-point Hann spectrum follows the stereo sum, release and clipping', () => {
  const bins = new Spectrum()
  const left = Float32Array.from({ length: 8192 }, (_, i) => .5 * Math.cos(i * Math.PI / 16))
  const signal = { left, right: left, rate: 48000 }
  bins.update(signal, 1 / 60)
  near(bins.db[256], 20 * Math.log10(.5))
  near(bins.column(1499, 1501), bins.db[256])
  near(bins.level(1500), .597, .002)
  near(bins.db[320], -90)
  signal.right = left.map(x => -x)
  const last = bins.db[256]
  bins.update(signal, 1 / 60)
  near(bins.db[256], last * .75 - 90 * .25)
  bins.update(signal, 1 / 60, true)
  near(bins.column(0, 20000), -90)
  near(bins.level(1500), 0)
})

test('correlation and balance respect polarity, channel order and silence', () => {
  const m = new Meters()
  for (const [l, r, corr, pan] of [[1, 1, 1, 0], [1, -1, -1, 0], [0, .2, 0, 1], [.25, .5, 1, .6], [0, 0, 0, 0]]) {
    m.update({ left: new Float32Array(8192).fill(l), right: new Float32Array(8192).fill(r), rate: 44100 }, .02, true)
    near(m.correlation, corr)
    near(m.balance, pan)
  }
})

test('all eight banks contain a dry slot followed by the ten ordered factory presets', () => {
  assert.deepEqual(readdirSync('src/demo/audio').sort(), Object.keys(sources).map(key => key + '.mp3').sort())
  assert.deepEqual(presets, [
    'Default', 'Gentle Width', 'Mono To Stereo', 'Vocal Air', 'Synth Dimension',
    'Drum Spread', 'Bass Guard', 'Tape Chorus', 'Wide Master', 'Super Wide',
  ])
  for (let i = -1; i < presets.length; i++) {
    const seconds = .12 + (i + 1) * 9.84
    near(loopStart(i, 108.24), seconds)
    near(loopStart(i, 108.264), seconds + 1105 / 48000)
    assert.ok(seconds + duration < 108.24)
  }
})
