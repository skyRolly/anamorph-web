import { expect, test, type Page } from '@playwright/test'
import { duration, loopStart, presets, sources } from '../src/demo/catalog.ts'
import { settle } from './browser.ts'

async function reveal(page: Page, demo: 'bands' | 'scope' | 'compare' | 'all' = 'all') {
  await page.goto('./#features')
  const row = demo === 'all' ? '#expand' : 'details:has([data-demo=' + demo + ']) summary'
  await page.locator(row).click()
  await expect(page.locator('[data-demo][aria-busy=false]')).toHaveCount(3, { timeout: 12_000 })
  await expect(page.locator('.panel[style*="overflow: clip"]')).toHaveCount(0)
}

async function position(page: Page) {
  const plot = page.locator('.plot')
  await plot.evaluate(el => el.scrollIntoView({ block: 'center' }))
  await settle(page)
  const box = (await plot.boundingBox())!
  expect(box.width).toBeCloseTo(904, 2)
  expect(box.height).toBeCloseTo(144, 2)
  return {
    move: (x: number, y: number) => page.mouse.move(box.x + x, box.y + y),
    click: (x: number, y: number) => page.mouse.click(box.x + x, box.y + y),
    double: (x: number, y: number) => page.mouse.dblclick(box.x + x, box.y + y),
  }
}

test('the browser reproduces native split, solo, width, delete and insert gestures', async ({ page }) => {
  await reveal(page, 'bands')
  const { move, click, double } = await position(page)
  const split = page.locator('.control.split')
  const widths = page.locator('.control.width')
  const solo = page.locator('.control.solo')
  await move(418, 68)
  await page.mouse.down()
  await move(493, 68)
  const value = async (i: number) => Number(await split.nth(i).getAttribute('aria-valuenow'))
  expect(await value(1)).toBeCloseTo(1353.59, 1)
  await move(855, 68)
  expect(await value(1)).toBeCloseTo(11407.5, 1)
  expect(await value(2)).toBeCloseTo(15122, 1)
  await move(418, 68)
  await page.mouse.up()
  expect(await value(1)).toBe(800)
  expect(await value(2)).toBe(3000)

  await click(325, 10)
  await expect(solo.nth(1)).toHaveAttribute('aria-pressed', 'true')
  await move(510, 10)
  await page.mouse.down()
  await move(550, 10)
  await expect(solo.nth(1)).toHaveAttribute('aria-pressed', 'false')
  await expect(solo.nth(2)).toHaveAttribute('aria-pressed', 'true')
  expect(await value(1)).toBeCloseTo(1046.92, 1)
  expect(await value(2)).toBeCloseTo(3856.86, 1)
  await page.mouse.up()
  await expect(solo.nth(1)).toHaveAttribute('aria-pressed', 'true')
  await expect(solo.nth(2)).toHaveAttribute('aria-pressed', 'false')
  await move(510, 65)
  await page.mouse.down()
  await move(510, 59)
  await expect(widths.nth(2)).toHaveAttribute('aria-valuenow', '100')
  await move(510, 41)
  await page.mouse.up()
  await expect(widths.nth(2)).toHaveAttribute('aria-valuenow', '145')

  await click(244, 114)
  await expect(split).toHaveCount(2)
  await expect(page.locator('.solo[aria-pressed=true]')).toHaveCount(0)
  await click(295, 40)
  expect(await value(0)).toBeCloseTo(284.38, 1)
  await expect(widths.nth(1)).toHaveAttribute('aria-valuenow', '90')
  const input = page.getByRole('textbox', { name: 'Split frequency' })
  await double(458, 129)
  await expect(input).toHaveValue('1.05k')
  await input.fill('1.25 kHz')
  await input.press('Escape')
  expect(await value(1)).toBeCloseTo(1046.92, 1)
  await split.nth(1).press('Enter')
  await input.fill('1.25')
  await input.press('Enter')
  await expect(split.nth(1)).toBeFocused()
  expect(await value(1)).toBe(1250)
  await split.nth(1).press('Enter')
  await input.fill('2k')
  await input.press('Tab')
  expect(await value(1)).toBe(2000)
})

