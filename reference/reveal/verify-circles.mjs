// Run from this directory with node verify-circles.mjs. This is a check of
// the geometry reference. Cover the actual page and its pixels separately.
import { readFileSync } from 'node:fs'
import { strict as assert } from 'node:assert'
import { pose } from './arc-geometry.mjs'

const master = JSON.parse(readFileSync(new URL('../b0-centerlines.json', import.meta.url), 'utf8'))
const sizes = [[1440, 900], [1280, 720], [820, 1180], [390, 844], [320, 568], [844, 390]]
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-6, `${a} differs from ${b}`)

for (const [w, h] of sizes) {
  // Nominal design sizes, independent of the site's DOM-specific clearances.
  const layout = { x: w / 2, y: h * 428 / 900, endY: h * 374 / 900,
    stereo: Math.min(w * 0.459 * 297 / 407, h * 297 / 900),
    plane: Math.min(w * 1.29, h * 806 / 900) }
  const at = p => pose(p, master, layout)
  let maximum = 0, diameterDelta = 0, previous = -Infinity
  for (let i = 0; i <= 500; i++) {
    const p = 0.350 + 0.238 * i / 500
    const f = at(p)
    assert.ok(f.gap >= previous)
    previous = f.gap
    near(f.right.cx - f.left.cx - 2 * f.radius, f.gap)
    near(f.finish, 0)
    for (const a of [f.left, f.right]) {
      if (p <= 0.5) {
        near(a.radius, layout.stereo)
        near(a.cy, layout.y)
      }
      const check = ([x, y]) => {
        maximum = Math.max(maximum, Math.abs(Math.hypot(x - a.cx, y - a.cy) - a.radius))
      }
      for (let k = 0; k < 360; k++) check(a.point(k * Math.PI / 180))
      for (let k = 0; k <= 64; k++) {
        check(a.facing(0, k / 64).point)
        check(a.facing(1, k / 64).point)
      }
      const dx = Math.abs(a.point(0)[0] - a.point(Math.PI)[0])
      const dy = Math.abs(a.point(Math.PI / 2)[1] - a.point(-Math.PI / 2)[1])
      diameterDelta = Math.max(diameterDelta, Math.abs(dx - dy))
      if (p >= 0.5) {
        for (const angle of [-Math.PI, -Math.PI / 2, Math.PI / 2, Math.PI]) near(a.light(angle), 0)
      }
    }
  }
  assert.ok(maximum < 1e-6 && diameterDelta < 1e-6)
  near(at(0.5).gap, 0)
  assert.ok(at(0.499).gap < 0 && at(0.501).gap > 0)
  const end = at(0.612)
  for (const side of ['left', 'right']) {
    const ring = end[side]
    for (const half of [0, 1]) for (let i = 0; i <= 80; i++) {
      const t = i / 80
      const weights = [(1 - t) ** 3, 3 * t * (1 - t) ** 2, 3 * t * t * (1 - t), t ** 3]
      const point = ring.facing(half, t).point
      for (const axis of [0, 1]) {
        const value = weights.reduce((sum, power, j) =>
          sum + power * master.curves[side][half * 3 + j][axis], 0)
        near(point[axis], (axis === 0 ? layout.x : layout.endY) + (value - 512) * layout.plane / 1024)
      }
    }
  }
  console.log(`${w} x ${h} | 501 poses | radius error ${maximum.toExponential(2)} px | diameter difference ${diameterDelta.toExponential(2)} px | B0 verified`)
}
