import { frameAt, layout, progress, poseAt } from './geometry.ts'
import { drawLight } from './light.ts'
import { artwork, opticalLayer } from './artwork.ts'
import { disclosures } from './disclosures.ts'

const select = (selector: string) => document.querySelector<HTMLElement>(selector)!
const opening = select('.opening')
const stage = select('.stage')
const canvas = document.querySelector<HTMLCanvasElement>('.stage canvas')!
const image = document.querySelector<HTMLImageElement>('.icon')!
const header = select('.masthead')
const stack = select('.stack')
const name = select('#name')
const actions = select('.actions')
const motto = select('.motto')
const still = window.matchMedia('(prefers-reduced-motion: reduce)')
const copy = {
  mono: select('.mono .words'),
  stereo: select('.stereo .words'),
  mark: select('.mark .conclusion'),
  description: select('.description'),
  identity: select('.identity'),
  maker: select('.maker'),
}

function measure() {
  const { width, height, left, top: stageTop } = canvas.getBoundingClientRect()
  const { top, height: total } = opening.getBoundingClientRect()
  const headerBottom = header.getBoundingClientRect().bottom - stageTop
  const captionTop = copy.description.getBoundingClientRect().top - stageTop
  const titleHeight = copy.mark.offsetHeight
  const box = select('.icon-slot').getBoundingClientRect()
  const slot = { x: box.left + box.width / 2 - left, y: box.top + box.height / 2 - stageTop, size: box.width }
  const geometry = layout({ width, height, headerBottom, captionTop, titleHeight, slot, nameTop: name.offsetTop })
  // Short landscape layouts need the normal-flow stills even when the
  // compact platform row alone would fit in a pinned stage.
  const fits = height > 320 && geometry.mono >= 86 && geometry.plane >= 154 && geometry.framed >= slot.size &&
    copy.mono.scrollWidth <= geometry.mono * 1.43 && copy.stereo.scrollWidth <= geometry.stereo * 1.18 &&
    headerBottom < slot.y - slot.size / 2 && stack.offsetTop + stack.offsetHeight + 12 <= height
  return { fits, width, height, top: top + window.scrollY, travel: total - height, geometry }
}

function resize(ctx: CanvasRenderingContext2D, width: number, height: number, scale: number) {
  const w = Math.max(1, Math.round(width * scale))
  const h = Math.max(1, Math.round(height * scale))
  if (ctx.canvas.width !== w) ctx.canvas.width = w
  if (ctx.canvas.height !== h) ctx.canvas.height = h
  // Invert *each* rounded buffer dimension. Compositing the buffer into
  // its content box then maps a CSS unit to exactly one CSS pixel on both axes.
  ctx.resetTransform()
  ctx.setTransform(w / width, 0, 0, h / height, 0, 0)
}

function unpin() {
  opening.classList.remove('motion')
  actions.inert = false
  actions.style.removeProperty('--arrival')
  for (const node of [...Object.values(copy), image, name, motto, actions]) {
    node.style.opacity = ''
    node.style.transform = ''
  }
}

function reveal(node: HTMLElement, opacity: number) {
  node.style.opacity = String(opacity)
  node.style.transform = opacity === 1 ? '' : `translateY(${12 * (1 - opacity)}px)`
}

