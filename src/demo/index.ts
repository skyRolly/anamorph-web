import { buffered, warmWait } from './audio.ts'
import { edited } from './bands.ts'
import { duration, presets, sources } from './catalog.ts'
import { editor } from './editor.ts'
import { fit } from './graphics.ts'
import { Player } from './player.ts'
import { scopeDisplay } from './scope.ts'
import waveforms from './waveforms.json'

export { preloadAudio } from './audio.ts'

const peaks: Record<string, string> = waveforms.peaks

function waveform(canvas: HTMLCanvasElement, width: number, height: number, source: string) {
  const g = fit(canvas, width, height)
  if (!g) return
  g.clearRect(0, 0, width, height)
  // Each peak stores a two-byte sample delta and a one-byte height. The
  // dry waveform depends only on the source, never on a decoder or preset.
  const data = atob(peaks[source])
  const positions = new Uint32Array(data.length / 3)
  let sample = 0
  for (let i = 0; i < positions.length; i++) {
    sample += data.charCodeAt(3 * i) * 256 + data.charCodeAt(3 * i + 1)
    positions[i] = sample
  }
  const stride = 3
  const step = waveforms.frames * stride / width
  const span = Math.max(step, waveforms.windowSize)
  let first = 0
  g.fillStyle = '#7191a8'
  for (let i = 0; i < width / stride; i++) {
    const start = Math.floor(i * step)
    while (first < positions.length && positions[first] < start) first++
    let peak = 0
    for (let j = first; j < positions.length && positions[j] < start + span; j++) {
      peak = Math.max(peak, data.charCodeAt(3 * j + 2))
    }
    const bar = Math.max(2, height * peak / 255)
    g.fillRect(stride * i, (height - bar) / 2, 1.7, bar)
  }
}

