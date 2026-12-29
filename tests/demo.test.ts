import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readdirSync, readFileSync } from 'node:fs'
import test from 'node:test'
import { advanced } from '../src/demo/advanced.ts'
import { Meters, Spectrum } from '../src/demo/analysis.ts'
import { Bands, edited, formatHz, frequency, parseHz, widthY, xAt } from '../src/demo/bands.ts'
import { analysisSize, duration, guard, loopStart, presets, sources } from '../src/demo/catalog.ts'
import { wheelDelta } from '../src/demo/editor.ts'
import { crossover } from '../src/demo/filters.ts'
import { loopFrames, windowStart } from '../src/demo/mp3.ts'
import waveforms from '../src/demo/waveforms.json' with { type: 'json' }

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

test('wheel direction matches the plug-in on both axes, with vertical winning ties', () => {
  const mac = { platform: 'MacIntel', maxTouchPoints: 0 }
  const otherDevices = [
    { platform: 'Win32', maxTouchPoints: 0 },
    { platform: 'Linux x86_64', maxTouchPoints: 0 },
    { platform: 'MacIntel', maxTouchPoints: 5 }, // iPad in desktop mode
    { platform: 'iPad', maxTouchPoints: 5 },
    { platform: 'Linux armv8l', maxTouchPoints: 5 },
  ]
  for (const [deltaX, deltaY, expected] of [
    [0, -512, 1], [0, 512, -1], [512, 0, 1], [-512, 0, -1],
    [512, 128, 1], [-128, -512, 1], [512, 512, -1], [-512, -512, 1],
  ]) {
    const plain = { deltaX, deltaY, deltaMode: 0, shiftKey: false }
    const natural = { deltaX: -deltaX, deltaY: -deltaY, deltaMode: 0, shiftKey: false }
    assert.equal(wheelDelta({ ...plain, webkitDirectionInvertedFromDevice: false }, mac), expected)
    assert.equal(wheelDelta({ ...natural, webkitDirectionInvertedFromDevice: true }, mac), expected)
    assert.equal(wheelDelta(natural, mac), expected)
    for (const device of otherDevices) assert.equal(wheelDelta(plain, device), expected)
  }
  near(wheelDelta({ deltaX: 0, deltaY: 3, deltaMode: 1, shiftKey: false }, mac), 100 / 512)
  near(wheelDelta({ deltaX: 1, deltaY: 0, deltaMode: 2, shiftKey: false }, mac), -100 / 512)
})

function wheelView(width: number, height: number, devicePixelRatio = 1, displayScale = 1) {
  return {
    innerWidth: Math.trunc(width), innerHeight: Math.trunc(height), devicePixelRatio,
    visualViewport: { width, height, scale: 1 },
    matchMedia(query: string) {
      const value = Number(query.match(/([\d.]+)dppx/)?.[1])
      return { matches: query.includes('min-resolution') ? displayScale >= value : displayScale === value }
    },
  }
}