function start(ctx: CanvasRenderingContext2D, glow: CanvasRenderingContext2D) {
  const anchors = [select('#download'), select('#features')]
  let offsets: number[] = []
  let lastScroll = window.scrollY
  let cached: ReturnType<typeof measure> | undefined
  let optics: ReturnType<typeof opticalLayer> | undefined
  let drawArtwork: ReturnType<typeof artwork>
  let previous = -1
  let active = true
  let dirty = true
  let request = 0
  const events = new AbortController()
  const options = { passive: true, signal: events.signal }

  // Rotation can clamp the scroll position before resize is delivered.
  // Remember a settled fragment in the previous layout, including stills.
  function heldTarget() {
    return anchors.find((el, i) => Math.abs(lastScroll - offsets[i]) <= 1 && el.matches(':target'))
  }

  function readLayout() {
    dirty = false
    previous = -1
    const target = heldTarget() ?? anchors.find(el =>
      el.matches(':target') && Math.abs(el.getBoundingClientRect().top) <= 1)
    cached = undefined
    if (!still.matches) {
      opening.classList.add('motion')
      const bounds = measure()
      if (bounds.fits) cached = bounds
    }
    if (cached) {
      const { width, height, geometry } = cached
      opening.style.setProperty('--horizon', `${geometry.y}px`)
      opening.style.setProperty('--ending', `${geometry.titleY}px`)
      const density = Math.min(2, window.devicePixelRatio, Math.sqrt(5_000_000 / (width * height)))
      resize(ctx, width, height, density)
      resize(glow, width, height, 0.25)
      optics ??= opticalLayer(image)
      drawArtwork = artwork(ctx, optics)
    } else unpin()
    offsets = anchors.map(el => window.scrollY + el.getBoundingClientRect().top)
    if (target && Math.abs(target.getBoundingClientRect().top) > 1) target.scrollIntoView({ behavior: 'instant' })
    lastScroll = window.scrollY
  }

  function draw() {
    if (dirty) readLayout()
    if (!cached) return
    const { top, travel, geometry, width, height } = cached
    const p = poseAt(progress(window.scrollY, top, travel))
    if (p === previous) return
    const frame = frameAt(p, geometry)
    const { icon } = frame
    for (const key of Object.keys(copy) as (keyof typeof copy)[]) {
      copy[key].style.opacity = String(frame.copy[key])
    }
    // The final image is real HTML. Scale that same image down to its
    // measured slot and drop the transform completely at rest.
    const slot = geometry.slot
    image.style.opacity = String(icon.body)
    image.style.transform = icon.body && p < 0.91
      ? `translate(${icon.x - slot.x}px, ${icon.y - slot.y}px) scale(${icon.size / slot.size})`
      : ''
    reveal(name, icon.name)
    reveal(motto, icon.motto)
    reveal(actions, icon.actions)
    actions.style.setProperty('--arrival', String(icon.actions))
    // The labels and icons are legible before the last 5 px of travel.
    // Gate pointer and keyboard activation together, in either direction.
    actions.inert = icon.actions < 0.58

    if (icon.body < 1 || previous < 0.76) {
      ctx.clearRect(0, 0, width, height)
      if (frame.transfer < 1) drawLight(ctx, glow, frame, width, height)
      drawArtwork(frame)
    }
    previous = p
  }

  function fallback(error: unknown) {
    events.abort()
    cancelAnimationFrame(request)
    sizes.disconnect()
    visibility.disconnect()
    unpin()
    console.warn('The animation is unavailable. Showing the still compositions.', error)
  }

  function render() {
    request = 0
    try { draw() } catch (error) { fallback(error) }
  }
  function schedule() {
    if (!request && (active || (dirty && heldTarget()))) request = requestAnimationFrame(render)
  }
  function remeasure() {
    dirty = true
    schedule()
  }

  const sizes = new ResizeObserver(() => { if (cached) remeasure() })
  const visibility = new IntersectionObserver(([entry]) => {
    active = entry.isIntersecting
    if (active || (dirty && heldTarget())) schedule()
    else {
      cancelAnimationFrame(request)
      request = 0
    }
  })
  visibility.observe(opening)
  for (const node of [stage, header, copy.description, copy.mark, stack]) sizes.observe(node)
  still.addEventListener('change', remeasure, options)
  window.addEventListener('pageshow', remeasure, options)
  window.addEventListener('resize', remeasure, options)
  window.addEventListener('scroll', () => {
    if (!dirty) lastScroll = window.scrollY
    if (cached) schedule()
  }, options)
  document.fonts.addEventListener('loadingdone', remeasure, options)
  canvas.addEventListener('contextlost', fallback, options)
  render()
}

// Let the browser own fragment targets, keyboard focus and history. Smooth only
// explicit jumps, leaving scroll scrubbing, history and restored hashes alone.
for (const link of document.querySelectorAll('.jump')) {
  link.addEventListener('click', () => {
    if (still.matches) return
    document.documentElement.style.scrollBehavior = 'smooth'
    requestAnimationFrame(() => { document.documentElement.style.scrollBehavior = '' })
  })
}

disclosures(still)
const demoRows = document.querySelectorAll<HTMLDetailsElement>('details:has([data-demo])')
const demos = () => import('./demo/index.ts')

// Warm the module and audio after the initial page has loaded. Keep the
// controls unmounted until a disclosure opens and respect explicit data saving.
window.addEventListener('load', () => {
  const { connection } = navigator as Navigator & { connection?: { saveData?: boolean } }
  if (!demoRows.length || connection?.saveData || !window.AudioContext || !window.OfflineAudioContext ||
    !window.ResizeObserver || !window.IntersectionObserver) return
  demos().then(module => module.preloadAudio()).catch(() => {})
}, { once: true })

function loadDemos() {
  if (![...demoRows].some(row => row.open)) return
  for (const row of demoRows) row.removeEventListener('toggle', loadDemos)
  demos().then(module => module.mount(still)).catch(error => {
    console.warn('The audio demonstrations could not be loaded.', error)
  })
}
for (const row of demoRows) row.addEventListener('toggle', loadDemos)
loadDemos()

if ('IntersectionObserver' in window) {
  const footer = select('footer')
  footer.classList.add('waiting')
  const horizon = new IntersectionObserver(([entry]) => {
    if (entry.isIntersecting) {
      footer.classList.remove('waiting')
      horizon.disconnect()
    }
  })
  horizon.observe(footer)
}

async function initialize() {
  const ctx = canvas.getContext('2d')
  const glow = document.createElement('canvas').getContext('2d')
  if (!ctx?.createConicGradient || !glow || !('Path2D' in window) ||
    !('ResizeObserver' in window) || !('IntersectionObserver' in window)) return
  await image.decode()
  start(ctx, glow)
}
initialize().catch(error => {
  unpin()
  console.warn('Showing the still compositions.', error)
})
