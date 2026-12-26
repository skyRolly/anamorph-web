/**
 * Analytic reference for the Stereo hold through the isolated B0 arcs.
 * Coordinates are CSS pixels. The only shape variable for either ring is R.
 * For 0.350–0.588 every lit point is on its own mathematical circle.
 * At 0.588 both exteriors have long since disappeared. Only the isolated,
 * inward-facing arcs can then take on the exact asymmetric B0 profile.
 */
const clamp = x => Math.min(1, Math.max(0, x))
const mix = (a, b, t) => a + (b - a) * t
const ease = (a, b, x) => {
  const t = clamp((x - a) / (b - a))
  return t * t * (3 - 2 * t)
}
const smooth = (a, b, x) => {
  const t = clamp((x - a) / (b - a))
  return t ** 3 * (10 + t * (6 * t - 15))
}

export const desktop = Object.freeze({
  x: 720, y: 428, stereo: 297, endY: 374, plane: 806
})

export function pose(p, master, layout = desktop) {
  const { x, y, stereo, endY, plane } = layout
  const s = plane / 1024
  const L = master.curves.left[3][0], R = master.curves.right[3][0]
  const a = clamp((p - 0.350) / 0.150)
  const open = ease(0.500, 0.588, p)
  const finish = smooth(0.588, 0.612, p)
  const D = 2 * stereo * (1 - 110 / 297)
  const gap = p < 0.500 ? -D * (1 - a * a) ** 2 : (R - L) * s * open
  const radius = mix(stereo, 482 * s, open)
  const mid = x + ((L + R) / 2 - 512) * s * open
  const cy = mix(y, endY, open)
  const bias = open * ease(0, 0.35, open)
  const flare = [
    mid + (master.flareAnchor[0] - (L + R) / 2) * s * bias,
    cy + (master.flareAnchor[1] - 512) * s * bias
  ]

  // Angle zero is the facing point. Positive angles move down the screen.
  function ring(side) {
    const sign = side === 'left' ? 1 : -1
    const points = master.curves[side]
    const cx = mid - sign * (radius + gap / 2)
    const virtualX = points[3][0] - sign * 482
    const point = angle => [cx + sign * radius * Math.cos(angle), cy + radius * Math.sin(angle)]
    const polar = ([bx, by]) => Math.atan2(by - 512, sign * (bx - virtualX))
    const top = polar(points[0]), bottom = polar(points[6])

    function light(angle) {
      const t = Math.abs(angle), limit = angle < 0 ? -top : bottom
      const edge = mix(Math.PI + 0.94, limit, smooth(0.399, 0.5, p))
      const feather = mix(1.43, 0.268, ease(0.414, 0.505, p))
      const remaining = 1 - ease(0.402, 0.495, p) * ease(edge - feather, edge, t)
      const returnLight = 1 - 0.85 * ease(0.404, 0.496, p) * ease(0.7, 2.94, t)
      return remaining * returnLight
    }

    // Project the final cubic onto the circle along its polar ray. Use only
    // this open sector for the last optical correction, never a closed ring.
    function facing(half, t) {
      const i = 3 * half
      const z = 1 - t
      const cubic = k => z ** 3 * points[i][k] + 3 * z * z * t * points[i + 1][k]
        + 3 * z * t * t * points[i + 2][k] + t ** 3 * points[i + 3][k]
      const bx = cubic(0), by = cubic(1)
      const angle = polar([bx, by])
      const r = radius + finish * s * (Math.hypot(bx - virtualX, by - 512) - 482)
      return { angle, point: [cx + sign * r * Math.cos(angle), cy + r * Math.sin(angle)] }
    }
    return { cx, cy, radius, top, bottom, point, facing, light }
  }
  return { left: ring('left'), right: ring('right'), gap, radius, open, finish, flare }
}