test('Shift+wheel preserves WPE axes and restores transposed WebKitGTK notches', () => {
  const linux = { platform: 'Linux x86_64', maxTouchPoints: 0 }
  // Same physical notches in WPE (Wayland) and WebKitGTK (X11) at 1024 × 730.
  const view = wheelView(1024, 730)
  const base = { view, deltaMode: 0, shiftKey: true, webkitDirectionInvertedFromDevice: false }
  const up = { ...base, deltaX: 0, deltaY: -81, wheelDeltaX: 0, wheelDeltaY: 120 }
  const left = { ...base, deltaX: -101, deltaY: 0, wheelDeltaX: 120, wheelDeltaY: 0 }
  const gtkUp = { ...left, deltaX: -81 }
  const gtkLeft = { ...up, deltaY: -101 }
  assert.equal(wheelDelta(up, linux), 81 / 512)
  assert.equal(wheelDelta(left, linux), -101 / 512)
  assert.equal(wheelDelta(gtkUp, linux), 81 / 512)
  assert.equal(wheelDelta(gtkLeft, linux), -101 / 512)
  assert.equal(wheelDelta({ ...gtkUp, shiftKey: false }, linux), -81 / 512)
  assert.equal(wheelDelta({ ...gtkUp, webkitDirectionInvertedFromDevice: undefined }, linux), -81 / 512)
  assert.equal(wheelDelta(gtkUp, { platform: 'MacIntel', maxTouchPoints: 0 }), -81 / 512)
  assert.equal(wheelDelta(gtkUp, { platform: 'Win32', maxTouchPoints: 0 }), -81 / 512)
  // In portrait the same horizontal 81 px notch is an ordinary WPE left scroll.
  assert.equal(wheelDelta({ ...gtkUp, view: wheelView(730, 1024) }, linux), -81 / 512)
  // The shared direction flag alone cannot identify a swap.
  assert.equal(wheelDelta({ ...base, deltaX: 0, deltaY: -81 }, linux), 81 / 512)
  assert.equal(wheelDelta({ ...gtkUp, view: null }, linux), -81 / 512)
  assert.equal(wheelDelta({ ...gtkUp, view: wheelView(730, 730) }, linux), -81 / 512)
  assert.equal(wheelDelta({ ...gtkUp, view: wheelView(1024, 730, 1.5, 1.5) }, linux), -81 / 512)
  const pinched = { ...view, visualViewport: { ...view.visualViewport, scale: 2 } }
  assert.equal(wheelDelta({ ...gtkUp, view: pinched }, linux), -81 / 512)
  assert.equal(wheelDelta({ ...up, deltaY: -2.5 }, linux), 2.5 / 512)
})

test('classic scrollbars do not change either Shift+wheel step or disambiguate equal steps', () => {
  const linux = { platform: 'Linux x86_64', maxTouchPoints: 0 }
  const view = wheelView(1024, 730)
  view.visualViewport.width -= 21
  view.visualViewport.height -= 17
  const base = { view, deltaMode: 0, shiftKey: true, webkitDirectionInvertedFromDevice: false }
  const x = { ...base, deltaY: 0, wheelDeltaX: 120, wheelDeltaY: 0 }
  const y = { ...base, deltaX: 0, wheelDeltaX: 0, wheelDeltaY: 120 }
  assert.equal(wheelDelta({ ...y, deltaY: -101 }, linux), -101 / 512)
  assert.equal(wheelDelta({ ...x, deltaX: -81 }, linux), 81 / 512)
  assert.equal(wheelDelta({ ...x, deltaX: -101 }, linux), -101 / 512)
  assert.equal(wheelDelta({ ...y, deltaY: -81 }, linux), 81 / 512)

  const square = wheelView(1024, 1024)
  square.visualViewport.width -= 21
  assert.equal(wheelDelta({ ...x, view: square, deltaX: -101 }, linux), -101 / 512)
})

