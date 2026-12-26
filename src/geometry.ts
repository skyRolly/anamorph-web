// Coordinates in CSS pixels unless labelled as B0 design units.
export type Point = readonly [number, number]
export type Rim = readonly [Point, Point, Point, Point, Point, Point, Point]
export type Side = 'left' | 'right'

// These are the final optical paths. The master's enclosure and transform
// are intentionally absent. Keep the two different waists and tip heights.
export const b0 = {
  left: [
    [265.3109, 126.1664], [400.5206, 193.7492], [476.3609, 356.5547], [476.3609, 516.3137],
    [476.3609, 677.9204], [386.7344, 849.5765], [252.6866, 902.4551],
  ],
  right: [
    [758.429, 126.251], [616.6097, 197.5139], [547.784, 366.8984], [547.784, 514.3904],
    [547.784, 692.6228], [640.9925, 836.6291], [750.6908, 891.8693],
  ],
  flare: [534.428, 511.397],
} as const

export const clamp = (n: number, min = 0, max = 1) => Math.max(min, Math.min(max, n))
export const mix = (a: number, b: number, t: number) => a + (b - a) * t

export function ease(start: number, end: number, p: number) {
  const t = clamp((p - start) / (end - start))
  return t * t * (3 - 2 * t)
}

export function progress(scrollY: number, top: number, travel: number) {
  return travel > 0 ? clamp((scrollY - top) / travel) : 1
}

// Collapse only intervals in which both the light and the words are still.
export function poseAt(p: number) {
  if (p <= 0.065) return 0
  if (p >= 0.38 && p <= 0.475) return 0.43
  if (p >= 0.83 && p <= 0.91) return 0.85
  return p
}

export interface Bounds {
  width: number
  height: number
  headerBottom: number
  captionTop: number
  titleHeight: number
}

export function layout({ width, height, headerBottom, captionTop, titleHeight }: Bounds) {
  const x = width / 2
  const gap = Math.min(0.019 * height, 20)
  const y = clamp(height * 428 / 900, headerBottom + gap, captionTop - gap)
  const space = Math.max(0, Math.min(y - headerBottom - gap, captionTop - y - gap))
  const mono = Math.min(width * 0.448, height * 335 / 900, space)
  const stereo = Math.min(width * 0.459 * 297 / 407, height * 297 / 900, space)
  const titleY = Math.min(height * 750 / 900, captionTop - gap * 1.9 - titleHeight / 2)
  const top = headerBottom
  const bottom = titleY - titleHeight / 2 - gap * 1.6
  const plane = Math.max(0, Math.min(height * 806 / 900, width * 1.29, (bottom - top) / 0.76))
  const endY = clamp(height * 374 / 900, top + plane * 0.373, bottom - plane * 0.383)
  const scope = Math.min(width * 0.398, plane * 282 / 806)
  const outgoing = Math.min(height * 334 / 900, width * 0.70, space + height * 0.06)
  return { x, y, mono, stereo, outgoing, titleY, endY, plane, scope }
}

export type Layout = ReturnType<typeof layout>

export function designPoint([x, y]: Point, centerX: number, centerY: number, plane: number): Point {
  const scale = plane / 1024
  return [centerX + (x - 512) * scale, centerY + (y - 512) * scale]
}

// Two compatible quadrants, ordered from the top via a vertical tangent
// to the bottom. The outside rim keeps moving even as its light dies.
function semicircle(x: number, y: number, r: number, direction: number): Rim {
  const d = direction * r
  const k = 4 / 3 * Math.tan(Math.PI / 8)
  return [
    [x, y - r], [x + k * d, y - r], [x + d, y - k * r], [x + d, y],
    [x + d, y + k * r], [x + k * d, y + r], [x, y + r],
  ]
}

export function frameAt(p: number, layout: Layout) {
  const { x, mono, stereo, outgoing, plane } = layout
  const split = ease(0.065, 0.38, p)
  const leave = ease(0.475, 0.81, p)
  const fit = ease(0.532, 0.801, p)
  const y = mix(layout.y, layout.endY, ease(0.475, 0.797, p))
  const radius = mix(mix(mono, stereo, split), outgoing, leave)
  const offset = mix(stereo * 110 / 297 * split, outgoing * 365 / 334, leave)

  function rims(side: Side, direction: number) {
    const cx = x - direction * offset
    const circle = semicircle(cx, y, radius, direction)
    function point(i: number): Point {
      const a = circle[i]
      const b = designPoint(b0[side][i], x, y, plane)
      return [mix(a[0], b[0], fit), mix(a[1], b[1], fit)]
    }
    const facing: Rim = [point(0), point(1), point(2), point(3), point(4), point(5), point(6)]
    const far = semicircle(cx, y, radius, -direction)
    // The tips must stay joined as they start to fit the master. Reflect
    // each handle to keep the tangents continuous until the far rim fades.
    const mirror = ([x, y]: Point, [u, v]: Point): Point => [2 * x - u, 2 * y - v]
    const outside: Rim = [
      facing[0], mirror(facing[0], facing[1]), far[2], far[3], far[4],
      mirror(facing[6], facing[5]), facing[6],
    ]
    return { facing, outside }
  }

  // One bright circle at rest. The coincident outside halves start dark.
  const outside = ease(0, 0.065, split) * (1 - ease(0.535, 0.74, p))
  const bridge = ease(0.615, 0.805, p) * (1 - ease(0.91, 0.957, p))
  return {
    x, y, radius, offset, plane, split, leave, fit, outside, bridge,
    left: rims('left', 1),
    right: rims('right', -1),
    flare: designPoint(b0.flare, x, y, plane),
    light: 1 - ease(0.914, 0.971, p),
    // First a vertical trace, then the existing stereo example opens up.
    trace: ease(0.913, 0.953, p),
    spread: ease(0.948, 1, p),
    grid: ease(0.93, 0.985, p),
    copy: {
      mono: 1 - ease(0.17, 0.24, p),
      stereo: ease(0.25, 0.34, p) * (1 - ease(0.475, 0.539, p)),
      mark: ease(0.74, 0.83, p) * (1 - ease(0.91, 0.947, p)),
      description: 1 - ease(0.91, 0.947, p),
      field: ease(0.949, 0.993, p),
    },
  }
}

export type Frame = ReturnType<typeof frameAt>
