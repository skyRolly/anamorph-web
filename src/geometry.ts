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

function smooth(start: number, end: number, p: number) {
  const t = clamp((p - start) / (end - start))
  return t ** 3 * (10 + t * (6 * t - 15))
}

// Preserve the original scroll distance to the Stereo pause.
const early = 0.35 / 0.475
export function poseAt(p: number) {
  if (p <= 0.065 * early) return 0
  if (p >= 0.38 * early && p <= 0.35) return 0.35
  if (p >= 0.642 && p <= 0.65) return 0.642
  return Math.min(p, 0.98)
}

interface Bounds {
  width: number
  height: number
  headerBottom: number
  captionTop: number
  titleHeight: number
  slot: { x: number, y: number, size: number }
  nameTop: number
}

export function layout({ width, height, headerBottom, captionTop, titleHeight, slot, nameTop }: Bounds) {
  const x = width / 2
  const gap = Math.min(0.019 * height, 20)
  const y = clamp(height * 428 / 900, headerBottom + gap, captionTop - gap)
  const space = Math.max(0, Math.min(y - headerBottom - gap, captionTop - y - gap))
  const mono = Math.min(width * 0.448, height * 335 / 900, space)
  const stereo = Math.min(width * 0.459 * 297 / 407, height * 297 / 900, space)
  const titleY = Math.min(height * (width < 600 ? 0.77 : 750 / 900), captionTop - gap * 1.9 - titleHeight / 2)
  // The tips can share the masthead's empty middle on wide screens.
  const top = width >= height * 1.35 ? Math.min(headerBottom, height * 0.048) : headerBottom + gap
  const bottom = titleY - titleHeight / 2 - gap * 1.55
  const plane = Math.max(0, Math.min(height * 806 / 900, width * 1.22, (bottom - top) / 0.78))
  const endY = clamp(height * (width < 600 ? 0.408 : 374 / 900), top + plane * 0.387, bottom - plane * 0.393)
  const framedY = height * 0.47
  const ceiling = headerBottom + gap
  const framed = Math.max(0, Math.min(width * 0.86, height * 649 / 900, 2 * (framedY - ceiling), plane))
  return { x, y, mono, stereo, titleY, endY, plane, framedY, framed, ceiling, slot, nameTop }
}

export type Layout = ReturnType<typeof layout>

export function designPoint([x, y]: Point, centerX: number, centerY: number, plane: number): Point {
  const scale = plane / 1024
  return [centerX + (x - 512) * scale, centerY + (y - 512) * scale]
}

function ring(side: Side, mid: number, cy: number, radius: number, gap: number, correction: number, p: number) {
  const sign = side === 'left' ? 1 : -1
  const points = b0[side]
  const cx = mid - sign * (radius + gap / 2)
  const virtualX = points[3][0] - sign * 482
  const polar = ([x, y]: Point) => Math.atan2(y - 512, sign * (x - virtualX))
  const top = polar(points[0]), bottom = polar(points[6])
  const cut = smooth(0.399, 0.5, p)
  const feather = mix(1.43, 0.268, ease(0.414, 0.505, p))
  const fade = ease(0.402, 0.495, p)
  const dim = 0.85 * ease(0.404, 0.496, p)

  // Angle zero faces the other ring. The mask never moves a point.
  function point(angle: number, r = radius): Point {
    return [cx + sign * r * Math.cos(angle), cy + r * Math.sin(angle)]
  }

  function light(angle: number) {
    const t = Math.abs(angle)
    const edge = mix(Math.PI + 0.94, angle < 0 ? -top : bottom, cut)
    return (1 - fade * ease(edge - feather, edge, t)) * (1 - dim * ease(0.7, 2.94, t))
  }

  // Each master point supplies a direction. Its radial departure from a
  // circle is completely suppressed until both returns have disappeared.
  function facing(half: 0 | 1, t: number) {
    const i = 3 * half, z = 1 - t
    const cubic = (k: 0 | 1) => z ** 3 * points[i][k] + 3 * z * z * t * points[i + 1][k]
      + 3 * z * t * t * points[i + 2][k] + t ** 3 * points[i + 3][k]
    const bx = cubic(0), by = cubic(1)
    const angle = polar([bx, by])
    const r = radius + correction * (Math.hypot(bx - virtualX, by - 512) - 482)
    return { angle, point: point(angle, r) }
  }
  return { sign, cx, cy, radius, top, bottom, point, light, facing }
}

export type Ring = ReturnType<typeof ring>

function enclosure(p: number, scene: Layout) {
  const { x, endY, plane, framed, framedY, slot, ceiling, nameTop } = scene
  const fit = smooth(0.65, 0.736, p)
  const shrink = smooth(0.735, 0.91, p)
  const size = mix(plane, framed, fit) * (slot.size / framed) ** shrink
  const y = mix(mix(endY, framedY, fit), slot.y, shrink)
  const safe = ease(0, 9, Math.min(x - size / 2, y - size / 2 - ceiling + 12))
  const clear = ease(0, Math.min(12, nameTop - slot.y - slot.size / 2 - 0.5), nameTop - y - size / 2)
  return {
    x: mix(x, slot.x, shrink), y, size,
    lip: safe * ease(0.67, 0.728, p),
    body: safe * ease(0.698, 0.76, p),
    name: clear * ease(0.855, 0.919, p),
    motto: clear * ease(0.884, 0.947, p),
    actions: clear * ease(0.915, 0.98, p),
  }
}

export function frameAt(progress: number, scene: Layout) {
  const p = poseAt(progress)
  const { x, mono, stereo, plane } = scene
  const s = plane / 1024
  const split = ease(0.065 * early, 0.38 * early, p)
  const a = clamp((p - 0.35) / 0.15)
  const open = ease(0.5, 0.588, p)
  const finish = smooth(0.588, 0.612, p)
  const left = b0.left[3][0], right = b0.right[3][0]
  const waist = (left + right) / 2
  const radius = mix(mix(mono, stereo, split), 482 * s, open)
  const mid = x + (waist - 512) * s * open
  const y = mix(scene.y, scene.endY, open)
  const gap = p < 0.35 ? 2 * (stereo * 110 / 297 * split - radius)
    : p < 0.5 ? -2 * stereo * (1 - 110 / 297) * (1 - a * a) ** 2
      : (right - left) * s * open
  const bias = open * ease(0, 0.35, open)
  const flare: Point = [mid + (b0.flare[0] - waist) * s * bias, y + (b0.flare[1] - 512) * s * bias]
  return {
    p, x, y, radius, gap, plane, split, open, finish, flare,
    left: ring('left', mid, y, radius, gap, finish * s, p),
    right: ring('right', mid, y, radius, gap, finish * s, p),
    transfer: ease(0.612, 0.642, p),
    icon: enclosure(p, scene),
    copy: {
      mono: 1 - ease(0.17 * early, 0.24 * early, p),
      stereo: ease(0.25 * early, 0.34 * early, p) * (1 - ease(0.35, 0.382, p)),
      mark: ease(0.562, 0.606, p) * (1 - ease(0.65, 0.686, p)),
      description: 1 - ease(0.65, 0.692, p),
      identity: 1 - ease(0.757, 0.82, p),
      maker: ease(0.818, 0.862, p),
    },
  }
}

export type Frame = ReturnType<typeof frameAt>
