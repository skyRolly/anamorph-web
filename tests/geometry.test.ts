import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { frameAt, layout, progress, poseAt, type Point, type Rim } from '../src/geometry.ts'

const master = JSON.parse(readFileSync(new URL('../reference/b0-centerlines.json', import.meta.url), 'utf8'))
const desktop = layout({ width: 1440, height: 900, headerBottom: 72, captionTop: 826, titleHeight: 50 })
const portrait = layout({ width: 390, height: 844, headerBottom: 71, captionTop: 746, titleHeight: 32 })
const short = layout({ width: 667, height: 320, headerBottom: 52, captionTop: 268, titleHeight: 24 })
const near = (a: number, b: number, error = 1e-8) => assert.ok(Math.abs(a - b) < error, `${a} ≠ ${b}`)

test('sticky travel uses the section offset, clamps both ends and supports a direct jump', () => {
  const at = (y: number) => progress(y, 120, 2700 - 900)
  assert.deepEqual([-20, 120, 894, 1920, 2500].map(at), [0, 0, 0.43, 1, 1])
  assert.equal(progress(0, 0, 0), 1)
})

test('a single optical exposure, complete circles and a clean, narrow lens', () => {
  const mono = frameAt(0, desktop)
  assert.deepEqual([mono.x, mono.y, mono.radius, mono.offset, mono.outside], [720, 428, 335, 0, 0])
  assert.deepEqual(mono.left.facing, mono.right.outside)
  assert.deepEqual(mono.right.facing, mono.left.outside)
  assert.deepEqual(mono, frameAt(0.065, desktop))

  const stereo = frameAt(0.43, desktop)
  assert.deepEqual(stereo, frameAt(0.38, desktop))
  assert.deepEqual(stereo, frameAt(0.475, desktop))
  assert.deepEqual([stereo.radius, stereo.offset], [297, 110])
  assert.deepEqual([stereo.left.outside[3][0], stereo.right.outside[3][0]], [313, 1127])
  assert.deepEqual([stereo.left.facing[3][0], stereo.right.facing[3][0]], [907, 533])

  const lens = frameAt(0.64, desktop)
  near(lens.y, 400, 1)
  near(lens.left.facing[3][0] - lens.right.facing[3][0], 84, 0.5)
  assert.equal(lens.copy.description, 1)
  assert.equal(lens.copy.mono + lens.copy.stereo + lens.copy.mark + lens.copy.field, 0)
})

test('every B0 control point and flare uses one uniform scale on each screen', () => {
  near(desktop.plane, 806)
  near(desktop.endY, 374)
  for (const screen of [desktop, portrait, short]) {
    for (const p of [0.81, 0.85, 0.91]) {
      const frame = frameAt(p, screen)
      const check = ([x, y]: Point, expected: Point) => {
        near((x - frame.x) * 1024 / screen.plane + 512, expected[0])
        near((y - frame.y) * 1024 / screen.plane + 512, expected[1])
      }
      for (const side of ['left', 'right'] as const) {
        frame[side].facing.forEach((q, i) => check(q, master.curves[side][i]))
      }
      check(frame.flare, master.flareAnchor)
      near((frame.right.facing[3][0] - frame.left.facing[3][0]) * 1024 / screen.plane, 71.4231)
      assert.equal(frame.outside, 0)
      assert.equal(frame.bridge, 1)
    }
  }
})

test('continuous outward travel, vertical waists, one tangency and reversible progress', () => {
  const checkWaist = (rim: Rim) => {
    assert.equal(rim[2][0], rim[3][0])
    assert.equal(rim[3][0], rim[4][0])
    for (let i = 1; i < 7; i++) assert.ok(rim[i - 1][1] <= rim[i][1])
  }
  for (const screen of [desktop, portrait, short]) {
    let last = frameAt(0, screen)
    let changes = 0
    for (let step = 1; step <= 1000; step++) {
      const next = frameAt(step / 1000, screen)
      assert.ok(next.offset >= last.offset)
      checkWaist(next.left.facing)
      checkWaist(next.right.facing)
      for (const side of ['left', 'right'] as const) {
        const { outside, facing } = next[side]
        for (const [tip, handle] of [[0, 1], [6, 5]]) {
          assert.deepEqual(outside[tip], facing[tip])
          for (const axis of [0, 1]) {
            near((facing[handle][axis] + outside[handle][axis]) / 2, facing[tip][axis])
          }
        }
        next[side].facing.forEach((q, i) => {
          const old = last[side].facing[i]
          assert.ok(Math.hypot(q[0] - old[0], q[1] - old[1]) < 2.5)
        })
      }
      if ((last.left.facing[3][0] < last.right.facing[3][0]) !==
        (next.left.facing[3][0] < next.right.facing[3][0])) changes++
      last = next
    }
    assert.equal(changes, 1)
    const values = [0, 0.15, 0.43, 0.64, 0.68, 0.85, 0.95, 1]
    const forwards = values.map(p => frameAt(p, screen))
    assert.deepEqual(forwards.toReversed(), values.toReversed().map(p => frameAt(p, screen)))
  }
})

test('the render cache only reuses truly identical frames', () => {
  for (let step = 0; step <= 1000; step++) {
    const p = step / 1000
    assert.deepEqual(frameAt(poseAt(p), desktop), frameAt(p, desktop))
  }
})

test('only one sentence at a time, then a trace before the field opens', () => {
  for (let step = 0; step <= 1000; step++) {
    const { copy, bridge, light, trace, grid, spread } = frameAt(step / 1000, desktop)
    const words = [copy.mono, copy.stereo, copy.mark, copy.field]
    assert.ok(words.filter(value => value > 0).length <= 1)
    assert.equal(copy.description * copy.field, 0)
    for (const v of [...words, copy.description, bridge, light, trace, grid, spread]) assert.ok(v >= 0 && v <= 1)
  }
  const line = frameAt(0.94, desktop)
  assert.ok(line.trace > 0)
  assert.equal(line.spread, 0)
  const field = frameAt(1, desktop)
  assert.deepEqual([field.light, field.bridge, field.trace, field.grid, field.spread, field.copy.field], [0, 0, 1, 1, 1, 1])
})

test('small phone and tablet circles fit, with separate room for the final title', () => {
  for (const [width, height] of [[360, 800], [390, 844], [768, 1024], [1024, 768], [844, 390]]) {
    const headerBottom = height > 500 ? 72 : 52
    const screen = layout({ width, height, headerBottom, captionTop: height * 0.88, titleHeight: 40 })
    if (width <= 390) assert.ok(2 * screen.mono / width >= 0.86 && 2 * screen.mono / width <= 0.92)
    const stereo = frameAt(0.43, screen)
    assert.ok(stereo.x + stereo.offset + stereo.radius < width)
    assert.ok(stereo.y - stereo.radius > headerBottom)
    const final = frameAt(0.85, screen)
    assert.ok(final.left.facing[6][1] < screen.titleY - 20)
    assert.ok(screen.endY + screen.scope < screen.titleY - 20)
  }
})
