import { frameAt, layout, mix, ease, progress, poseAt } from './geometry.ts'
import { drawLight } from './light.ts'
import { drawScope } from './scope.ts'
import { bindStudy } from './study.ts'

const select = (selector: string) => document.querySelector<HTMLElement>(selector)!
const opening = select('.opening')
const stage = select('.stage')
const controls = select('.controls')
const canvas = document.querySelector('canvas')!
const still = window.matchMedia('(prefers-reduced-motion: reduce)')
const copy = {
  mono: select('.mono .words'),
  stereo: select('.stereo .words'),
  mark: select('.mark .conclusion'),
  description: select('.description'),
  field: select('.field .conclusion'),
}
const axes = select('.axes')

function enhanceIndex() {
  const button = select('#expand')
  const sections = [...document.querySelectorAll<HTMLDetailsElement>('.measure > details')]
  const expanded = () => sections.every(section => section.open)
  const label = () => { button.textContent = expanded() ? 'Collapse all' : 'Expand all' }
  button.addEventListener('click', () => {
    const open = !expanded()
    sections.forEach(section => { section.open = open })
  })
  sections.forEach(section => section.addEventListener('toggle', label))
  label()
  button.hidden = false
}

function measure() {
  const { width, height, top: stageTop } = canvas.getBoundingClientRect()
  const { top, height: total } = opening.getBoundingClientRect()
  const headerBottom = select('.masthead').getBoundingClientRect().bottom - stageTop
  const captionTop = copy.description.getBoundingClientRect().top - stageTop
  const titleHeight = Math.max(copy.mark.offsetHeight, copy.field.offsetHeight)
  const geometry = layout({ width, height, headerBottom, captionTop, titleHeight })
  return { width, height, top: top + window.scrollY, travel: total - stage.offsetHeight, geometry }
}

function resize(ctx: CanvasRenderingContext2D, width: number, height: number, scale: number) {
  const w = Math.max(1, Math.round(width * scale))
  const h = Math.max(1, Math.round(height * scale))
  if (ctx.canvas.width !== w) ctx.canvas.width = w
  if (ctx.canvas.height !== h) ctx.canvas.height = h
  ctx.setTransform(w / width, 0, 0, h / height, 0, 0)
}

function start(ctx: CanvasRenderingContext2D, glow: CanvasRenderingContext2D) {
  let cached: ReturnType<typeof measure>
  let widthValue = 100
  let active = true
  let dirty = true
  let motion = false
  let previous = ''
  let request = 0
  const events = new AbortController()
  const options = { passive: true, signal: events.signal }

  function readLayout() {
    motion = !still.matches
    opening.classList.toggle('motion', motion)
    opening.classList.add('ready')
    cached = measure()
    // At very large text sizes or very small heights, put the words and
    // art in normal flow rather than squeeze them into a pinned viewport.
    if (motion && (cached.geometry.mono < 86 || cached.geometry.plane < 154 ||
      copy.mono.scrollWidth > cached.geometry.mono * 1.43 ||
      copy.stereo.scrollWidth > cached.geometry.stereo * 1.18)) {
      motion = false
      opening.classList.remove('motion')
      cached = measure()
    }
    const { width, height, geometry } = cached
    opening.style.setProperty('--horizon', `${geometry.y}px`)
    opening.style.setProperty('--ending', `${geometry.titleY}px`)
    const density = Math.min(2, window.devicePixelRatio, Math.sqrt(5_000_000 / (width * height)))
    resize(ctx, width, height, density)
    resize(glow, width, height, 0.25)
    dirty = false
    previous = ''
  }

  function draw() {
    if (dirty) readLayout()
    const { top, travel, geometry, width, height } = cached
    const p = motion ? progress(window.scrollY, top, travel) : 1
    // After release, let the same field settle into a smaller diagram
    // above the controls as the entire stage moves out in document flow.
    const after = motion ? ease(0, height * 0.34, window.scrollY - top - travel) : 0
    // A scroll through any of the still intervals needs no redraw.
    const key = `${poseAt(p)}:${after}:${widthValue}`
    if (key === previous) return
    previous = key
    ctx.clearRect(0, 0, width, height)
    if (!motion) {
      ctx.save()
      ctx.translate(width / 2, height / 2)
      drawScope(ctx, Math.min(width, height) * 0.398, widthValue)
      ctx.restore()
      return
    }

    const frame = frameAt(p, geometry)
    for (const [key, node] of Object.entries(copy)) {
      node.style.opacity = String(frame.copy[key as keyof typeof copy])
    }
    axes.style.opacity = String(frame.copy.field)
    if (frame.light > 0) drawLight(ctx, glow, frame, width, height)
    if (frame.trace > 0) {
      // Reserve enough space for the Mid label in short landscape views.
      const r = Math.min(geometry.scope, height * 0.196, height * 0.25 - 24)
      const y = Math.min(height * 0.56, geometry.titleY - r - height * 0.065)
      ctx.save()
      ctx.translate(frame.x, mix(frame.y, y, after))
      drawScope(ctx, mix(geometry.scope, r, after), widthValue, frame.trace, frame.spread, frame.grid)
      ctx.restore()
    }
  }

  function render() {
    request = 0
    try {
      draw()
    } catch (error) {
      events.abort()
      sizes.disconnect()
      visibility.disconnect()
      controls.hidden = true
      opening.classList.remove('motion', 'ready')
      console.warn('The interactive illustration is unavailable. Showing still images.', error)
    }
  }

  function schedule() {
    if (active && !request) request = requestAnimationFrame(render)
  }
  function remeasure() {
    dirty = true
    schedule()
  }

  // No ticking timeline. Scroll only contributes a cached-position update.
  const sizes = new ResizeObserver(remeasure)
  const visibility = new IntersectionObserver(([entry]) => {
    active = entry.isIntersecting
    if (active) schedule()
    else {
      cancelAnimationFrame(request)
      request = 0
    }
  })
  visibility.observe(stage)
  for (const node of [stage, select('.masthead'), copy.description, copy.mark, copy.field]) sizes.observe(node)
  still.addEventListener('change', remeasure, options)
  window.addEventListener('pageshow', remeasure, options)
  window.addEventListener('resize', remeasure, options)
  window.addEventListener('scroll', () => { if (motion) schedule() }, options)
  document.fonts.addEventListener('loadingdone', remeasure, options)
  canvas.addEventListener('contextrestored', remeasure, options)
  bindStudy(controls, value => {
    if (widthValue === value) return
    widthValue = value
    schedule()
  })
  controls.hidden = false
  render()
}

enhanceIndex()
const pen = canvas.getContext('2d')
const glow = document.createElement('canvas').getContext('2d')
if (pen && glow && 'Path2D' in window && 'ResizeObserver' in window && 'IntersectionObserver' in window) {
  start(pen, glow)
}