test('the first Shift+wheel notch after page zoom uses the host view, independent of display scale', () => {
  const linux = { platform: 'Linux x86_64', maxTouchPoints: 0 }
  // WebKitGTK on X11 and WPE on Wayland keep the same deltas at every zoom.
  for (const [width, height, vertical, horizontal, scale] of [[1024, 730, 81, 101, 1], [640, 460, 59, 74, 2]]) {
    for (const zoom of [1.25, 1.4, 0.8, 1.5, 2, 1]) {
      const view = wheelView(width / zoom, height / zoom, scale * zoom, scale)
      const base = { view, deltaMode: 0, shiftKey: true, webkitDirectionInvertedFromDevice: false }
      const x = { ...base, deltaY: 0, wheelDeltaX: 120, wheelDeltaY: 0 }
      const y = { ...base, deltaX: 0, wheelDeltaX: 0, wheelDeltaY: 120 }
      assert.equal(wheelDelta({ ...x, deltaX: -vertical }, linux), vertical / 512)
      assert.equal(wheelDelta({ ...y, deltaY: -horizontal }, linux), -horizontal / 512)
      assert.equal(wheelDelta({ ...y, deltaY: -vertical }, linux), vertical / 512)
      assert.equal(wheelDelta({ ...x, deltaX: -horizontal }, linux), -horizontal / 512)
    }
  }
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

test('inline entry reserves 46 px per neighbour but no outer drag margins', () => {
  for (const width of [168, 268, 339, 904]) for (const count of [1, 2, 3]) {
    for (let pin = 0; pin < count; pin++) for (const hz of [0, 99999]) {
      const b = new Bands()
      b.width = width
      while (b.splits.length > count) b.remove(b.splits.length)
      b.setFrequency(pin, hz)
      const edge = hz === 0 ? 1 + pin * 46 : width - 1 - (count - 1 - pin) * 46
      near(b.positions[pin], edge)
      b.positions.forEach((x, i) => {
        assert.ok(b.splits[i] >= 20 && b.splits[i] <= 20000)
        if (i) assert.ok(x - b.positions[i - 1] >= 45.99)
      })
      const before = b.settings()
      b.setFrequency(pin, hz)
      assert.deepEqual(b.settings(), before)
    }
  }
})

test('typing across one or two splits pushes only the neighbours in the way', () => {
  const b = new Bands()
  b.solo = 5
  const { widths } = b.settings()
  b.setFrequency(0, 1000)
  near(b.positions[1], 498)
  assert.deepEqual([b.splits[0], b.splits[2]], [1000, 3000])
  b.setFrequency(0, 20000)
  b.positions.forEach((x, i) => near(x, [811, 857, 903][i]))
  b.setFrequency(2, 20)
  b.positions.forEach((x, i) => near(x, [1, 47, 93][i]))
  b.setFrequency(1, 20000)
  b.positions.forEach((x, i) => near(x, [1, 857, 903][i]))
  assert.deepEqual(b.widths, widths)
  assert.equal(b.solo, 5)
})

test('a constrained edit writes the pin even below the neighbour movement threshold', () => {
  const b = new Bands()
  b.setFrequency(1, frequency(47.32, b.width))
  const low = b.splits[0]
  b.setFrequency(1, 20)
  near(b.positions[1], 47)
  assert.equal(b.splits[0], low)
  assert.equal(b.splits[2], 3000)
})

test('confirming an equivalent value after resize does not spread a crowded row', () => {
  const b = new Bands()
  b.setFrequency(0, 8000)
  b.width = 339
  const before = b.settings()
  b.setFrequency(0, parseHz('8 kHz'))
  assert.deepEqual(b.settings(), before)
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

test('Option-click clears every solo on an active band and isolates an inactive one', () => {
  const b = new Bands()
  b.solo = 0b1011
  b.toggleSolo(1, true)
  assert.equal(b.mask, 0)
  b.solo = 0b1011
  b.toggleSolo(2, true)
  assert.equal(b.mask, 0b0100)
})

test('each factory preset restores its own four bands and clears both forms of solo', () => {
  const b = new Bands()
  b.width = 339
  for (const [i, name] of presets.entries()) {
    b.remove(2)
    b.setFrequency(0, 20)
    b.setWidth(1, .4)
    b.solo = 3
    b.preview = 2
    b.enabled = false
    b.loadPreset(i)
    assert.deepEqual(b.settings(), {
      splits: [180, 800, 3000],
      widths: name === 'Wide Master' ? [.9, 1, 1, 1.25] : [1, 1, 1, 1],
      solo: 0, enabled: true,
    }, name)
    assert.equal(b.solo, 0)
    assert.equal(b.width, 339)
  }
})

test('Advanced presets use the native Mono Maker and Mix settings, independent of Solo', () => {
  const b = new Bands()
  const cutoffs = [0, 0, 120, 0, 0, 150, 200, 0, 90, 130]
  for (const [i, name] of presets.entries()) {
    b.loadPreset(i)
    b.solo = 1
    assert.equal(edited(b.settings(), i), false)
    b.setWidth(1, .2)
    assert.equal(edited(b.settings(), i), true)
    for (const key of Object.keys(sources)) {
      const { cutoff, dry, trim } = advanced(key, i)
      assert.equal(cutoff ?? 0, cutoffs[i], name)
      assert.equal(dry > 0, name === 'Vocal Air', name)
      assert.ok(trim > 0 && Number.isFinite(trim))
    }
  }
})

test('frequency labels take priority only at the edge of a touch removal target', () => {
  const b = new Bands()
  for (const height of [144, 158]) {
    b.height = height
    const x = b.positions[1] + 10
    for (const y of [height - 22, height - 21, height - 20.5, height - 20]) {
      assert.deepEqual(b.hit({ x, y }, true), { kind: 'split', index: 1 })
    }
    assert.deepEqual(b.hit({ x, y: height - 30 }, true), { kind: 'remove', index: 2 })
  }
})

test('each packed readout owns its full width at either end after resizing', () => {
  for (const count of [1, 2, 3]) for (const right of [true, false]) {
    const b = new Bands()
    while (b.splits.length > count) b.remove(b.splits.length)
    b.setFrequency(right ? 0 : count - 1, right ? 20000 : 20)
    const original = b.settings()
    for (const width of [904, 339, 268]) {
      b.width = width
      const centers = b.labelCenters()
      assert.equal(centers.length, count)
      for (const [index, center] of centers.entries()) {
        assert.ok(center >= 20 && center <= width - 20)
        for (const dx of [-18, 0, 18]) {
          const point = { x: center + dx, y: b.height - 15 }
          assert.equal(b.frequencyLabel(point), index)
          assert.deepEqual(b.hit(point, true, i => i === index), { kind: 'split', index })
        }
      }
      assert.deepEqual(b.settings(), original)
    }
  }
})

test('bare split lines take a drag even inside another readout after narrowing', () => {
  for (const right of [true, false]) {
    const b = new Bands()
    b.setFrequency(right ? 0 : 2, right ? 20000 : 20)
    for (const width of [339, 278]) {
      b.width = width
      for (const [index, x] of b.positions.entries()) {
        for (const dx of [-4, 0, 4]) {
          if (x + dx < 0 || x + dx >= width) continue
          const p = { x: x + dx, y: b.height - 15 }
          for (const touch of [false, true]) assert.deepEqual(b.hit(p, touch), { kind: 'split', index })
        }
      }
    }
  }
})

test('effective audio changes include temporary solo and restoration, but ignore disabled edits', () => {
  const b = new Bands()
  const initial = b.settings()
  b.setFrequency(1, 800)
  b.setWidth(0, .9)
  assert.ok(b.matches(initial))
  b.preview = 1
  assert.ok(!b.matches(initial))
  const held = b.settings()
  b.preview = -1
  assert.ok(!b.matches(held) && b.matches(initial))
  b.setWidth(1, .4)
  assert.ok(!b.matches(initial))
  b.enabled = false
  const disabled = b.settings()
  b.remove(2)
  b.toggleSolo(0, false)
  assert.ok(b.matches(disabled))
  b.enabled = true
  assert.ok(!b.matches(disabled))
})

test('all crossover poles share a speed-limited path in both sweep directions', () => {
  // Capture the actual automation schedule, including the eased ends of a sweep.
  type Path = [hz: number, time: number][]
  const paths: Path[] = []
  const node = () => ({ connect() {}, gain: { cancelScheduledValues() {} } })
  const ctx = {
    currentTime: 0, sampleRate: 48000,
    createGain: node, createChannelSplitter: node, createChannelMerger: node,
    createBiquadFilter() {
      const path: Path = []
      paths.push(path)
      const record = (hz: number, time: number) => path.push([hz, time])
      const frequency = {
        cancelScheduledValues() { path.length = 0 },
        setValueAtTime: record, exponentialRampToValueAtTime: record,
      }
      return { connect() {}, Q: {}, frequency }
    },
  } as unknown as BaseAudioContext
  const settings = (hz: number) => ({ enabled: true, solo: 0, splits: [hz], widths: [1, 1] })
  const bank = crossover(ctx, ctx.createGain(), settings(900), advanced('mix', 0))
  for (const [from, to] of [
    [900, 350], [350, 900], [400, 240], [240, 400],
    [4000, 1450], // Entirely on the one-pole curve.
    [100, 100.07002], // Just outside the terminal tolerance.
  ]) {
    bank.update(settings(from), true)
    assert.ok(bank.canGlide([to]))
    bank.update(settings(to))
    const path = paths[0]
    assert.ok(paths.length > 1 && path.length > 1)
    for (const other of paths.slice(1)) assert.deepEqual(other, path)
    assert.deepEqual(path[0], [from, 0])
    assert.equal(path.at(-1)![0], to)
    for (let i = 1; i < path.length; i++) {
      const [a, start] = path[i - 1], [b, end] = path[i]
      const speed = Math.abs(Math.log2(b / a)) / (end - start)
      const cap = 4 * Math.max(1, Math.min(a, b) / 300)
      assert.ok(end > start && speed <= cap + 1e-8, `${a} → ${b} Hz at ${speed} oct/s exceeds ${cap}`)
    }
  }
})

test('distinct remove targets follow their bands at both typed limits and after a resize', () => {
  for (const width of [268, 339, 904]) for (const start of [20, 21, 25, 50, 180]) {
    const b = new Bands()
    b.setFrequency(0, start)
    b.setFrequency(2, 20000)
    b.width = width
    const targets = b.removeTargets
    assert.equal(targets.length, 4)
    for (const [index, { x, y }] of targets.entries()) {
      assert.ok(x >= 12 && x <= width - 12)
      if (index) assert.ok(x - targets[index - 1].x >= 24 - 1e-6)
      for (const dx of [-9, 0, 9]) assert.deepEqual(b.hit({ x: x + dx, y }, true), { kind: 'remove', index })
    }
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

test('the waveform data covers every current MP3 and the entire dry loop', () => {
  assert.deepEqual(Object.keys(waveforms.peaks).sort(), Object.keys(sources).sort())
  assert.equal(waveforms.frames, duration * 48000)
  for (const key of Object.keys(waveforms.peaks) as (keyof typeof sources)[]) {
    const file = readFileSync('src/demo/audio/' + key + '.mp3')
    assert.equal(waveforms.hashes[key], createHash('sha256').update(file).digest('hex'),
      key + ' changed. Regenerate the waveform data with node scripts/waveforms.ts')
    const peaks = Buffer.from(waveforms.peaks[key], 'base64')
    assert.equal(peaks.length % 3, 0)
    let sample = 0
    for (let i = 0; i < peaks.length; i += 3) {
      const delta = peaks.readUInt16BE(i)
      assert.ok(delta <= waveforms.windowSize)
      sample += delta
    }
    assert.ok(sample >= waveforms.frames)
  }
})

test('every shipped loop has a complete, guarded MP3 excerpt and truncated files fall back', () => {
  for (const key of Object.keys(sources) as (keyof typeof sources)[]) {
    const bytes = Uint8Array.from(readFileSync('src/demo/audio/' + key + '.mp3')).buffer
    const { size, clips } = waveforms.ranges[key]
    assert.equal(size, bytes.byteLength)
    assert.equal(clips.length, presets.length + 1)
    for (let i = -1; i < presets.length; i++) {
      const clip = loopFrames(bytes, i)
      assert.ok(clip, key + ' slot ' + i)
      assert.equal(clips[i + 1], clip.offset + '-' + (clip.offset + clip.bytes.byteLength - 1))
      assert.ok(clip.bytes.byteLength < bytes.byteLength / 8)
      assert.ok(clip.start >= .12 && clip.start + duration < clip.length / 48000)
      assert.equal(clip.length % 1152, 0)
    }
    for (const end of [0, 3, 100, bytes.byteLength - 1]) assert.equal(loopFrames(bytes.slice(0, end), 0), undefined)
  }
})

test('paused windows stay sample-aligned within the selected slot, including near the loop seam', () => {
  for (const key of Object.keys(sources)) {
    const bytes = Uint8Array.from(readFileSync('src/demo/audio/' + key + '.mp3')).buffer
    for (let i = -1; i < presets.length; i++) {
      const loop = loopFrames(bytes, i)!
      for (const time of [0, .001, .05, .051, .12, .16, 4, duration - .001]) {
        const sample = windowStart(time)
        assert.ok(sample >= -guard * 48000 && sample + analysisSize <= (duration + guard) * 48000)
        assert.equal((sample + analysisSize) % (duration * 48000), Math.round((time || .18) * 48000))
        const clip = loopFrames(bytes, i, sample)!
        assert.ok(clip.length < 48000 && clip.start * 48000 + analysisSize <= clip.length)
        // Each MPEG frame holds 1152 samples. Both paths must start the
        // analysis at the same position within the same encoded frame.
        const delta = Math.round((loop.start - clip.start) * 48000) + sample
        assert.equal(delta % 1152, 0)
        const part = Buffer.from(clip.bytes)
        assert.ok(Buffer.from(loop.bytes).includes(part))
      }
    }
  }
})
