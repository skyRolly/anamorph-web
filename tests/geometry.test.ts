import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { frameAt, layout, progress, poseAt, type Point, type Layout } from '../src/geometry.ts'

const master = JSON.parse(readFileSync(new URL('../reference/b0-centerlines.json', import.meta.url), 'utf8'))
const near = (a: number, b: number, error = 1e-8) => assert.ok(Math.abs(a - b) < error, `${a} ≠ ${b}`)

function scene(width: number, height: number) {
  const short = height < 500
  const size = Math.min(width * 0.344, height * 0.196, 176)
  const slot = { x: width / 2, y: height * 0.187 + size / 2, size }
  return layout({
    width, height, slot, nameTop: slot.y + size / 2 + (short ? 6 : 16),
    headerBottom: short ? 52 : 72, captionTop: height * (width < 600 ? 0.88 : 0.918),
    titleHeight: Math.min(50, Math.max(22, width * 0.08)),
  })
}
const desktop = scene(1440, 900)
const sizes = [[1920, 1080], [1440, 900], [1366, 768], [1280, 720], [1180, 820], [820, 1180], [768, 1024], [1024, 768],
  [390, 844], [360, 800], [320, 568], [844, 390], [667, 320], [568, 320]]
const boundaries = [0.35, 0.399, 0.402, 0.41, 0.414, 0.435, 0.455, 0.471, 0.488, 0.495, 0.49999, 0.5,
  0.50001, 0.505, 0.521, 0.541, 0.551, 0.56, 0.588]
const positions = [...new Set([...boundaries, ...Array.from({ length: 501 }, (_, i) => 0.35 + 0.238 * i / 500)])]
  .sort((a, b) => a - b)

test('progress accounts for stage travel and is bounded on direct jumps', () => {
  const at = (y: number) => progress(y, 120, 3330 - 900)
  assert.deepEqual([-20, 120, 1335, 2550, 3000].map(at), [0, 0, 0.5, 1, 1])
  assert.equal(progress(0, 0, 0), 1)
})

test('Mono, Stereo, contact and unframed B0 match the desktop landmarks', () => {
  const mono = frameAt(0, desktop)
  assert.deepEqual([mono.x, mono.y, mono.radius, mono.left.cx, mono.right.cx], [720, 428, 335, 720, 720])
  const stereo = frameAt(0.35, desktop)
  assert.deepEqual([stereo.radius, stereo.left.cx, stereo.right.cx, stereo.copy.stereo], [297, 610, 830, 1])
  const touch = frameAt(0.5, desktop)
  assert.deepEqual([touch.left.cx, touch.right.cx, touch.flare], [423, 1017, [720, 428]])
  assert.deepEqual([desktop.plane, desktop.endY, desktop.framed, desktop.framedY], [806, 374, 649, 423])
})

function checkMaster(view: Layout) {
  const frame = frameAt(0.612, view)
  const check = (point: Point, expected: Point) => {
    near((point[0] - view.x) * 1024 / view.plane + 512, expected[0])
    near((point[1] - view.endY) * 1024 / view.plane + 512, expected[1])
  }
  check(frame.flare, master.flareAnchor)
  for (const side of ['left', 'right'] as const) {
    const ring = frame[side]
    for (const half of [0, 1] as const) for (let i = 0; i <= 100; i++) {
      const t = i / 100
      const w = [(1 - t) ** 3, 3 * (1 - t) ** 2 * t, 3 * (1 - t) * t * t, t ** 3]
      const axis = (k: number) => w.reduce((sum, weight, j) =>
        sum + weight * master.curves[side][3 * half + j][k], 0)
      check(ring.facing(half, t).point, [axis(0), axis(1)])
    }
  }
}

