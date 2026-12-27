import './demo.css'
import { duration, loopStart } from './catalog.ts'
import { editor } from './editor.ts'
import { fit } from './graphics.ts'
import { Player } from './player.ts'
import { scopeDisplay } from './scope.ts'

function waveform(canvas: HTMLCanvasElement, width: number, height: number, buffer?: AudioBuffer) {
  const g = fit(canvas, width, height)
  if (!g) return
  g.clearRect(0, 0, width, height)
  if (!buffer) return
  const data = buffer.getChannelData(0)
  const origin = loopStart(-1, buffer.duration) * buffer.sampleRate
  const stride = 3
  const step = duration * buffer.sampleRate * stride / width
  g.fillStyle = '#7191a8'
  for (let i = 0; i < width / stride; i++) {
    let a = 0
    const start = Math.floor(origin + i * step)
    for (let j = start; j < start + step; j++) a = Math.max(a, Math.abs(data[j]))
    const bar = Math.max(2, height * Math.min(1, a * 1.55))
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
  const supportsAudio = 'AudioContext' in window && 'OfflineAudioContext' in window
  const [multiband, vectorscope, comparison] = demos
  const bands = editor(multiband, schedule, () => {
    // A live edit owns the output even if playback began in the preset row.
    if (player.playing && player.mode !== 'bands') {
      owner = multiband
      player.mode = 'bands'
      player.sync()
    } else player.updateBands()
  })
  const screen = scopeDisplay(scope)
  const player = new Player(bands.settings, sync)
  const visible = new Set<Element>()
  let frame = 0, previous = 0, refresh = true
  let owner: HTMLElement | undefined
  let waveWidth = 0, waveHeight = 0
  let drawn: AudioBuffer | undefined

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
    if (moving || (player.playing && player.buffer)) schedule()
  }

  function sync() {
    for (const demo of demos) {
      const play = demo.querySelector<HTMLButtonElement>('.play')!
      const name = demo.getAttribute('aria-label')!.toLowerCase()
      const active = player.playing && (demo === vectorscope || (demo === multiband) === (player.mode === 'bands'))
      play.setAttribute('aria-label', (active ? 'Pause ' : 'Play ') + name)
      play.classList.toggle('playing', active)
      demo.setAttribute('aria-busy', String(player.loading))
      demo.querySelector<HTMLSelectElement>('.source')!.value = player.source
      demo.querySelector('[role=status]')!.textContent = player.error
    }
    buttons[player.preset].checked = true
    preset.value = player.mode === 'bands' ? 'bands' : player.bypass ? 'dry' : String(player.preset)
    bypass.setAttribute('aria-pressed', String(player.mode === 'presets' && player.bypass))
    if (drawn !== player.buffer) {
      drawn = player.buffer
      waveform(wave, waveWidth, waveHeight, drawn)
    }
    refresh = true
    schedule()
  }

  function selectOutput(value: string) {
    player.mode = value === 'bands' ? 'bands' : 'presets'
    player.bypass = value === 'dry'
    if (player.mode === 'presets' && !player.bypass) player.preset = Number(value)
    player.sync()
  }
  buttons.forEach(button => button.addEventListener('click', () => {
    owner = comparison
    selectOutput(button.value)
  }))
  preset.addEventListener('change', () => {
    owner = vectorscope
    selectOutput(preset.value)
  })
  bypass.addEventListener('click', () => {
    owner = comparison
    selectOutput(player.mode === 'presets' && player.bypass ? String(player.preset) : 'dry')
  })
  seek.addEventListener('input', () => player.seek(seek.valueAsNumber))

  for (const demo of demos) {
    const row = demo.closest('details')!
    const status = document.createElement('span')
    status.setAttribute('role', 'status')
    demo.append(status)
    const mode = () => demo === vectorscope ? player.mode : demo === multiband ? 'bands' : 'presets'
    demo.querySelector('.play')!.addEventListener('click', () => {
      owner = demo
      void player.toggle(mode())
    })
    demo.querySelector('.source')!.addEventListener('change', e => {
      owner = demo
      player.mode = mode()
      void player.load((e.target as HTMLSelectElement).value)
    })
    row.addEventListener('toggle', () => {
      if (!row.open && owner === demo) player.pause()
    })
    demo.hidden = !supportsAudio && demo.dataset.demo !== 'bands'
    if (!supportsAudio) demo.querySelector<HTMLElement>('.transport')?.setAttribute('hidden', '')
  }

  scope.hidden = !supportsAudio
  const sizes = new ResizeObserver(entries => {
    for (const { target, contentRect } of entries) {
      const w = Math.round(contentRect.width), h = Math.round(contentRect.height)
      if (!w || !h) continue
      if (target === plot) bands.resize(w, h)
      if (target === scope) screen.resize(w)
      if (target === wave) {
        waveWidth = w
        waveHeight = h
        waveform(wave, w, h, player.buffer)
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
    else schedule()
  })
  if (supportsAudio) void player.load()
}
