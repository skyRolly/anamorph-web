import type { Page } from '@playwright/test'

// Listen to the actual post-fader output. A button changing to "Pause" is
// insufficient to prove that the browser clock advanced or that sound arrived.
export type Start = { when: number, offset: number, loop: boolean, from: number, to: number, length: number }
type Monitor = { starts: Start[], ramps: number, peak: number, time: number, state: string }

export async function listen(page: Page) {
  await page.addInitScript(() => {
    const starts: Start[] = []
    let ramps = 0
    for (const key of ['setTargetAtTime', 'exponentialRampToValueAtTime'] as const) {
      Reflect.set(AudioParam.prototype, key, new Proxy(AudioParam.prototype[key], {
        apply(fn, param, args) {
          ramps++
          return Reflect.apply(fn, param, args)
        },
      }))
    }
    let tap: AnalyserNode | undefined
    AudioNode.prototype.connect = new Proxy(AudioNode.prototype.connect, {
      apply(fn, node, args) {
        const result = Reflect.apply(fn, node, args)
        if (node.context instanceof AudioContext && args[0] instanceof AudioDestinationNode) {
          tap = node.context.createAnalyser()
          Reflect.apply(fn, node, [tap])
        }
        return result
      },
    })
    AudioBufferSourceNode.prototype.start = new Proxy(AudioBufferSourceNode.prototype.start, {
      apply(fn, source, args) {
        if (!(source.context instanceof AudioContext)) return Reflect.apply(fn, source, args)
        const [when, offset] = args
        starts.push({ when, offset, loop: source.loop, from: source.loopStart, to: source.loopEnd, length: source.buffer.duration })
        return Reflect.apply(fn, source, args)
      },
    })
    Object.defineProperty(window, 'audioProbe', {
      get() {
        const samples = new Float32Array(2048)
        tap?.getFloatTimeDomainData(samples)
        return { starts, ramps, peak: Math.max(...samples), time: tap?.context.currentTime, state: tap?.context.state }
      },
    })
  })
  return () => page.evaluate(() => Reflect.get(window, 'audioProbe') as Monitor)
}