test('hold restores solos, Alt solos exclusively, wheel stays latched, drop and cancel differ', async ({ page }) => {
  await reveal(page, 'bands')
  const { move, click, double } = await position(page)
  const first = page.locator('.control.split').first()
  const solos = page.locator('.solo[aria-pressed=true]')
  await click(116, 10)
  await click(325, 10)
  await expect(solos).toHaveCount(2)
  await move(510, 10)
  await page.mouse.down()
  await expect(solos).toHaveCount(1)
  await expect(solos).toHaveAccessibleName('Solo band 3')
  await page.mouse.up()
  await expect(solos).toHaveCount(2)
  await page.keyboard.down('Alt')
  await click(510, 10)
  await expect(solos).toHaveCount(1)
  await expect(solos).toHaveAccessibleName('Solo band 3')
  await click(510, 10)
  await page.keyboard.up('Alt')
  await expect(solos).toHaveCount(0)

  await move(232, 30)
  await page.mouse.wheel(0, -512)
  await expect(first).not.toHaveAttribute('aria-valuenow', '180')
  const intermediate = Number(await first.getAttribute('aria-valuenow'))
  await page.mouse.wheel(512, 0)
  await expect.poll(async () => Number(await first.getAttribute('aria-valuenow'))).toBeGreaterThan(intermediate)
  await double(288, 30)
  await expect(first).toHaveAttribute('aria-valuenow', '180')
  await move(100, 29)
  await page.mouse.wheel(0, -512)
  await expect(page.locator('.width').first()).toHaveAttribute('aria-valuenow', '120')
  await page.keyboard.down('Alt')
  await click(100, 57)
  await page.keyboard.up('Alt')
  await expect(page.locator('.width').first()).toHaveAttribute('aria-valuenow', '100')

  for (const cancel of [true, false]) {
    await move(418, 36)
    await page.mouse.down()
    await move(418, -70)
    if (cancel) await page.evaluate(() => dispatchEvent(new Event('blur')))
    await page.mouse.up()
    await expect(page.locator('.split')).toHaveCount(cancel ? 3 : 2)
  }
  await move(330, 36)
  await page.mouse.down()
  await move(418, 36)
  await page.mouse.up()
  await expect(page.locator('.split')).toHaveCount(3)
  await expect(page.locator('.split').nth(1)).toHaveAttribute('aria-valuenow', /^79\d/)
})

test('keyboard editing, single-band operation, bypass and focus survive topology changes', async ({ page }) => {
  await reveal(page, 'bands')
  const width = page.getByRole('slider', { name: 'Band 1 width' })
  const power = page.getByRole('switch', { name: 'Multiband' })
  await power.press('Space')
  await expect(power).not.toBeChecked()
  await power.press('Enter')
  await expect(power).toBeChecked()
  await width.press('Shift+ArrowUp')
  await expect(width).toHaveAttribute('aria-valuetext', '100%')
  await width.press('End')
  await expect(width).toHaveAttribute('aria-valuetext', '200%')
  await width.press('0')
  for (let i = 3; i > 0; i--) await page.getByRole('slider', { name: 'Split ' + i + ' frequency' }).press('Delete')
  await expect(page.locator('.split, .remove')).toHaveCount(0)
  await expect(width).toBeFocused()
  await page.getByRole('button', { name: 'Add split in band 1' }).press('Enter')
  const split = page.getByRole('slider', { name: 'Split 1 frequency' })
  await expect(split).toBeFocused()
  await expect(split).toHaveAttribute('aria-valuenow', '1000')
  await split.press('ArrowRight')
  await expect(split).not.toHaveAttribute('aria-valuenow', '1000')
  await split.press('0')
  await expect(split).toHaveAttribute('aria-valuenow', '180')
})
// Listen to the actual post-fader output. A button changing to "Pause" is
// insufficient to prove that the browser clock advanced or that sound arrived.
type Start = { when: number, offset: number, loop: boolean, from: number, to: number, length: number }
type Monitor = { starts: Start[], peak: number, time: number, state: string }

async function listen(page: Page) {
  await page.addInitScript(() => {
    const starts: Start[] = []
    let tap: AnalyserNode | undefined
    AudioNode.prototype.connect = new Proxy(AudioNode.prototype.connect, {
      apply(fn, node, args) {
        const result = Reflect.apply(fn, node, args)
        if (args[0] instanceof AudioDestinationNode) {
          tap = node.context.createAnalyser()
          Reflect.apply(fn, node, [tap])
        }
        return result
      },
    })
    AudioBufferSourceNode.prototype.start = new Proxy(AudioBufferSourceNode.prototype.start, {
      apply(fn, source, args) {
        const [when, offset] = args
        starts.push({ when, offset, loop: source.loop, from: source.loopStart, to: source.loopEnd, length: source.buffer.duration })
        return Reflect.apply(fn, source, args)
      },
    })
    Object.defineProperty(window, 'audioProbe', {
      get() {
        const samples = new Float32Array(2048)
        tap?.getFloatTimeDomainData(samples)
        return { starts, peak: Math.max(...samples), time: tap?.context.currentTime, state: tap?.context.state }
      },
    })
  })
  return () => page.evaluate(() => Reflect.get(window, 'audioProbe') as Monitor)
}

