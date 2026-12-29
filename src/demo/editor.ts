import { Bands, clamp, formatHz, parseHz, widthY, type Control, type Point } from './bands.ts'
import { Imager } from './spectrum.ts'

interface Gesture {
  pointer: number
  origin: Point
  splits: number[]
  alt: boolean
  offsetX: number
  offsetY?: number
  moved?: boolean
}

const cursor = { split: 'ew-resize', width: 'ns-resize', add: 'pointer', remove: 'pointer', solo: 'pointer', empty: '' }
const hint = {
  solo: 'Solo this band', split: 'Drag to change the split frequency',
  width: 'Band width', remove: 'Remove this band', add: 'Click to add a band split', empty: '',
}

interface WheelView {
  innerWidth: number
  innerHeight: number
  devicePixelRatio: number
  visualViewport: Pick<VisualViewport, 'width' | 'height' | 'scale'> | null
  matchMedia(query: string): Pick<MediaQueryList, 'matches'>
}

type WheelMotion = Pick<WheelEvent, 'deltaX' | 'deltaY' | 'deltaMode' | 'shiftKey'> & {
  webkitDirectionInvertedFromDevice?: boolean
  wheelDeltaX?: number
  wheelDeltaY?: number
  view?: WheelView | null
}

function webKitPageZoom(view: WheelView) {
  // WebKitGTK includes page zoom in devicePixelRatio, but CSS resolution
  // reports GTK's integer display scale. Leave unknown scales uncorrected.
  let scale = 1
  do {
    if (view.matchMedia(`(resolution: ${scale}dppx)`).matches) return view.devicePixelRatio / scale
    scale++
  } while (view.matchMedia(`(min-resolution: ${scale}dppx)`).matches)
}

let viewportProbe: HTMLDivElement | undefined

function wheelViewport(view: WheelView, zoom: number) {
  const { innerWidth: width, innerHeight: height, visualViewport } = view
  if (!visualViewport || visualViewport.scale !== 1) return
  if (zoom === 1) return { width, height }
  if (visualViewport.width >= width && visualViewport.height >= height) return visualViewport

  // Classic scrollbars shrink the visual viewport. At page zoom, innerWidth
  // and innerHeight lose fractions, so measure both full CSS viewport units.
  if (!viewportProbe) {
    viewportProbe = document.createElement('div')
    viewportProbe.style.cssText = 'position:fixed;inset:0;width:100vw;height:100vh;visibility:hidden;pointer-events:none'
    document.body.append(viewportProbe)
  }
  return viewportProbe.getBoundingClientRect()
}

function hasTransposedNotches(e: WheelMotion) {
  if (!e.view || e.deltaMode !== 0 || (e.deltaX && e.deltaY)) return false

  // WebKit reports 120 legacy units per notch, opposite to the DOM pixel delta.
  const units = e.deltaX ? e.wheelDeltaX : e.wheelDeltaY
  if (!units || units % 120 !== 0) return false
  const pixelsPerNotch = (e.deltaX || e.deltaY) / (-units / 120)

  // Keep fractional CSS pixels until we recover the integer host view used
  // by Scrollbar::pixelsPerLineStep. Only GTK swaps the steps on Shift.
  const zoom = webKitPageZoom(e.view)
  if (!zoom) return false
  const viewport = wheelViewport(e.view, zoom)
  if (!viewport) return false
  const stepX = Math.trunc(Math.round(viewport.width * zoom) ** (2 / 3))
  const stepY = Math.trunc(Math.round(viewport.height * zoom) ** (2 / 3))
  return stepX !== stepY && pixelsPerNotch === (e.deltaX ? stepY : stepX)
}

export function wheelDelta(event: WheelMotion, device: Pick<Navigator, 'platform' | 'maxTouchPoints'>) {
  let { deltaX: x, deltaY: y } = event
  const { deltaMode, webkitDirectionInvertedFromDevice: inverted } = event
  if (event.shiftKey && inverted !== undefined && device.platform.startsWith('Linux') && hasTransposedNotches(event)) {
    [x, y] = [y, x]
  }

  // DOM axes have the opposite signs to JUCE's. Match wheelDominantDelta,
  // including its vertical tie-break and per-event isReversed correction.
  const delta = Math.abs(x) > Math.abs(y) ? x : -y
  // Only assume natural scrolling on Macs without the flag. Desktop-mode
  // iPads also report MacIntel but expose a multi-touch screen.
  const reversed = inverted ?? (device.platform.startsWith('Mac') && !device.maxTouchPoints)
  const scale = deltaMode === 1 ? 100 / 3 : deltaMode === 2 ? 100 : 1
  return (reversed ? -delta : delta) * scale / 512
}