export function mount(reduced: MediaQueryList) {
  const features = document.getElementById('features')!
  const demos = [...features.querySelectorAll<HTMLElement>('[data-demo]')]
  const plot = features.querySelector<HTMLCanvasElement>('.plot canvas')!
  const scope = features.querySelector<HTMLCanvasElement>('.scope')!
  const seek = features.querySelector<HTMLInputElement>('.seek input')!
  const wave = features.querySelector<HTMLCanvasElement>('.seek canvas')!
  const bypass = features.querySelector<HTMLButtonElement>('.bypass')!
  const preset = features.querySelector<HTMLSelectElement>('.scope-preset')!
  const buttons = [...features.querySelectorAll<HTMLInputElement>('.presets input')]
  if (!('ResizeObserver' in window) || !('IntersectionObserver' in window) || !plot.getContext('2d')) return
  const supportsAudio = !!(window.AudioContext && window.OfflineAudioContext)
  const [multiband, vectorscope, comparison] = demos
  const bands = editor(multiband, schedule, () => {
    player.updateBands()
    reflectOutput()
  })
  const screen = scopeDisplay(scope)
  const player = new Player(bands.settings, sync)
  const indicators = demos.map(demo => {
    const info = document.createElement('div')
    info.className = 'demo-info'
    const state = document.createElement('span')
    const reset = document.createElement('button')
    reset.type = 'button'
    reset.hidden = true
    reset.addEventListener('click', () => {
      if (demo === multiband) {
        player.bypass = false
        player.sync()
      } else bands.clearSolo()
      demo.querySelector<HTMLButtonElement>('.play')!.focus({ preventScroll: true })
    })
    const status = document.createElement('span')
    status.setAttribute('role', 'status')
    info.append(state, reset, status)
    const transport = demo.querySelector('.transport') ?? demo
    transport.append(info)
    return { demo, info, state, reset, status }
  })
  const visible = new Set<Element>()
  let frame = 0, previous = 0, refresh = true
  let owner: HTMLElement | undefined
  let waveWidth = 0, waveHeight = 0
  let drawn: string | undefined

  function schedule() {
    if (!frame && (visible.size || refresh) && !document.hidden) frame = requestAnimationFrame(paint)
  }

  function paint(time: number) {
    frame = 0
    const dt = Math.max(1 / 240, Math.min((time - previous) / 1000, .05))
    previous = time
    // Give every expanded instrument one complete frame when its samples
    // arrive. Only visible instruments keep updating during playback.
    const showPlot = visible.has(plot) || (refresh && multiband.closest('details')!.open)
    const showScope = visible.has(scope) || (refresh && vectorscope.closest('details')!.open && !scope.hidden)
    const analyze = (player.playing || refresh) && (showPlot || showScope)
    const signal = analyze ? player.read() : undefined
    let moving = false
    if (showPlot) {
      if (signal) bands.view.bins.update(signal, dt, refresh)
      moving = bands.view.advance(dt, reduced.matches)
      bands.view.paint()
    }
    if (showScope && analyze) screen.paint(signal, dt, refresh)
    if (visible.has(wave)) {
      seek.value = String(player.position)
      seek.style.setProperty('--head', (player.position / duration) * 100 + '%')
      seek.setAttribute('aria-valuetext', player.position.toFixed(1) + ' seconds')
    }
    refresh = false
    if (moving || player.sounding) schedule()
  }

  let noticeTimer: number | undefined
  function reflectOutput(delayed = false) {
    // A cached switch normally finishes within a few frames. Don't move
    // the preset buttons for a transient message, but report a stuck decoder.
    const waiting = player.playing && player.waiting
    if (waiting && player.sounding && !delayed && buffered(player.source, player.render)) {
      noticeTimer ??= window.setTimeout(() => reflectOutput(true), warmWait)
      return
    }
    clearTimeout(noticeTimer)
    noticeTimer = undefined
    // The selection can run ahead of the audio during a network wait.
    // Never offer to clear a setting on the outgoing voice.
    const output = player.output
    const settings = output.bands
    const name = presets[output.preset] ?? 'Bypass'
    const changes = !settings ? '' : !settings.enabled ? 'Multiband off'
      : edited(settings, output.preset) ? 'Multiband edited' : ''
    const solo = settings?.enabled && settings.solo
      ? 'Solo ' + settings.widths.flatMap((_, i) => settings.solo & (1 << i) ? [i + 1] : []).join(', ') : ''
    const sourceName = (key: string) => sources[key as keyof typeof sources]
    let message = player.error
    if (waiting) {
      const sameSource = player.sounding && player.source === output.source
      message = 'Loading ' + (sameSource ? presets[player.render] ?? 'Bypass' : sourceName(player.source)) + '…'
      if (player.sounding) {
        message += ' Playing ' + [sourceName(output.source), name, changes, solo].filter(Boolean).join(' · ')
      }
    }
    for (const { demo, info, state, reset, status } of indicators) {
      let label = changes, action = solo
      if (demo === multiband) {
        label = settings ? name : ''
        action = settings ? '' : 'Bypass'
      }
      if (waiting) label = action = ''
      if (state.textContent !== label) state.textContent = label
      if (reset.textContent !== action) {
        reset.textContent = action
        reset.setAttribute('aria-label', action === 'Bypass' ? 'Turn off Bypass' : 'Clear ' + action)
        reset.hidden = !action
      }
      if (status.textContent !== message) status.textContent = message
      info.classList.toggle('sr-only', !(message || label || action))
    }
  }

  function sync() {
    const pending = player.playing && !player.sounding
    for (const demo of demos) {
      const play = demo.querySelector<HTMLButtonElement>('.play')!
      const name = demo.getAttribute('aria-label')!.toLowerCase()
      play.setAttribute('aria-label', (pending ? 'Cancel playback of ' : player.playing ? 'Pause ' : 'Play ') + name)
      play.classList.toggle('pending', pending)
      play.classList.toggle('playing', player.playing)
      play.classList.toggle('waiting', player.waiting)
      demo.setAttribute('aria-busy', String(player.loading))
      demo.querySelector<HTMLSelectElement>('.source')!.value = player.source
    }
    reflectOutput()
    buttons[player.preset].checked = true
    preset.value = player.bypass ? 'dry' : String(player.preset)
    bypass.setAttribute('aria-pressed', String(player.bypass))
    if (drawn !== player.source) {
      drawn = player.source
      waveform(wave, waveWidth, waveHeight, drawn)
    }
    refresh = true
    schedule()
  }

  function selectOutput(control: HTMLInputElement | HTMLSelectElement) {
    const { value } = control
    // Returning in the scope picker releases Bypass. A preset button always recalls its settings.
    const resume = control === preset && player.bypass && value === String(player.preset)
    player.bypass = value === 'dry'
    if (!player.bypass && !resume) {
      player.preset = Number(value)
      bands.loadPreset(player.preset)
    }
    player.sync()
  }
  buttons.forEach(button => button.addEventListener('click', () => {
    owner = comparison
    selectOutput(button)
  }))
  preset.addEventListener('change', () => {
    owner = vectorscope
    selectOutput(preset)
  })
  bypass.addEventListener('click', () => {
    owner = comparison
    player.bypass = !player.bypass
    player.sync()
  })
  seek.addEventListener('input', () => player.seek(seek.valueAsNumber))

  for (const demo of demos) {
    const row = demo.closest('details')!
    demo.querySelector('.play')!.addEventListener('click', () => {
      owner = demo
      void player.toggle()
    })
    demo.querySelector('.source')!.addEventListener('change', e => {
      owner = demo
      void player.load((e.target as HTMLSelectElement).value)
    })
    row.addEventListener('toggle', () => {
      if (!row.open && owner === demo) player.pause()
    })
    demo.hidden = !supportsAudio && demo.dataset.demo !== 'bands'
    if (!supportsAudio) demo.querySelector<HTMLElement>('.transport')?.setAttribute('hidden', '')
  }

  scope.hidden = !supportsAudio
  features.classList.add('demos-ready')
  const sizes = new ResizeObserver(entries => {
    for (const { target, contentRect } of entries) {
      const w = Math.round(contentRect.width), h = Math.round(contentRect.height)
      if (!w || !h) continue
      if (target === plot) bands.resize(w, h)
      if (target === scope) screen.resize(w)
      if (target === wave) {
        waveWidth = w
        waveHeight = h
        waveform(wave, w, h, player.source)
      }
    }
    refresh = true
    schedule()
  })
  const visibility = new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (entry.isIntersecting) visible.add(entry.target)
      else visible.delete(entry.target)
    }
    refresh = true
    schedule()
  })
  for (const canvas of [plot, scope, wave]) {
    sizes.observe(canvas)
    visibility.observe(canvas)
  }
  function stop() {
    bands.cancel()
    player.pause()
  }
  window.addEventListener('pagehide', stop)
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) stop()
    else player.refresh()
  })
  if (supportsAudio) void player.load()
}