test('all ten choices change the real loop in time, including seek, dry A/B, pause and resume', async ({ page }) => {
  const probe = await listen(page)
  await reveal(page, 'compare')
  const play = page.locator('[data-demo=compare] .play')
  const seek = page.getByRole('slider', { name: 'Playback position' })
  expect((await probe()).starts).toHaveLength(0)
  await seek.press('End')
  await seek.press('Home')
  await seek.press('PageUp')
  const position = Number(await seek.inputValue())
  expect(position).toBeGreaterThan(0)
  await play.click()
  await expect.poll(async () => (await probe()).peak, { timeout: 10000 }).toBeGreaterThan(.005)
  await expect.poll(async () => Number(await seek.inputValue())).toBeGreaterThan(position)
  const [first] = (await probe()).starts
  expect(first.offset - first.from).toBeCloseTo(position)
  for (const [i, name] of presets.entries()) {
    await page.getByRole('radio', { name, exact: true }).check()
    const start = (await probe()).starts.at(-1)!
    expect(start.loop).toBe(true)
    expect(start.from).toBeCloseTo(loopStart(i, start.length), 4)
    expect(start.to - start.from).toBeCloseTo(duration, 4)
    expect(start.offset - start.from).toBeCloseTo((position + start.when - first.when) % duration, 1)
  }
  await page.locator('.bypass').click()
  await expect(page.locator('.bypass')).toHaveAttribute('aria-pressed', 'true')
  expect((await probe()).starts.at(-1)!.from).toBeCloseTo(loopStart(-1, first.length), 4)
  await play.click()
  await expect.poll(async () => (await probe()).state).toBe('suspended')
  const paused = Number(await seek.inputValue())
  await play.click()
  const restarted = (await probe()).starts.at(-1)!
  expect(restarted.offset - restarted.from).toBeCloseTo(paused, 1)
  await expect.poll(async () => (await probe()).time).toBeGreaterThan(restarted.when + .05)
  await page.locator('details:has([data-demo=compare]) summary').click()
  await expect.poll(async () => (await probe()).state).toBe('suspended')
})

test('live audio drives the spectrum and vectorscope, with a single shared transport', async ({ page }) => {
  const probe = await listen(page)
  await reveal(page)
  const errors: string[] = []
  page.on('pageerror', e => errors.push(e.message))
  for (const [name, canvas] of [['bands', '.plot canvas'], ['scope', '.scope']]) {
    const demo = page.locator('[data-demo=' + name + ']')
    if (name === 'scope') await page.locator('.scope-preset').selectOption({ label: 'Wide Master' })
    const view = page.locator(canvas)
    await view.evaluate(el => el.scrollIntoView({ block: 'center' }))
    await settle(page)
    const pixels = () => view.evaluate((c: HTMLCanvasElement) => c.toDataURL())
    const resting = await pixels()
    await demo.locator('.play').click()
    await expect.poll(async () => (await probe()).peak, { timeout: 10_000 }).toBeGreaterThan(.005)
    await expect.poll(async () => (await pixels()) !== resting).toBe(true)
    const active = await pixels()
    await expect.poll(async () => (await pixels()) !== active).toBe(true)
    if (name === 'bands') {
      await page.locator('.solo').first().press('Enter')
      await page.locator('.power').click()
      await page.locator('.power').click()
      await page.locator('.split').first().press('Delete')
      expect((await probe()).starts).toHaveLength(2)
      await expect.poll(async () => (await probe()).peak).toBeGreaterThan(.001)
      await expect(page.locator('.scope-preset')).toHaveValue('bands')
      await demo.locator('.play').click()
    }
  }
  await expect(page.locator('[data-demo=bands] .play')).toHaveAccessibleName(/Play/)
  await expect(page.locator('[data-demo=compare] .play')).toHaveAccessibleName(/Pause/)
  await page.locator('.scope-preset').selectOption({ label: 'Super Wide' })
  await expect(page.getByRole('radio', { name: 'Super Wide' })).toBeChecked()
  await page.locator('.bypass').click()
  await expect(page.locator('.scope-preset')).toHaveValue('dry')
  await page.locator('.width').first().press('ArrowUp')
  await expect(page.locator('.scope-preset')).toHaveValue('bands')
  await expect(page.locator('[data-demo=bands] .play')).toHaveAccessibleName(/Pause/)
  await page.locator('[data-demo=scope] .play').click()
  expect(errors).toEqual([])
})