export function editor(root: HTMLElement, repaint: () => void, updateSound: () => void) {
  const plot = root.querySelector<HTMLElement>('.plot')!
  const canvas = plot.querySelector('canvas')!
  const input = plot.querySelector('input')!
  const power = root.querySelector('button')!
  const model = new Bands()
  const view = new Imager(model)
  const hit = (p: Point, touch = false) => model.hit(p, touch, view.labelVisible)
  let keyboardEdit = false
  let textEdited = false
  let typingEnd: number | null = null
  const undoStates: { value: string, start: number | null, end: number | null, edited: boolean }[] = []
  let gesture: Gesture | undefined
  let wheel: { target: Control, anchor: Point } | undefined
  let timer: number | undefined
  let tap: { time: number, point: Point, target: Control } | undefined

  function point(e: MouseEvent) {
    const box = plot.getBoundingClientRect()
    return { x: (e.clientX - box.left) * model.width / box.width, y: (e.clientY - box.top) * model.height / box.height }
  }

  function hover(target?: Control, x?: number) {
    view.hover = target
    plot.style.cursor = target ? cursor[target.kind] : ''
    plot.title = target ? hint[target.kind] : ''
    if (target?.kind === 'add') {
      const l = model.edges[target.index], r = model.edges[target.index + 1]
      view.addX = clamp(x ?? (l + r) / 2, l + 6, r - 6)
    }
    repaint()
  }

  const controls = new Map<string, HTMLElement>()
  let sound = model.settings()
  function changed(sweep = false) {
    view.sweep = sweep
    // Hover, hold and release can redraw controls without changing the sound.
    if (!model.matches(sound)) {
      sound = model.settings()
      updateSound()
    }
    syncControls()
    repaint()
  }

  function closeInput(commit: boolean, focus = false) {
    const i = view.editing
    if (i < 0) return
    view.editing = -1
    typingEnd = null
    undoStates.length = 0
    input.hidden = true
    if (commit && (textEdited || input.value !== input.defaultValue)) {
      const hz = parseHz(input.value)
      if (hz !== undefined && model.setFrequency(i, hz)) changed(true)
    }
    // Only a keyboard-initiated edit needs to return to the slider. A
    // pointer edit would otherwise leave a focus ring on the moving pin.
    if (focus && keyboardEdit) controls.get('split' + i)?.focus({ preventScroll: true })
    repaint()
  }

  function edit(i: number, fromKeyboard = false) {
    keyboardEdit = fromKeyboard
    view.editing = i
    // The label is rounded. Only an explicit edit should commit that rounding.
    textEdited = false
    input.defaultValue = input.value = formatHz(model.splits[i])
    input.style.left = clamp(model.labelCenters()[i] - 28, 0, model.width - 56) + 'px'
    input.hidden = false
    input.focus({ preventScroll: true })
    input.select()
    repaint()
  }
  input.addEventListener('beforeinput', e => {
    if (e.inputType === 'historyUndo') return
    const { value, selectionStart: start, selectionEnd: end } = input
    // Only the start of uninterrupted typing is an undo boundary. A partial
    // replacement can pass through the opening text at the very same caret.
    if (e.inputType === 'insertText' && start === end && start === typingEnd) return
    undoStates.push({ value, start, end, edited: textEdited })
  })
  input.addEventListener('input', e => {
    const type = e instanceof InputEvent ? e.inputType : ''
    typingEnd = type === 'insertText' ? input.selectionEnd : null
    if (type !== 'historyUndo') {
      textEdited = true
      return
    }
    // Native Undo can also include the deletion preceding a typing run.
    const i = undoStates.findLastIndex(s => s.value === input.value &&
      s.start === input.selectionStart && s.end === input.selectionEnd)
    textEdited = i >= 0 && undoStates[i].edited
    undoStates.length = Math.max(0, i)
  })
  input.addEventListener('blur', () => closeInput(true))
  input.addEventListener('pointerdown', () => { typingEnd = null })
  input.addEventListener('keydown', e => {
    if (e.key.startsWith('Arrow') || e.key === 'Home' || e.key === 'End') typingEnd = null
    if (e.key !== 'Enter' && e.key !== 'Escape') return
    e.preventDefault()
    closeInput(e.key === 'Enter', true)
  })

  function reset({ kind, index }: Control) {
    if (kind === 'split') model.setFrequency(index)
    else if (kind === 'width') model.setWidth(index, 1)
    else return
    changed(true)
  }

  function doubleClick(p: Point, firstTap?: Control) {
    const target = hit(p)
    if (target.kind !== 'split' || model.frequencyLabel(p) < 0) return reset(target)
    // Releasing the first touch can hide a readout over a different line.
    edit(firstTap?.kind === 'split' ? firstTap.index : target.index)
  }

  function hold() {
    if (view.pressed?.kind === 'solo') model.preview = view.pressed.index
    view.held = true
    changed()
  }

  plot.addEventListener('pointerdown', e => {
    if (e.button !== 0 || gesture || e.target === input) return
    e.preventDefault()
    closeInput(true)
    wheel = undefined
    const p = point(e)
    const target = hit(p, e.pointerType === 'touch')
    hover(target, p.x)
    if (e.altKey && target.kind !== 'solo') return reset(target)
    if (target.kind === 'add') {
      model.add(target.index, view.addX)
      target.kind = 'split'
      changed()
    }
    if (target.kind === 'empty') return
    plot.setPointerCapture(e.pointerId)
    window.addEventListener('wheel', dragWheel, { passive: false })
    view.pressed = target
    const splits = model.positions
    gesture = { pointer: e.pointerId, origin: p, splits, alt: e.altKey, offsetX: p.x - (splits[target.index] ?? 0) }
    if (target.kind === 'split' || target.kind === 'solo') timer = window.setTimeout(hold, 201)
    repaint()
  })

  plot.addEventListener('pointermove', e => {
    const p = point(e)
    const drag = gesture, target = view.pressed
    if (!drag || !target) {
      if (wheel && Math.hypot(p.x - wheel.anchor.x, p.y - wheel.anchor.y) > 3) wheel = undefined
      hover(hit(p, e.pointerType === 'touch'), p.x)
      return
    }
    if (e.pointerId !== drag.pointer) return
    const { index: i, kind } = target
    const dx = p.x - drag.origin.x
    if (kind === 'remove') return
    if (kind === 'solo') {
      if (!drag.moved && Math.abs(dx) <= 4) return
      drag.moved = true
      model.preview = i
      model.moveBand(drag.splits, i, dx)
    } else if (kind === 'split') {
      view.held ||= Math.abs(dx) > 3
      view.dropping = p.y < -50 || p.y > model.height + 50 || p.x < -70 || p.x > model.width + 70
      if (!view.dropping) model.moveSplit(drag.splits, i, p.x - drag.offsetX)
    } else if (kind === 'width') {
      // The first move past 3 px engages without a jump, even with an off-centre grab.
      if (drag.offsetY === undefined && Math.abs(p.y - drag.origin.y) <= 3) return
      drag.offsetY ??= p.y - widthY(model.widths[i], model.height)
      model.setWidth(i, 2 * (model.height - 39 - p.y + drag.offsetY) / (model.height - 64))
    }
    changed()
  })

  function release(e?: PointerEvent) {
    const target = view.pressed
    if (!gesture || !target) return
    clearTimeout(timer)
    window.removeEventListener('wheel', dragWheel)
    const { pointer, alt, origin } = gesture
    const p = e && point(e)
    if (p) {
      const end = hit(p, e!.pointerType === 'touch')
      if (target.kind === 'remove' && end.kind === 'remove' && end.index === target.index) model.remove(target.index)
      if (target.kind === 'split' && view.dropping) model.remove(target.index + 1)
      if (target.kind === 'solo' && model.preview < 0) model.toggleSolo(target.index, alt)
    }
    gesture = view.pressed = undefined
    model.preview = -1
    view.held = view.dropping = false
    if (plot.hasPointerCapture(pointer)) plot.releasePointerCapture(pointer)
    const inside = p && p.x >= 0 && p.x <= model.width && p.y >= 0 && p.y <= model.height
    hover(inside && e?.pointerType !== 'touch' ? hit(p) : undefined, p?.x)
    changed()
    if (e?.pointerType === 'touch' && p && Math.hypot(p.x - origin.x, p.y - origin.y) < 6) {
      if (tap && e.timeStamp - tap.time < 350 && Math.hypot(p.x - tap.point.x, p.y - tap.point.y) < 12) {
        const first = tap.target
        tap = undefined
        doubleClick(p, first)
      } else tap = { time: e.timeStamp, point: p, target }
    }
  }
  plot.addEventListener('pointerup', e => { if (gesture?.pointer === e.pointerId) release(e) })
  for (const name of ['pointercancel', 'lostpointercapture'] as const) {
    plot.addEventListener(name, e => { if (gesture?.pointer === e.pointerId) release() })
  }
  plot.addEventListener('pointerleave', () => {
    wheel = undefined
    if (!gesture) hover()
  })
  plot.addEventListener('dblclick', e => {
    if (e.target !== input && view.editing < 0) doubleClick(point(e))
  })
  function cancel() {
    wheel = tap = undefined
    release()
    hover()
    closeInput(false)
  }
  window.addEventListener('blur', cancel)
  root.closest('details')!.addEventListener('toggle', e => {
    if (!(e.target as HTMLDetailsElement).open) cancel()
  })

  // The dominant wheel axis owns the current drag. A free wheel burst stays
  // latched to its first control until the pointer moves more than three pixels.
  function onWheel(e: WheelEvent) {
    if (e.ctrlKey || e.metaKey || view.editing >= 0 || (!gesture && !plot.contains(e.target as Node))) return
    const dy = wheelDelta(e, navigator)
    if (!dy) return
    e.preventDefault()
    const p = point(e)
    const drag = gesture
    if (!drag && !wheel) {
      const positions = model.positions
      const label = model.frequencyLabel(p)
      const split = label >= 0 && view.labelVisible(label)
        ? label : positions.findIndex(x => Math.abs(p.x - x) < 7)
      const band = positions.filter(x => p.x >= x).length
      const target: Control = split >= 0 ? { kind: 'split', index: split } : { kind: 'width', index: band }
      wheel = { target, anchor: p }
    }
    const target = view.pressed ?? wheel?.target
    if (!target || view.dropping || target.kind === 'remove') return
    const i = target.index
    if (target.kind === 'split') {
      const positions = drag?.splits ?? model.positions
      model.moveSplit(positions, i, (drag ? p.x - drag.offsetX : positions[i]) + dy * 28)
      if (drag) drag.offsetX = p.x - model.positions[i]
    } else if (target.kind === 'width') {
      model.setWidth(i, model.widths[i] + Math.sign(dy) * Math.max(.01, Math.abs(dy) * .3))
      if (drag) drag.offsetY = p.y - widthY(model.widths[i], model.height)
    } else if (target.kind === 'solo' && drag && model.splits.length) {
      const moved = model.moveBand(drag.splits, i, p.x - drag.origin.x + dy * 28)
      if (!drag.moved && Math.abs(moved) <= .5) return
      drag.moved = true
      drag.origin.x = p.x - moved
      model.preview = i
    }
    hover(target)
    changed()
  }
  plot.addEventListener('wheel', onWheel, { passive: false })
  function dragWheel(e: WheelEvent) {
    if (!plot.contains(e.target as Node)) onWheel(e)
  }

  power.addEventListener('click', () => {
    model.enabled = !model.enabled
    changed()
  })

  function activate({ kind, index: i }: Control, alt: boolean) {
    if (gesture) return
    wheel = undefined
    if (kind === 'solo') model.toggleSolo(i, alt)
    if (kind === 'remove') model.remove(i)
    if (kind === 'add') model.add(i, (model.edges[i] + model.edges[i + 1]) / 2)
    changed()
    if (kind === 'add') controls.get('split' + i)?.focus({ preventScroll: true })
    if (kind === 'remove') controls.get('width' + Math.min(i, model.widths.length - 1))?.focus({ preventScroll: true })
  }

  function keys(event: KeyboardEvent, target: Control) {
    if (gesture) return
    const { kind, index: i } = target
    const key = event.key
    const direction = ['ArrowUp', 'ArrowRight'].includes(key) ? 1 : ['ArrowDown', 'ArrowLeft'].includes(key) ? -1 : 0
    const delta = direction * (event.shiftKey ? 10 : 1)
    if (kind === 'solo' && delta) model.moveBand(model.positions, i, delta)
    else if (kind !== 'width' && kind !== 'split') return
    else if (key === 'Enter' && kind === 'split') {
      event.preventDefault()
      wheel = undefined
      return edit(i, true)
    } else if (key === 'Delete' || key === 'Backspace') activate({ kind: 'remove', index: kind === 'split' ? i + 1 : i }, false)
    else if (key === 'Home' || key === 'End' || direction) {
      if (kind === 'split') model.moveSplit(model.positions, i, direction ? model.positions[i] + delta : key === 'Home' ? 0 : model.width)
      else model.setWidth(i, direction ? model.widths[i] + delta / 100 : key === 'Home' ? 0 : 2)
    } else if (key === '0') reset(target)
    else return
    event.preventDefault()
    wheel = undefined
    changed(key === '0')
  }

  // A focusable counterpart at each painted control gives keyboard and assistive
  // technology users the same band state without introducing a second editor.
  function syncControls() {
    const { height, edges, splits, widths, removeTargets } = model
    power.setAttribute('aria-checked', String(model.enabled))
    const available = new Set<string>()
    function place(kind: Control['kind'], i: number, name: string, x: number, y: number) {
      const id = kind + i
      available.add(id)
      let el = controls.get(id)
      if (!el) {
        const target = { kind, index: i }
        const slider = kind === 'width' || kind === 'split'
        el = document.createElement(slider ? 'div' : 'button')
        el.className = 'control ' + kind
        el.tabIndex = 0
        el.setAttribute('aria-label', name)
        if (slider) {
          el.setAttribute('role', 'slider')
          el.setAttribute('aria-valuemin', kind === 'width' ? '0' : '20')
          el.setAttribute('aria-valuemax', kind === 'width' ? '200' : '20000')
          if (kind === 'width') el.setAttribute('aria-orientation', 'vertical')
        } else el.addEventListener('click', e => { if (!e.detail) activate(target, e.altKey) })
        el.addEventListener('focus', () => hover(target))
        el.addEventListener('blur', () => hover())
        el.addEventListener('keydown', e => keys(e, target))
        controls.set(id, el)
        plot.append(el)
      }
      el.style.left = clamp(x, 12, model.width - 12) + 'px'
      el.style.top = y + 'px'
      return el
    }
    widths.forEach((v, i) => {
      const mid = (edges[i] + edges[i + 1]) / 2
      const width = place('width', i, 'Band ' + (i + 1) + ' width', mid, widthY(v, height))
      width.setAttribute('aria-valuenow', String(Math.round(v * 1000) / 10))
      width.setAttribute('aria-valuetext', Math.round(v * 100) + '%')
      const solo = place('solo', i, 'Solo band ' + (i + 1), mid, 12)
      solo.setAttribute('aria-pressed', String(!!(model.mask & (1 << i))))
      if (splits.length) place('remove', i, 'Remove band ' + (i + 1), removeTargets[i].x, removeTargets[i].y)
      if (splits.length < 3) place('add', i, 'Add split in band ' + (i + 1), mid, height - 14)
      if (i < splits.length) {
        const el = place('split', i, 'Split ' + (i + 1) + ' frequency', edges[i + 1], 12)
        el.setAttribute('aria-valuenow', String(Math.round(splits[i] * 100) / 100))
        el.setAttribute('aria-valuetext', formatHz(splits[i]) + ' Hz')
      }
    })
    for (const [id, el] of controls) if (!available.has(id)) {
      el.remove()
      controls.delete(id)
    }
  }

  function resize(width: number, height: number) {
    cancel()
    model.width = width
    model.height = height
    view.resize(canvas)
    syncControls()
  }

  function loadPreset(preset: number) {
    // Install the new snapshot before cancelling any held solo. The player
    // will switch the render and its band settings together in one sync.
    model.loadPreset(preset)
    sound = model.settings()
    cancel()
    view.sweep = true
    syncControls()
  }
  function clearSolo() {
    model.solo = 0
    release()
    changed()
  }
  return { view, resize, cancel, loadPreset, clearSolo, settings: () => sound }
}
