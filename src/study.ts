import { clamp, type Point } from './geometry.ts'

// A fixed, silent example. All levels use the same samples and scale.
// Positive Mid points up in screen coordinates, left-only leans left.
export function project(left: number, right: number, width: number): Point {
  const side = (right - left) * Math.SQRT1_2
  const mid = (left + right) * Math.SQRT1_2
  return [side * clamp(width, 0, 200) / 100, -mid]
}

// A shared tone, two slightly detuned voices and one slow envelope.
// Synthesize the pair once. There is no audio output or live input.
export function example(count = 4608): Point[] {
  return Array.from({ length: count }, (_, i) => {
    const t = 0.0532 * i
    const center = 0.56 * Math.sin(t) + 0.17 * Math.sin(2.9525 * t) + 0.14 * Math.sin(0.52 * t)
    const a = 0.29 * Math.cos(1.0585 * t) + 0.15 * Math.sin(4.89 * t) + 0.15 * Math.cos(0.276 * t)
    const b = 0.28 * Math.cos(0.9415 * t) + 0.14 * Math.sin(3.11 * t) + 0.073 * Math.sin(1.15 * t)
    const difference = 0.29 * (b - a) + 0.212 * Math.cos(1.001 * t)
    const envelope = 0.52 * (1 + 0.18 * Math.sin(0.146 * t) * Math.sin(0.34 * t + 1))
    const left = envelope * (center + a - difference)
    const right = envelope * (center + b + difference)
    return project(left, right, 100)
  })
}

export function describeWidth(value: number) {
  if (value === 0) return '0%, mono. The trace is a vertical line.'
  if (value === 100) return '100%, original stereo width.'
  if (value === 200) return '200%, double the original Side level.'
  return `${value}%, ${value < 100 ? 'narrower' : 'wider'} than the original stereo image.`
}

export function bindStudy(controls: HTMLElement, onChange: (value: number) => void) {
  const range = controls.querySelector('input')!
  const readout = controls.querySelector('output')!
  const reset = controls.querySelector('button')!

  function update() {
    const width = range.valueAsNumber
    range.setAttribute('aria-valuetext', describeWidth(width))
    range.style.setProperty('--level', `${width / 2}%`)
    readout.value = `${width}%`
    onChange(width)
  }

  range.addEventListener('input', update)
  reset.addEventListener('click', () => {
    range.value = '100'
    update()
  })
  update()
}