test('all eight sources decode in stereo with 11 non-silent, aligned loops', async ({ page }) => {
  test.setTimeout(90_000)
  await page.addInitScript(() => {
    const decode = OfflineAudioContext.prototype.decodeAudioData
    OfflineAudioContext.prototype.decodeAudioData = new Proxy(decode, {
      apply(fn, ctx, args) {
        return Reflect.apply(fn, ctx, args).then((buffer: AudioBuffer) => {
          Reflect.set(window, 'decodedBank', buffer)
          return buffer
        })
      },
    })
  })
  await reveal(page, 'compare')
  const source = page.locator('[data-demo=compare] .source')
  await expect(source.locator('option')).toHaveText(Object.values(sources))
  for (const key of Object.keys(sources)) {
    await source.selectOption(key)
    await expect(page.locator('[data-demo=compare]')).toHaveAttribute('aria-busy', 'false', { timeout: 15_000 })
    await expect(page.locator('[data-demo=compare] [role=status]')).toHaveText('')
    await expect(page.locator('[data-demo=bands] .source')).toHaveValue(key)
    const result = await page.evaluate(() => {
      const buffer = Reflect.get(window, 'decodedBank') as AudioBuffer
      const left = buffer.getChannelData(0), right = buffer.getChannelData(1)
      const n = Math.round(buffer.sampleRate * 9.6)
      const start = Math.round(.12 * buffer.sampleRate) + (buffer.duration > 108.25 ? 1105 : 0)
      const step = Math.round(9.84 * buffer.sampleRate)
      const slots = []
      for (let k = 0; k <= 10; k++) {
        let energy = 0, delta = 0
        for (let j = 0; j < n; j += 13) {
          const i = start + step * k + j
          energy += left[i] ** 2 + right[i] ** 2
          delta += (left[i] - left[start + j]) ** 2 + (right[i] - right[start + j]) ** 2
        }
        slots.push({ energy, delta: delta / energy })
      }
      return { channels: buffer.numberOfChannels, length: buffer.duration, slots }
    })
    expect(result.channels).toBe(2)
    expect(result.length).toBeGreaterThanOrEqual(108.239)
    expect(result.length).toBeLessThan(108.3)
    for (const { energy } of result.slots) expect(energy, key).toBeGreaterThan(1)
    // The actual Default preset is a unity transfer. Super Wide must differ.
    expect(result.slots[1].delta, key).toBeLessThan(.002)
    expect(result.slots[10].delta, key).toBeGreaterThan(.01)
  }
})

test('a failed download is retryable and a late response cannot replace a later selection', async ({ page }) => {
  let fail = true
  await page.route('**/assets/mix-*.mp3', route => {
    if (!fail) return route.continue()
    fail = false
    return route.fulfill({ status: 503, body: '' })
  })
  await reveal(page, 'compare')
  const demo = page.locator('[data-demo=compare]')
  await expect(demo.getByRole('status')).toHaveText(/retry/)
  await demo.locator('.play').click()
  await expect(demo).toHaveAttribute('aria-busy', 'false')
  await expect(demo.getByRole('status')).toBeEmpty()
  await expect(demo.locator('.play')).toHaveAccessibleName(/Pause/)
  const source = demo.locator('.source')
  await source.selectOption('drums')
  await source.selectOption('bass')
  await expect(demo).toHaveAttribute('aria-busy', 'false')
  await expect(source).toHaveValue('bass')
  await expect(demo.getByRole('status')).toBeEmpty()
  await demo.locator('.play').click()
})
// Use the production signal graph with an offline destination and a left-only
// impulse. At 100% in every band, M and S must recombine without leakage.
test('all-pass compensation preserves stereo isolation and energy at unity width', async ({ page }) => {
  await page.addInitScript(() => {
    window.AudioContext = new Proxy(AudioContext, {
      construct() {
        const ctx = new OfflineAudioContext(2, 16384, 48000)
        ctx.resume = async () => {}
        Reflect.set(window, 'renderTest', ctx)
        return ctx
      },
    })
    OfflineAudioContext.prototype.decodeAudioData = async function () {
      const buffer = this.createBuffer(2, 5195520, 48000)
      // Dry audio starts 120 ms into the bank. Wait another 2048 samples
      // for the transport's 16 ms fade-in to finish before the impulse.
      buffer.getChannelData(0)[5760 + 2048] = .5
      return buffer
    }
  })
  await reveal(page, 'bands')
  for (const band of await page.locator('.width').all()) await band.press('0')
  await page.locator('[data-demo=bands] .play').click()
  const energy = await page.evaluate(async () => {
    const ctx = Reflect.get(window, 'renderTest') as OfflineAudioContext
    const audio = await ctx.startRendering()
    return [0, 1].map(i => audio.getChannelData(i).reduce((a, x) => a + x * x, 0))
  })
  expect(energy[0]).toBeCloseTo(.25, 4)
  expect(energy[1]).toBeLessThan(1e-7)
})