for (const [width, height] of sizes) {
  test(`polar separation, returns and B0 registration at ${width} × ${height}`, t => {
    const view = scene(width, height)
    let radial = 0, diameter = 0
    for (const direction of [1, -1]) {
      let last = -Infinity, contacts = 0
      for (const p of direction === 1 ? positions : positions.toReversed()) {
        const f = frameAt(p, view)
        assert.ok(f.gap * direction >= last)
        last = f.gap * direction
        assert.equal(Math.sign(f.gap), Math.sign(p - 0.5))
        if (f.gap === 0) contacts++
        near(f.right.cx - f.left.cx - 2 * f.radius, f.gap)
        near(f.finish, 0)
        if (p <= 0.5) {
          near(f.radius, view.stereo)
          near(f.y, view.y)
          near(f.flare[0], view.x)
          near(f.flare[1], view.y)
        }
        for (const r of [f.left, f.right]) {
          const check = ([x, y]: Point) => {
            radial = Math.max(radial, Math.abs(Math.hypot(x - r.cx, y - r.cy) - f.radius))
          }
          for (let i = -180; i < 180; i++) {
            const angle = i * Math.PI / 180
            check(r.point(angle))
            if (p >= 0.5 && (angle < r.top || angle > r.bottom)) near(r.light(angle), 0)
          }
          for (let k = 0; k <= 64; k++) {
            check(r.facing(0, k / 64).point)
            check(r.facing(1, k / 64).point)
          }
          const dx = Math.abs(r.point(0)[0] - r.point(Math.PI)[0])
          const dy = Math.abs(r.point(Math.PI / 2)[1] - r.point(-Math.PI / 2)[1])
          diameter = Math.max(diameter, Math.abs(dx - dy))
        }
      }
      assert.equal(contacts, 1)
    }
    t.diagnostic(`${positions.length} poses each way, radial error ${radial.toExponential(3)}, diameter difference ${diameter.toExponential(3)} CSS px`)
    assert.ok(radial < 0.01 && diameter < 0.01)
    checkMaster(view)
  })
}

test('all holds, correction, enclosure, landing and copy are deterministic in either direction', () => {
  const snapshot = (p: number) => JSON.stringify(frameAt(p, desktop))
  const points = Array.from({ length: 2001 }, (_, i) => i / 2000)
  const forward = points.map(snapshot)
  assert.deepEqual(points.toReversed().map(snapshot), forward.toReversed())
  for (const p of points) {
    const { copy, icon, finish, transfer } = frameAt(p, desktop)
    assert.equal(snapshot(poseAt(p)), snapshot(p))
    assert.ok([copy.mono, copy.stereo, copy.mark, icon.name].filter(value => value > 0).length <= 1)
    for (const v of [...Object.values(copy), finish, transfer, icon.name, icon.motto, icon.actions]) {
      assert.ok(v >= 0 && v <= 1)
    }
    if (transfer) assert.equal(finish, 1)
    if (icon.body || icon.lip) assert.equal(transfer, 1)
    if (icon.name) assert.ok(icon.y + icon.size / 2 < desktop.nameTop)
  }
  for (const [width, height] of sizes) {
    const screen = scene(width, height)
    if (width <= 390) near(2 * screen.mono / width, 0.896)
    const stereo = frameAt(0.35, screen)
    assert.ok(stereo.right.cx + stereo.radius < width)
    assert.ok(stereo.y > stereo.radius)
    const final = frameAt(0.642, screen)
    assert.ok(final.left.facing(1, 1).point[1] < screen.titleY - 10)
    let previous = Infinity
    for (let step = 650; step <= 1000; step++) {
      const p = step / 1000
      const { icon } = frameAt(p, screen)
      assert.ok(icon.size <= previous + 1e-8)
      if (p > 0.736 && p < 0.91) assert.ok(icon.size < previous)
      if (icon.body || icon.lip) {
        assert.ok(icon.x >= icon.size / 2)
        assert.ok(icon.y >= icon.size / 2)
      }
      previous = icon.size
    }
    const { icon } = frameAt(1, screen)
    near(icon.size, screen.slot.size)
    near(icon.x, screen.slot.x)
    near(icon.y, screen.slot.y)
    assert.deepEqual([icon.body, icon.name, icon.motto, icon.actions], [1, 1, 1, 1])
  }
})
