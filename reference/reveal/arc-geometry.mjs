/**
 * Geometric reference for the Stereo to B0 passage.
 * Inputs are CSS pixels. Pass the object in ../b0-centerlines.json.
 * This deliberately simple sampler is for visual QA, outside the site build.
 * Sample the facing arcs first. Continue at each tip using returnPoint.
 */
const unit = x => Math.max(0, Math.min(1, x))
const mix = (a, b, t) => a + (b - a) * t
const blend = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t)]
const ease = (a, b, x) => {
  const q = unit((x - a) / (b - a))
  return q * q * (3 - 2 * q)
}
const quintic = q => q * q * q * (10 + q * (6 * q - 15))

export const desktop = Object.freeze({
  x: 720, y: 428, stereo: 297, endY: 374, plane: 806
})

export function pose(p, master, layout = desktop) {
  const { x, y, stereo, endY, plane } = layout
  const scale = plane / 1024
  const offset = stereo * 110 / 297
  const map = ([a, b]) => [x + (a - 512) * scale, endY + (b - 512) * scale]
  const { left, right } = master.curves
  const overlap = 2 * (stereo - offset)
  const separation = (right[3][0] - left[3][0]) * scale
  const contact = overlap / (overlap + separation)
  const approach = unit((p - 0.35) / 0.15)
  const u = p < 0.5
    ? contact * (1 - (1 - approach ** 2) ** 2)
    : mix(contact, 1, ease(0.5, 0.588, p))
  const gap = mix(-overlap, separation, u)
  const open = unit(gap / separation)
  const middle = blend(left[3], right[3], 0.5)
  const waist = blend([x, y], map(middle), u)
  const bias = open * ease(0, 0.35, open)
  const flare = waist.map((v, i) => v + bias * scale * (master.flareAnchor[i] - middle[i]))

  // half = 0 for top and 1 for bottom. In both halves t runs downwards.
  function facing(side, half, t) {
    const sign = side === 'left' ? 1 : -1
    const j = half * 3
    const [a, b, c, d] = master.curves[side].slice(j, j + 4).map(map)
    const ab = blend(a, b, t), bc = blend(b, c, t), cd = blend(c, d, t)
    const v = blend(ab, bc, t), w = blend(bc, cd, t)
    const bx = w[0] - v[0], by = w[1] - v[1]
    const len = Math.hypot(bx, by)
    const nx = sign * by / len, ny = -sign * bx / len
    const start = [x - sign * offset + stereo * nx, y + stereo * ny]
    const target = blend(v, w, t)
    return {
      point: blend(start, target, u), start, target,
      normal: [nx, ny], angle: Math.atan2(ny, sign * nx)
    }
  }

  // t runs from the attached tip to the far pole, on either return.
  function returnPoint(side, half, t) {
    const sign = side === 'left' ? 1 : -1
    const tip = facing(side, half, half)
    const angle = mix(tip.angle, half ? Math.PI : -Math.PI, t)
    const normal = [sign * Math.cos(angle), Math.sin(angle)]
    const radius = plane * 350 / 806
    const w = map(master.curves[side][3])
    const near = tip.target.map((v, i) => v - radius * tip.normal[i])
    const far = [w[0] - sign * radius, w[1]]
    const center = blend(near, far, ease(0, 1, t))
    const start = [x - sign * offset + stereo * normal[0], y + stereo * normal[1]]
    const target = center.map((v, i) => v + radius * normal[i])
    return { point: blend(start, target, u), angle }
  }

  // Smooth angular attenuation. Use a common exposure profile on both
  // sides of the tip. The final tapered master takes over as this fades.
  function visibility(side, half, angle) {
    const tip = facing(side, half, half)
    const a = Math.abs(angle), b = Math.abs(tip.angle)
    // Match the opposite pole on both returns despite unequal B0 tip angles.
    const r = a / b + (2.8 - Math.PI / b) * ease(b, Math.PI, a)
    const end = mix(3.9, 1, quintic(unit((p - 0.36) / 0.17)))
    const width = mix(1.5, 0.27, ease(0.367, 0.534, p))
    const outer = 1 - 0.77 * ease(0.368, 0.482, p) * ease(0.7, 2.5, r)
    return outer * (1 - ease(0.363, 0.52, p) * ease(end - width, end, r))
  }

  return { u, gap, open, waist, flare, facing, returnPoint, visibility }
}
