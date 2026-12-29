import { expect, test, type Page } from '@playwright/test'
import { xAt } from '../src/demo/bands.ts'
import { duration, initialPreset, loopStart, presets, sources, stride } from '../src/demo/catalog.ts'
import { listen, type Start } from './audio.ts'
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
  await double(458, 129)
  await input.fill('1.20 kHz')
  await input.press('Enter')
  expect(await value(1)).toBe(1200)
  await expect(page.locator('.plot .control:focus-visible')).toHaveCount(0)
  await split.nth(1).press('Enter')
  await input.fill('1.25')
  await input.press('Enter')
  await expect(split.nth(1)).toBeFocused()
  await expect(split.nth(1)).toHaveCSS('outline-style', 'solid')
  expect(await value(1)).toBe(1250)
  await split.nth(1).press('Enter')
  await input.fill('2k')
  await input.press('Tab')
  expect(await value(1)).toBe(2000)
})

test('the split halo wraps around the pin without a hard edge on hover or drag', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await reveal(page, 'bands')
  const { move } = await position(page)
  const halo = async (min: number) => {
    await settle(page)
    const [above, below] = await page.locator('.plot canvas').evaluate((canvas: HTMLCanvasElement) => {
      // Sample green at 3–4 px either side of the line, across the y=20 join.
      const split = canvas.parentElement!.querySelectorAll<HTMLElement>('.split')[1]
      const x = Math.floor(parseFloat(split.style.left))
      const data = canvas.getContext('2d')!.getImageData(x - 4, 19, 9, 2).data
      return [0, 9].map(row => [0, 1, 7, 8].reduce((v, dx) => v + data[(row + dx) * 4 + 1] / 4, 0))
    })
    expect(below).toBeGreaterThan(min)
    expect(Math.abs(above - below)).toBeLessThan(12)
  }
  await move(418, 68)
  await halo(85)
  await page.mouse.down()
  await move(493, 68)
  await halo(130)
  await page.mouse.up()
})

// Playwright supplies DOM deltas independently of the host's scroll preference.
async function wheelInversion(page: Page, inverted?: boolean) {
  await page.evaluate(value => {
    Object.defineProperty(WheelEvent.prototype, 'webkitDirectionInvertedFromDevice', { configurable: true, value })
  }, inverted)
}

test('Mac wheel direction follows each event for width, splits and held bands', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'platform', { value: 'MacIntel' })
    Object.defineProperty(navigator, 'maxTouchPoints', { value: 0 })
  })
  await reveal(page, 'bands')
  const { move } = await position(page)
  const width = page.locator('.width').first()
  const splits = page.locator('.split')
  const hz = async (i: number) => Number(await splits.nth(i).getAttribute('aria-valuenow'))

  await move(100, 30)
  await wheelInversion(page) // No inversion flag on Chromium or Firefox.
  await page.mouse.wheel(0, 512)
  await expect(width).toHaveAttribute('aria-valuenow', '120')
  await wheelInversion(page, false)
  await page.mouse.wheel(0, 512)
  await expect(width).toHaveAttribute('aria-valuenow', '90')

  await move(232, 36)
  await wheelInversion(page, true)
  await page.mouse.wheel(-512, 0)
  await expect.poll(() => hz(0)).toBeGreaterThan(180)
  await page.mouse.wheel(512, 0)
  await expect.poll(() => hz(0)).toBe(180)

  await move(325, 10)
  await page.mouse.down()
  await page.mouse.wheel(0, 512)
  await expect.poll(() => hz(1)).toBeGreaterThan(800)
  expect(await hz(0)).toBeGreaterThan(180)
  await wheelInversion(page, false)
  await page.mouse.wheel(0, 512)
  await expect.poll(() => hz(1)).toBe(800)
  expect(await hz(0)).toBe(180)
  await page.mouse.up()
})

test('hold restores solos, Alt solos exclusively, wheel stays latched, drop and cancel differ', async ({ page }) => {
  await reveal(page, 'bands')
  await wheelInversion(page, false)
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
  await click(116, 10)
  await expect(solos).toHaveCount(0)
  await page.keyboard.up('Alt')
  await click(116, 10)
  await click(325, 10)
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

test('Multiband labels resist selection while Tab and native frequency editing still work', async ({ page }) => {
  await reveal(page, 'bands')
  await page.locator('.module-head').dblclick({ position: { x: 30, y: 10 } })
  expect(await page.evaluate(() => getSelection()?.toString())).toBe('')
  const power = page.getByRole('switch', { name: 'Multiband' })
  await expect(power).toHaveCSS('user-select', 'none')
  await power.press('Tab')
  await expect(page.locator('.width').first()).toBeFocused()
  await page.keyboard.press('Shift+Tab')
  await expect(power).toBeFocused()
  await expect(power).toHaveCSS('outline-style', 'solid')

  const split = page.locator('.split').nth(1)
  await split.press('Enter')
  const input = page.getByRole('textbox', { name: 'Split frequency' })
  await input.press('End')
  await input.dblclick()
  await expect(input).toHaveJSProperty('selectionStart', 0)
  await expect(input).toHaveJSProperty('selectionEnd', 3)
  await input.press('End')
  await input.press('Shift+ArrowLeft')
  await page.keyboard.type('5')
  await input.press('Enter')
  await expect(split).toHaveAttribute('aria-valuenow', '805')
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

test.describe('Demo audio session', () => {
  test.use({ hasTouch: true, viewport: { width: 390, height: 844 } })

  test('Play requests media playback before opening the device and Pause releases it', async ({ page }) => {
    const probe = await listen(page)
    await page.addInitScript(() => {
      const session = { type: 'auto' }
      Object.defineProperty(navigator, 'audioSession', { value: session })
      window.AudioContext = new Proxy(AudioContext, {
        construct(target, args) {
          Reflect.set(window, 'sessionAtOpen', session.type)
          return Reflect.construct(target, args)
        },
      })
    })
    await reveal(page)
    const type = () => page.evaluate(() => Reflect.get(navigator, 'audioSession').type)
    expect(await type()).toBe('auto')
    await page.locator('[data-demo=bands] .play').tap()
    expect(await page.evaluate(() => Reflect.get(window, 'sessionAtOpen'))).toBe('playback')
    await expect.poll(async () => (await probe()).peak).toBeGreaterThan(.005)
    await page.locator('[data-demo=scope] .play').tap()
    await expect.poll(type).toBe('auto')
    await page.locator('[data-demo=compare] .play').tap()
    expect(await type()).toBe('playback')
    await expect.poll(async () => (await probe()).state).toBe('running')
    await page.locator('[data-demo=compare] .play').tap()
    await expect.poll(type).toBe('auto')
  })

  test('a read-only session still allows normal Web Audio playback', async ({ page }) => {
    const probe = await listen(page)
    await page.addInitScript(() => {
      Object.defineProperty(navigator, 'audioSession', { value: Object.freeze({ type: 'auto' }) })
    })
    await reveal(page, 'compare')
    await page.locator('[data-demo=compare] .play').tap()
    await expect.poll(async () => (await probe()).peak).toBeGreaterThan(.005)
    await expect(page.locator('.play.playing')).toHaveCount(3)
  })
})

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
  const origin = first.when - position
  const expectAligned = (voice: Start) => {
    expect(voice.offset - voice.from).toBeCloseTo((voice.when - origin) % duration, 5)
  }
  for (const [i, name] of presets.entries()) {
    await page.getByRole('radio', { name, exact: true }).check()
    const start = (await probe()).starts.at(-1)!
    expect(start.loop).toBe(true)
    expect(start.from).toBeCloseTo(loopStart(i, start.length), 4)
    expect(start.to - start.from).toBeCloseTo(duration, 4)
    expectAligned(start)
  }
  const bypass = page.locator('.bypass')
  await bypass.click()
  await expect(bypass).toHaveAttribute('aria-pressed', 'true')
  await expect(bypass).toHaveCSS('color', 'rgb(255, 177, 169)')
  await expect(bypass).toHaveCSS('border-color', 'rgb(195, 108, 100)')
  await expect(bypass).toHaveCSS('background-color', 'rgb(58, 36, 33)')
  await page.mouse.move(5, 5)
  await expect(bypass).toHaveCSS('color', 'rgb(255, 162, 153)')
  await expect(bypass).toHaveCSS('border-color', 'rgb(173, 94, 87)')
  await expect(bypass).toHaveCSS('background-color', 'rgb(46, 28, 26)')
  await expect(bypass).toHaveCSS('background-image', 'none')
  await expect(bypass).toHaveCSS('box-shadow', 'none')
  const dry = (await probe()).starts.at(-1)!
  expect(dry.from).toBeCloseTo(loopStart(-1, first.length), 4)
  expectAligned(dry)
  await bypass.click()
  const wet = (await probe()).starts.at(-1)!
  expect(wet.from).toBeCloseTo(loopStart(presets.length - 1, first.length), 4)
  expectAligned(wet)
  await bypass.click()
  await play.click()
  await expect.poll(async () => (await probe()).state).toBe('suspended')
  const paused = Number(await seek.inputValue())
  await play.click()
  const restarted = (await probe()).starts.at(-1)!
  expect(restarted.from).toBeCloseTo(dry.from, 4)
  expect(restarted.offset - restarted.from).toBeCloseTo(paused, 1)
  await expect.poll(async () => (await probe()).time).toBeGreaterThan(restarted.when + .05)
  await page.locator('details:has([data-demo=compare]) summary').click()
  await expect.poll(async () => (await probe()).state).toBe('suspended')
})

test.describe('Touchscreen Bypass', () => {
  test.use({ hasTouch: true })
  for (const [width, height] of [[390, 844], [834, 1194]]) {
    test(`Bypass stays red after a tap and clears on the next tap at ${width} × ${height}`, async ({ page }) => {
      await page.setViewportSize({ width, height })
      await reveal(page, 'compare')
      const bypass = page.locator('.bypass')
      if (await page.evaluate(() => CSS.supports('-webkit-tap-highlight-color', 'transparent'))) {
        await expect(bypass).toHaveCSS('-webkit-tap-highlight-color', 'rgba(0, 0, 0, 0)')
      }
      await bypass.tap()
      await expect(bypass).toHaveAttribute('aria-pressed', 'true')
      await expect(bypass).toHaveCSS('color', 'rgb(255, 162, 153)')
      await expect(bypass).toHaveCSS('border-color', 'rgb(173, 94, 87)')
      await expect(bypass).toHaveCSS('background-color', 'rgb(46, 28, 26)')
      await bypass.tap()
      await expect(bypass).toHaveAttribute('aria-pressed', 'false')
      await expect(bypass).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)')
    })
  }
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
      await expect(page.locator('.scope-preset')).toHaveValue(String(initialPreset))
      await expect(page.locator('.play.playing')).toHaveCount(3)
      await demo.locator('.play').click()
      await expect(page.locator('.play.playing')).toHaveCount(0)
    }
  }
  await expect(page.locator('.play[aria-label^=Pause]')).toHaveCount(3)
  await page.locator('.scope-preset').selectOption({ label: 'Super Wide' })
  await expect(page.getByRole('radio', { name: 'Super Wide' })).toBeChecked()
  await page.locator('.bypass').click()
  await expect(page.locator('.scope-preset')).toHaveValue('dry')
  await page.locator('.width').first().press('ArrowUp')
  await expect(page.locator('.scope-preset')).toHaveValue('dry')
  await expect(page.getByRole('radio', { name: 'Super Wide' })).toBeChecked()
  await page.locator('.bypass').click()
  await expect(page.locator('.scope-preset option:checked')).toHaveText('Super Wide')
  await page.locator('[data-demo=bands] .play').click()
  await expect(page.locator('.play[aria-label^=Play]')).toHaveCount(3)
  expect(errors).toEqual([])
})

test('editing the shared band stage preserves each preset, bypass and transport position', async ({ page }) => {
  const read = await listen(page)
  await reveal(page)
  const selection = page.locator('.scope-preset')
  await expect(selection.locator('option')).toHaveText([...presets, 'Bypass'])
  await page.locator('[data-demo=compare] .play').click()
  await expect.poll(async () => (await read()).peak).toBeGreaterThan(.005)
  const split = page.locator('.split').nth(1)
  const { click, move } = await position(page)
  const initial = await read()
  await split.press('Enter')
  await page.locator('.frequency').fill('4k')
  await page.locator('.frequency').press('Escape')
  await click(418, 36)
  await click(510, 65)
  await move(418, 36)
  await page.mouse.down()
  await page.waitForTimeout(240)
  await page.mouse.up()
  await expect(split).toHaveAttribute('aria-valuenow', '800')
  const unedited = await read()
  expect(unedited.starts).toEqual(initial.starts)
  expect(unedited.ramps).toBe(initial.ramps)
  await move(116, 10)
  await page.mouse.down()
  await expect(page.locator('.solo').first()).toHaveAttribute('aria-pressed', 'true')
  const hold = await read()
  expect(hold.ramps).toBeGreaterThan(initial.ramps)
  await page.mouse.up()
  expect((await read()).ramps).toBeGreaterThan(hold.ramps)
  const width = page.locator('.width').first()
  for (const [i, name] of presets.entries()) {
    const count = (await read()).starts.length
    await selection.selectOption(String(i))
    const start = await read()
    expect(start.starts).toHaveLength(count + (name === 'Vocal Air' ? 2 : 1))
    if (name === 'Vocal Air') {
      const [reference, wet] = start.starts.slice(-2)
      expect(reference.from).toBeCloseTo(loopStart(-1, wet.length), 4)
      expect(reference.when).toBe(wet.when)
      expect(reference.offset - reference.from).toBeCloseTo(wet.offset - wet.from, 5)
    }
    await expect(split).toHaveAttribute('aria-valuenow', '800')
    await expect(width).toHaveAttribute('aria-valuenow', name === 'Wide Master' ? '90' : '100')
    await width.press('ArrowUp')
    await split.press('ArrowRight')
    await expect(page.getByRole('radio', { name, exact: true })).toBeChecked()
    await expect(selection).toHaveValue(String(i))
    await expect(page.locator('.play.playing[aria-label^=Pause]')).toHaveCount(3)
    const edited = await read()
    expect(edited.ramps).toBeGreaterThan(start.ramps)
    expect(edited.starts).toEqual(start.starts)
    const voice = edited.starts.at(-1)!
    expect(voice.from).toBeCloseTo(loopStart(i, voice.length), 4)
  }
  await page.locator('.bypass').click()
  const dry = await read()
  await split.press('Delete')
  await width.press('ArrowDown')
  await expect(selection).toHaveValue('dry')
  expect((await read()).starts).toEqual(dry.starts)
  await page.locator('.bypass').click()
  await expect(selection).toHaveValue('9')
  await expect(width).toHaveAttribute('aria-valuenow', '100')
  await expect(page.locator('.split')).toHaveCount(2)
  await page.locator('[data-demo=bands] .play').click()
  await expect(page.locator('.play[aria-label^=Play]')).toHaveCount(3)
  await page.locator('[data-demo=scope] .play').click()
  await expect(page.locator('.play.playing')).toHaveCount(3)
  await page.locator('[data-demo=compare] .play').click()
  await expect.poll(async () => (await read()).state).toBe('suspended')
})

test('a preset recall replaces the whole band state, while source changes and Bypass preserve edits', async ({ page }) => {
  await reveal(page)
  const selection = page.locator('.scope-preset')
  const radio = (name: string) => page.getByRole('radio', { name, exact: true })
  const power = page.locator('.power')
  const values = (control: string) => page.locator(control).evaluateAll(els =>
    els.map(el => Number(el.getAttribute('aria-valuenow'))))
  const edit = async () => {
    await page.locator('.split').last().press('Delete')
    await page.locator('.width').first().press('Home')
    await page.locator('.split').first().press('ArrowRight')
    await page.locator('.solo').first().press('Enter')
    await power.click()
  }
  const recalled = async (name: string) => {
    await expect(power).toBeChecked()
    await expect(page.locator('.solo[aria-pressed=true]')).toHaveCount(0)
    expect(await values('.split')).toEqual([180, 800, 3000])
    expect(await values('.width')).toEqual(name === 'Wide Master' ? [90, 100, 100, 125] : [100, 100, 100, 100])
    await expect(selection.locator('option:checked')).toHaveText(name)
    await expect(radio(name)).toBeChecked()
  }
  await edit()
  const editedSplits = await values('.split')
  const bypass = page.locator('.bypass')
  await page.locator('[data-demo=scope] .source').selectOption('drums')
  await expect(page.locator('[data-demo=scope]')).toHaveAttribute('aria-busy', 'false', { timeout: 15_000 })
  for (const exit of ['button', 'picker']) {
    await selection.selectOption('dry')
    await expect(bypass).toHaveAttribute('aria-pressed', 'true')
    if (exit === 'button') await bypass.click()
    else await selection.selectOption({ label: 'Wide Master' })
    await expect(bypass).toHaveAttribute('aria-pressed', 'false')
    await expect(radio('Wide Master')).toBeChecked()
    await expect(power).not.toBeChecked()
    await expect(page.locator('.solo').first()).toHaveAttribute('aria-pressed', 'true')
    expect(await values('.split')).toEqual(editedSplits)
    expect(await values('.width')).toEqual([0, 100, 100])
  }
  await selection.selectOption('dry')
  await selection.selectOption({ label: 'Vocal Air' })
  await recalled('Vocal Air')
  await edit()
  await selection.selectOption('dry')
  await radio('Vocal Air').click()
  await recalled('Vocal Air')
  await edit()
  await radio('Wide Master').click()
  await recalled('Wide Master')
  await edit()
  await radio('Bass Guard').click()
  await recalled('Bass Guard')
  await expect(page.locator('.play.playing')).toHaveCount(0)
})

test('frequency commits distinguish untouched labels, retyped values and constrained pins', async ({ page }) => {
  await reveal(page, 'bands')
  const splits = page.locator('.plot .split')
  const input = page.locator('.frequency')
  async function enter(index: number, text: string) {
    await splits.nth(index).press('Enter')
    await input.fill(text)
    await input.press('Enter')
  }
  await enter(0, '180.25')
  await splits.first().press('Enter')
  await expect(input).toHaveValue('180')
  await input.press('Enter')
  await expect(splits.first()).toHaveAttribute('aria-valuenow', '180.25')
  await splits.first().press('Enter')
  await page.keyboard.type('180')
  await input.press('Enter')
  await expect(splits.first()).toHaveAttribute('aria-valuenow', '180')

  await enter(1, '35.95 Hz')
  await enter(1, '0 Hz')
  await expect(splits.nth(1)).toHaveAttribute('aria-valuenow', '35.81')
  await expect(splits.last()).toHaveAttribute('aria-valuenow', '3000')

  await enter(0, '8k')
  const values = () => splits.evaluateAll(els => els.map(el => Number(el.getAttribute('aria-valuenow'))))
  const before = await values()
  expect(before).toEqual([8000, 10868.15, 14431.77])
  await page.setViewportSize({ width: 390, height: 844 })
  await settle(page)
  await enter(0, '8000 Hz')
  expect(await values()).toEqual(before)
})

test('native Undo keeps the original split precision on Enter and blur', async ({ page }) => {
  await reveal(page, 'bands')
  const split = page.locator('.plot .split').first()
  const input = page.locator('.frequency')
  await split.press('Enter')
  await input.fill('180.25 Hz')
  await input.press('Enter')

  for (const key of ['Enter', 'Tab']) {
    await split.press('Enter')
    await expect(input).toHaveValue('180')
    await page.keyboard.type('9')
    await expect(input).toHaveValue('9')
    await page.keyboard.press('ControlOrMeta+z')
    await expect(input).toHaveValue('180')
    await input.press(key)
    await expect(input).toBeHidden()
    await expect(split).toHaveAttribute('aria-valuenow', '180.25')
  }

  // An explicit replacement after Undo still commits the displayed number.
  await split.press('Enter')
  await page.keyboard.type('9')
  await page.keyboard.press('ControlOrMeta+z')
  await expect(input).toHaveValue('180')
  await input.press('ControlOrMeta+a')
  await page.keyboard.type('180')
  await input.press('Enter')
  await expect(split).toHaveAttribute('aria-valuenow', '180')
})

test('Undo preserves split precision when Backspace and retyping form one edit', async ({ page, browserName }) => {
  await reveal(page, 'bands')
  const split = page.locator('.plot .split').first()
  const input = page.locator('.frequency')
  await split.press('Enter')
  await input.fill('180.25')
  await input.press('Enter')

  for (const key of ['Enter', 'Tab']) {
    await split.press('Enter')
    await expect(input).toHaveValue('180')
    await input.press('End')
    await input.press('Backspace')
    await expect(input).toHaveValue('18')
    await page.keyboard.type('09')
    await expect(input).toHaveValue('1809')
    await input.press('ControlOrMeta+z')
    // Chromium on Linux and Windows undoes the whole edit. Other platforms
    // may keep the deletion separate from the subsequent typing.
    if ((browserName !== 'chromium' || process.platform === 'darwin') && await input.inputValue() === '18') {
      await input.press('ControlOrMeta+z')
    }
    await expect(input).toHaveValue('180')
    await input.press(key)
    await expect(split).toHaveAttribute('aria-valuenow', '180.25')
  }
})

test('Undo distinguishes a retyped frequency from the same untouched label', async ({ page }) => {
  await reveal(page, 'bands')
  const split = page.locator('.plot .split').first()
  const input = page.locator('.frequency')
  await split.press('Enter')
  await input.fill('9')
  await input.selectText()
  await input.press('ControlOrMeta+c')
  await input.press('Escape')

  for (const undos of [1, 2]) {
    await split.press('Enter')
    await input.fill('180.25')
    await input.press('Enter')
    await split.press('Enter')
    await page.keyboard.type('180')
    await input.press('Shift+ArrowLeft')
    await input.press('ControlOrMeta+v')
    await expect(input).toHaveValue('189')
    for (let n = 0; n < undos; n++) {
      await input.press('ControlOrMeta+z')
      await expect(input).toHaveValue('180')
    }
    await input.press('Enter')
    await expect(split).toHaveAttribute('aria-valuenow', undos === 1 ? '180' : '180.25')
  }

  // A single typing operation can also pass through "180" on its way to "1809".
  await split.press('Enter')
  await page.keyboard.type('1809')
  await input.press('ControlOrMeta+z')
  await expect(input).toHaveValue('180')
  await input.press('Tab')
  await expect(split).toHaveAttribute('aria-valuenow', '180.25')

  // Pasting the final 9 starts its own edit, even with the same text and
  // caret as typing "09" after Backspace.
  await split.press('Enter')
  await input.press('End')
  await input.press('Backspace')
  await page.keyboard.type('0')
  await input.press('ControlOrMeta+v')
  await expect(input).toHaveValue('1809')
  await input.press('ControlOrMeta+z')
  await expect(input).toHaveValue('180')
  await input.press('Enter')
  await expect(split).toHaveAttribute('aria-valuenow', '180')
})

// Locate the rendered digits independently of the model. The red channel
// distinguishes their white text from the teal lines and dim ruler.
async function frequencyInk(page: Page) {
  return page.locator('.plot canvas').evaluate((canvas: HTMLCanvasElement) => {
    const scale = canvas.width / canvas.clientWidth
    const { data } = canvas.getContext('2d')!.getImageData(0, canvas.height - Math.round(21 * scale),
      canvas.width, Math.round(13 * scale))
    const xs = []
    for (let i = 0; i < data.length; i += 4) if (data[i] > 175) xs.push((i / 4) % canvas.width)
    if (!xs.length) return { center: NaN, span: 0 }
    const left = Math.min(...xs) / scale, right = (1 + Math.max(...xs)) / scale
    return { center: (left + right) / 2, span: right - left }
  })
}

test('wheel input over a displaced readout stays on its split until the pointer moves', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await reveal(page, 'bands')
  await wheelInversion(page, false)
  const { move } = await position(page)
  const first = page.locator('.split').first()
  const input = page.locator('.frequency')
  const widths = page.locator('.plot .width')
  const values = () => widths.evaluateAll(els => els.map(el => el.getAttribute('aria-valuenow')))
  const before = await values()
  await first.press('Enter')
  await input.fill('20 Hz')
  await input.press('Enter')
  await move(20, 129)
  await settle(page)
  expect(Math.abs((await frequencyInk(page)).center - 20)).toBeLessThan(5)

  await page.mouse.wheel(0, -512)
  await expect(first).toHaveAttribute('aria-valuenow', '35.81')
  // Both the line and the readout have moved away from the pointer.
  await page.mouse.wheel(512, 0)
  await expect(first).toHaveAttribute('aria-valuenow', '49.39')
  expect(await values()).toEqual(before)
  await move(20, 90)
  await page.mouse.wheel(0, -512)
  await expect(widths.first()).toHaveAttribute('aria-valuenow', '120')
  await expect(first).toHaveAttribute('aria-valuenow', '49.39')
})

async function doubleTapFrequency(page: Page, x: number, y: number) {
  // Queue both native taps before waiting for the driver. A round trip or
  // paint between releases can exceed the real 350 ms gesture window.
  const observed = await page.locator('.plot').evaluateHandle(plot => {
    const events: { type: string, time: number, bands: number }[] = []
    const done = new AbortController()
    function record(event: Event) {
      if (!(event instanceof PointerEvent && event.isTrusted && event.isPrimary && event.pointerType === 'touch')) return
      events.push({ type: event.type, time: event.timeStamp, bands: plot.querySelectorAll('.width').length })
      if (events.length === 4) done.abort()
    }
    for (const type of ['pointerdown', 'pointerup']) plot.addEventListener(type, record, { signal: done.signal })
    return events
  })
  await Promise.all([page.touchscreen.tap(x, y), page.touchscreen.tap(x, y)])
  const events = await observed.jsonValue()
  await observed.dispose()
  expect(events.map(e => e.type)).toEqual(['pointerdown', 'pointerup', 'pointerdown', 'pointerup'])
  expect(events.map(e => e.bands)).toEqual([4, 4, 4, 4])
  expect(events[3].time - events[1].time, 'Double-tap interval in ms').toBeLessThan(350)
}

test('pushed endpoint labels stay legible and open the right split on touch', async ({ browser, baseURL }) => {
  const page = await browser.newPage({
    baseURL, viewport: { width: 390, height: 844 }, hasTouch: true, deviceScaleFactor: 2, reducedMotion: 'reduce',
  })
  try {
    await reveal(page, 'bands')
    const plot = page.locator('.plot')
    const splits = plot.locator('.split')
    const input = plot.locator('.frequency')
    await plot.evaluate(el => el.scrollIntoView({ block: 'center' }))
    await settle(page)
    const box = (await plot.boundingBox())!
    for (const right of [true, false]) {
      await splits.nth(right ? 0 : 2).press('Enter')
      await input.fill(right ? '99 kHz' : '0 Hz')
      await input.press('Enter')
      const endpoint = splits.nth(right ? 2 : 0)
      await expect(endpoint).toHaveAttribute('aria-valuenow', right ? '20000' : '20')
      await endpoint.focus()
      await settle(page)
      const { center, span } = await frequencyInk(page)
      expect(span).toBeGreaterThan(right ? 21 : 7)
      expect(Math.abs(center - (right ? box.width - 20 : 20))).toBeLessThan(1)
      const x = box.x + (right ? box.width - 29 : 29)
      const y = box.y + box.height - 15
      await doubleTapFrequency(page, x, y)
      await expect(input).toHaveValue(right ? '20.00k' : '20')
      await input.press('Escape')
      await expect(splits).toHaveCount(3)
    }
  } finally {
    await page.close()
  }
})

for (const device of ['mouse', 'touch']) test(`packed lines and readouts open by ${device} after resizing`, async ({ browser, baseURL }) => {
  const desktop = { width: 1440, height: 900 }
  const page = await browser.newPage({
    baseURL, viewport: desktop, hasTouch: device === 'touch', deviceScaleFactor: 2, reducedMotion: 'reduce',
  })
  try {
    await reveal(page, 'bands')
    const plot = page.locator('.plot')
    const splits = plot.locator('.split')
    const input = plot.locator('.frequency')
    const values = () => splits.evaluateAll(els => els.map(el => el.getAttribute('aria-valuenow')))
    for (const right of [true, false]) {
      await page.setViewportSize(desktop)
      await settle(page)
      expect(Math.round((await plot.boundingBox())!.width)).toBe(904)
      await splits.nth(right ? 0 : 2).press('Enter')
      await input.fill(right ? '20 kHz' : '20 Hz')
      await input.press('Enter')
      const original = await values()
      await page.setViewportSize({ width: 390, height: 844 })
      await plot.evaluate(el => el.scrollIntoView({ block: 'center' }))
      await settle(page)
      const box = (await plot.boundingBox())!
      expect(Math.round(box.width)).toBe(339)
      const expected = right ? ['11.41k', '15.12k', '20.00k'] : ['20', '36', '59']
      const open = async (x: number, i: number) => {
        const y = box.y + box.height - 15
        if (device === 'mouse') await page.mouse.dblclick(x, y)
        else await doubleTapFrequency(page, x, y)
        await expect(input).toHaveValue(expected[i])
        await input.press('Escape')
        expect(await values()).toEqual(original)
      }
      for (const i of right ? [2, 1, 0] : [0, 1, 2]) {
        await splits.nth(i).focus()
        await settle(page)
        const { center, span } = await frequencyInk(page)
        expect(span).toBeGreaterThan(7)
        await open(box.x + center, i)
      }
      // Both inner lines run beneath the displaced endpoint readout.
      for (const i of [right ? 0 : 2, 1]) {
        await page.mouse.move(1, 1)
        await plot.locator('.width').first().focus()
        await settle(page)
        expect((await frequencyInk(page)).span).toBe(0)
        const pin = (await splits.nth(i).boundingBox())!
        await open(pin.x + pin.width / 2, i)
      }
    }
  } finally {
    await page.close()
  }
})

test('a double tap at the top of the frequency label opens the editor without deleting a band', async ({ browser, baseURL }) => {
  const page = await browser.newPage({ baseURL, viewport: { width: 1440, height: 900 }, hasTouch: true })
  try {
    await reveal(page, 'bands')
    const plot = page.locator('.plot')
    await plot.evaluate(el => el.scrollIntoView({ block: 'center' }))
    await settle(page)
    const box = (await plot.boundingBox())!
    const pin = (await page.locator('.split').nth(1).boundingBox())!
    const x = pin.x + pin.width / 2 + 10
    const y = box.y + box.height - 20.5
    await doubleTapFrequency(page, x, y)
    await expect(page.locator('.frequency')).toBeVisible()
    await expect(page.locator('.frequency')).toHaveValue('800')
    await expect(page.locator('.frequency')).toHaveCSS('user-select', 'text')
    await expect(page.locator('.width')).toHaveCount(4)
    await page.locator('.frequency').press('Escape')
    await page.touchscreen.tap(x + 2, box.y + box.height - 30)
    await expect(page.locator('.width')).toHaveCount(3)
    await expect(page.locator('.split').last()).toHaveAttribute('aria-valuenow', '3000')
  } finally {
    await page.close()
  }
})

test('touching the first remove mark at 20 Hz removes the low band, not its neighbour', async ({ browser, baseURL }) => {
  const page = await browser.newPage({ baseURL, viewport: { width: 390, height: 844 }, hasTouch: true })
  try {
    await reveal(page, 'bands')
    await page.locator('.solo').nth(1).press('Enter')
    await page.locator('.split').first().press('Enter')
    await page.locator('.frequency').fill('20 Hz')
    await page.locator('.frequency').press('Enter')
    const plot = page.locator('.plot')
    await plot.evaluate(el => el.scrollIntoView({ block: 'center' }))
    await settle(page)
    const box = (await plot.boundingBox())!
    const targets = await page.locator('.remove').evaluateAll(els => els.map(el => el.getBoundingClientRect().left))
    expect(targets[1] - targets[0]).toBeGreaterThanOrEqual(24)
    await page.touchscreen.tap(box.x + 13, box.y + box.height - 30)
    await expect(page.locator('.width')).toHaveCount(3)
    await expect(page.locator('.width').first()).toHaveAttribute('aria-valuenow', '100')
    await expect(page.locator('.solo').first()).toHaveAttribute('aria-pressed', 'true')
  } finally {
    await page.close()
  }
})

test('the Bass trace stays centred across analyser reads but shows genuine preset width', async ({ page }) => {
  await page.addInitScript(() => {
    // Reproduce a render boundary deterministically: one analyser delivers
    // its samples one 128-frame quantum behind the other. Audio is untouched.
    const get = AnalyserNode.prototype.getFloatTimeDomainData
    let first: AnalyserNode | undefined
    AnalyserNode.prototype.getFloatTimeDomainData = function (data) {
      get.call(this, data)
      first ??= this
      if (first === this && Reflect.get(window, 'skew')) data.copyWithin(128, 0)
      Reflect.set(window, 'audioTime', this.context.currentTime)
    }
  })
  await reveal(page)
  const demo = page.locator('[data-demo=scope]')
  const preset = demo.locator('.scope-preset')
  await demo.locator('.source').selectOption('bass')
  await expect(demo).toHaveAttribute('aria-busy', 'false', { timeout: 15_000 })
  const scope = page.locator('.scope')
  const excursion = async () => {
    await scope.evaluate(el => el.scrollIntoView({ block: 'center' }))
    const start = await page.evaluate(() => Number(Reflect.get(window, 'audioTime') || 0))
    await page.waitForFunction(t => Reflect.get(window, 'audioTime') > t + .35, start)
    return scope.evaluate(async (el: HTMLCanvasElement) => {
      const ctx = el.getContext('2d')!
      const center = (el.width - 34) / 2
      let span = -1
      for (let i = 0; i < 16; i++) {
        await new Promise(requestAnimationFrame)
        const data = ctx.getImageData(center - 100, center - 70, 200, 140).data
        // Blue trace ink, excluding the frame and meter labels.
        for (let j = 2; j < data.length; j += 4) {
          if (data[j] > 90) span = Math.max(span, Math.abs((j >> 2) % 200 - 99.5))
        }
      }
      return span
    })
  }
  await preset.selectOption('dry')
  await demo.locator('.play').click()
  await page.evaluate(() => Reflect.set(window, 'skew', true))
  for (const choice of ['dry', '0']) {
    await preset.selectOption(choice)
    const width = await excursion()
    expect(width).toBeGreaterThan(0)
    expect(width).toBeLessThan(2)
  }
  await page.evaluate(() => Reflect.set(window, 'skew', false))
  await preset.selectOption({ label: 'Super Wide' })
  expect(await excursion()).toBeGreaterThan(8)
  for (const line of await page.locator('.width').all()) await line.press('Home')
  await expect(preset).toHaveValue('9')
  const collapsed = await excursion()
  expect(collapsed).toBeGreaterThan(0)
  expect(collapsed).toBeLessThan(2)
  await page.locator('.power').click()
  expect(await excursion()).toBeGreaterThan(8)
})

test('preloaded sources play offline with 11 non-silent, aligned stereo loops each', async ({ page }) => {
  test.setTimeout(90_000)
  const probe = await listen(page)
  const requests: string[] = [], finished: string[] = []
  page.on('request', r => { if (r.url().endsWith('.mp3')) requests.push(r.url()) })
  page.on('requestfinished', r => { if (r.url().endsWith('.mp3')) finished.push(r.url()) })
  await page.addInitScript(() => {
    window.AudioContext = new Proxy(AudioContext, {
      construct(target, args) {
        Reflect.set(window, 'deviceOpened', true)
        return Reflect.construct(target, args)
      },
    })
    AudioBufferSourceNode.prototype.start = new Proxy(AudioBufferSourceNode.prototype.start, {
      apply(fn, node, args) {
        if (node.context instanceof AudioContext) Reflect.set(window, 'heardLoop', { audio: node.buffer, start: node.loopStart })
        return Reflect.apply(fn, node, args)
      },
    })
    const decode = OfflineAudioContext.prototype.decodeAudioData
    OfflineAudioContext.prototype.decodeAudioData = new Proxy(decode, {
      apply(fn, ctx, args) {
        return Reflect.apply(fn, ctx, args).then((buffer: AudioBuffer) => {
          if (buffer.duration > 100) Reflect.set(window, 'decodedBank', buffer)
          return buffer
        })
      },
    })
  })
  await page.goto('./#features')
  await expect.poll(() => finished.length, { timeout: 12_000 }).toBe(Object.keys(sources).length)
  expect(new Set(finished).size).toBe(Object.keys(sources).length)
  expect(await page.evaluate(() => Reflect.has(window, 'deviceOpened'))).toBe(false)
  expect((await probe()).starts).toHaveLength(0)
  // Even the first disclosure must work without the network. Disable the
  // HTTP cache as well so a second fetch cannot satisfy the assertion.
  await page.route('**/*', route => route.abort())
  await page.context().setOffline(true)
  await page.locator('#expand').click()
  const demo = page.locator('[data-demo=compare]')
  await expect(demo).toHaveAttribute('aria-busy', 'false')
  const source = demo.locator('.source')
  await expect(source.locator('option')).toHaveText(Object.values(sources))
  await demo.locator('.play').click()
  const sequence = [...Object.keys(sources), 'mix', 'drums']
  for (const [i, key] of sequence.entries()) {
    const starts = (await probe()).starts.length
    await source.selectOption(key)
    await expect(demo).toHaveAttribute('aria-busy', 'false', { timeout: 15_000 })
    await expect(demo.locator('[role=status]')).toHaveText('')
    await expect(page.locator('[data-demo=bands] .source')).toHaveValue(key)
    await expect(page.locator('.play.playing')).toHaveCount(3)
    if (i) expect((await probe()).starts).toHaveLength(starts + 1)
    await expect.poll(async () => (await probe()).peak).toBeGreaterThan(.001)
    const result = await page.evaluate(preset => {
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
      // Compare the actual playing loop (possibly decoded from a fragment)
      // to both channels of the matching preset in the full bank.
      const { audio, start: from } = Reflect.get(window, 'heardLoop') as { audio: AudioBuffer, start: number }
      const offset = Math.round(from * audio.sampleRate)
      let maxError = 0
      for (let ch = 0; ch < 2; ch++) {
        const source = audio.getChannelData(ch)
        const full = buffer.getChannelData(ch)
        const base = start + (preset + 1) * step
        for (let j = 0; j < n; j++) maxError = Math.max(maxError, Math.abs(source[offset + j] - full[base + j]))
      }
      // Sum the painted alpha down each bar and compare it with the actual
      // dry samples. This catches a shifted or mismatched precomputed peak.
      const wave = document.querySelector<HTMLCanvasElement>('.seek canvas')!
      const { width, height } = wave
      const pixels = wave.getContext('2d')!.getImageData(0, 0, width, height).data
      const span = n * 3 / width
      let barError = 0
      for (let x = 0; x < width; x += 3) {
        const from = start + Math.floor(x * n / width)
        let peak = 0, painted = 0
        for (let j = from; j < from + span; j++) peak = Math.max(peak, Math.abs(left[j]))
        for (let y = 0; y < height; y++) painted += pixels[(y * width + x) * 4 + 3] / 255
        const expected = Math.max(2, height * Math.min(1, peak * 1.55))
        barError = Math.max(barError, Math.abs(expected - painted))
      }
      return { channels: buffer.numberOfChannels, length: buffer.duration, slots, maxError, barError }
    }, initialPreset)
    // Firefox may round a decoded sample differently by one 16-bit step.
    expect(result.maxError, key).toBeLessThan(.000032)
    expect(result.barError, key).toBeLessThan(1)
    expect(result.channels).toBe(2)
    expect(result.length).toBeGreaterThanOrEqual(108.239)
    expect(result.length).toBeLessThan(108.3)
    for (const { energy } of result.slots) expect(energy, key).toBeGreaterThan(1)
    // The actual Default preset is a unity transfer. Super Wide must differ.
    expect(result.slots[1].delta, key).toBeLessThan(.002)
    expect(result.slots[10].delta, key).toBeGreaterThan(.01)
  }
  await demo.locator('.play').click()
  expect(requests).toHaveLength(Object.keys(sources).length)
})

test('paused spectrum and vectorscope follow each picker on the first frame with decoding stalled', async ({ page }) => {
  const probe = await listen(page)
  await page.setViewportSize({ width: 390, height: 844 })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await reveal(page)
  const play = page.locator('[data-demo=scope] .play')
  await play.click()
  await expect.poll(async () => (await probe()).peak).toBeGreaterThan(.001)
  await page.evaluate(() => {
    let count = 0
    const gate = new Promise<void>(resolve => Reflect.set(window, 'resumeDecoder', resolve))
    OfflineAudioContext.prototype.decodeAudioData = new Proxy(OfflineAudioContext.prototype.decodeAudioData, {
      async apply(fn, ctx, args) {
        if (Reflect.get(window, 'blockDecodes')) await gate
        const buffer: AudioBuffer = await Reflect.apply(fn, ctx, args)
        if (buffer.duration < 1) Reflect.set(window, 'windowsReady', ++count)
        return buffer
      },
    })
  })
  await play.click()
  await page.waitForFunction(n => Reflect.get(window, 'windowsReady') >= n, Object.keys(sources).length - 1)
  const results = await page.evaluate(async () => {
    Reflect.set(window, 'blockDecodes', true)
    const pickers = document.querySelectorAll<HTMLSelectElement>('.source')
    const canvases = document.querySelectorAll<HTMLCanvasElement>('.plot canvas, canvas.scope')
    const frames: string[][] = []
    for (const [i, key] of ['drums', 'bass', 'keys', 'drums'].entries()) {
      const picker = pickers[i % 3]
      picker.value = key
      picker.dispatchEvent(new Event('change', { bubbles: true }))
      await new Promise(requestAnimationFrame)
      frames.push(Array.from(canvases, canvas => canvas.toDataURL()))
    }
    return Array.from(canvases, (_, i) => ({
      unique: new Set(frames.map(frame => frame[i])).size,
      repeat: frames[0][i] === frames[3][i],
    }))
  })
  await expect(page.locator('[data-demo][aria-busy=true]')).toHaveCount(3)
  await page.evaluate(() => Reflect.get(window, 'resumeDecoder')())
  expect(results).toEqual([{ unique: 3, repeat: true }, { unique: 3, repeat: true }])
  await expect(page.locator('[data-demo][aria-busy=false]')).toHaveCount(3)
  expect((await probe()).starts).toHaveLength(1)
  await expect(page.locator('.play.playing')).toHaveCount(0)
})

test('a cold paused selection follows seeks and Bypass before the playable audio is ready', async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(navigator, 'connection', { value: { saveData: true } }))
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await reveal(page)
  await settle(page)
  const read = () => page.locator('.plot canvas, canvas.scope').evaluateAll(canvases =>
    canvases.map(canvas => (canvas as HTMLCanvasElement).toDataURL()))
  const expectChange = async (previous: string[]) => {
    await expect.poll(async () => (await read()).every((pixels, i) => pixels !== previous[i])).toBe(true)
    return read()
  }
  const mix = await read()
  await page.evaluate(() => {
    // Let only the small analysis windows through.
    const gate = new Promise<void>(resolve => Reflect.set(window, 'resumeDecoder', resolve))
    OfflineAudioContext.prototype.decodeAudioData = new Proxy(OfflineAudioContext.prototype.decodeAudioData, {
      async apply(fn, ctx, args) {
        if (args[0].byteLength > 50_000) await gate
        return Reflect.apply(fn, ctx, args)
      },
    })
  })
  await page.locator('[data-demo=bands] .source').selectOption('drums')
  const drums = await expectChange(mix)
  await page.locator('.seek input').evaluate((input: HTMLInputElement) => {
    input.value = '4'
    input.dispatchEvent(new Event('input', { bubbles: true }))
  })
  const moved = await expectChange(drums)
  await page.locator('.bypass').click()
  const dry = await expectChange(moved)
  await expect(page.locator('[data-demo][aria-busy=true]')).toHaveCount(3)
  await page.evaluate(() => Reflect.get(window, 'resumeDecoder')())
  await expect(page.locator('[data-demo][aria-busy=false]')).toHaveCount(3)
  await settle(page)
  expect((await read()).every((pixels, i) => pixels === dry[i])).toBe(true)
  await expect(page.locator('.play.playing')).toHaveCount(0)
})

test('the comparison waveform follows every picker immediately, even with decoding stalled', async ({ page }) => {
  await reveal(page)
  const play = page.locator('[data-demo=compare] .play')
  await play.click()
  const wave = page.locator('.seek canvas')
  const pixels = () => wave.evaluate((el: HTMLCanvasElement) => el.toDataURL())
  const mix = await pixels()
  await page.evaluate(() => {
    const gate = new Promise<void>(resolve => Reflect.set(window, 'releaseDecodes', resolve))
    OfflineAudioContext.prototype.decodeAudioData = new Proxy(OfflineAudioContext.prototype.decodeAudioData, {
      async apply(fn, ctx, args) {
        await gate
        return Reflect.apply(fn, ctx, args)
      },
    })
  })
  const seen = new Set([mix])
  for (const [i, key] of Object.keys(sources).slice(1).entries()) {
    if (i === 3) await play.click()
    // Read the actual canvas in the same task as the input, before a promise
    // or the next animation frame could replace a stale waveform.
    const immediate = await page.locator('.source').nth(i % 3).evaluate((el: HTMLSelectElement, key) => {
      el.value = key
      el.dispatchEvent(new Event('change', { bubbles: true }))
      return document.querySelector<HTMLCanvasElement>('.seek canvas')!.toDataURL()
    }, key)
    expect(seen.has(immediate), key).toBe(false)
    seen.add(immediate)
    await expect(page.locator('[data-demo][aria-busy=true]')).toHaveCount(3)
    expect(await pixels() === immediate).toBe(true)
  }
  const desktop = await pixels()
  await page.setViewportSize({ width: 390, height: 844 })
  await settle(page)
  const phone = await pixels()
  expect(phone === desktop).toBe(false)
  await page.locator('[data-demo=compare] .source').selectOption('mix')
  expect(await pixels() === phone).toBe(false)
  await page.locator('[data-demo=bands] .source').selectOption('lead')
  expect(await pixels() === phone).toBe(true)
  await page.evaluate(() => Reflect.get(window, 'releaseDecodes')())
  await expect(page.locator('[data-demo][aria-busy=false]')).toHaveCount(3, { timeout: 15_000 })
  expect(await pixels() === phone).toBe(true)
})

test('selection shares pending downloads, skips the queue and keeps the audio clock running', async ({ page }) => {
  const probe = await listen(page)
  const requests: string[] = []
  let release!: () => void
  const blocked = new Promise<void>(resolve => { release = resolve })
  await page.route('**/*.mp3', async route => {
    const key = route.request().url().split('/').at(-1)!.split('-')[0]
    // An explicit play may also ask for a small byte range. Only the
    // shared complete downloads occupy slots in the preload queue.
    if (!route.request().headers().range) requests.push(key)
    if (key !== 'mix' && key !== 'lead') await blocked
    await route.continue()
  })
  await reveal(page)
  const demo = page.locator('[data-demo=compare]')
  await demo.locator('.play').click()
  await expect.poll(async () => (await probe()).peak).toBeGreaterThan(.001)
  const [first] = (await probe()).starts
  try {
    await expect.poll(() => requests.length).toBe(3)
    expect(requests).toContain('drums')
    await page.locator('[data-demo=bands] .source').selectOption('drums')
    await expect(page.locator('[data-demo][aria-busy=true]')).toHaveCount(3)
    const time = (await probe()).time
    await expect.poll(async () => (await probe()).time).toBeGreaterThan(time + .2)
    await expect.poll(async () => (await probe()).peak).toBeGreaterThan(.001)
    await page.locator('[data-demo=scope] .source').selectOption('lead')
    await expect(page.locator('[data-demo][aria-busy=false]')).toHaveCount(3)
    expect(requests.filter(key => key === 'drums')).toHaveLength(1)
    expect(requests.at(-1)).toBe('lead')
    const latest = (await probe()).starts.at(-1)!
    expect(latest.offset - latest.from).toBeCloseTo((latest.when - first.when) % duration, 5)
  } finally {
    release()
  }
  await expect.poll(() => requests.length).toBe(Object.keys(sources).length)
  await expect(demo.locator('.source')).toHaveValue('lead')
  expect((await probe()).starts).toHaveLength(2)
  await demo.locator('.play').click()
})

test('seeking during a pending source change keeps the outgoing audio and moves the loop clock', async ({ page }) => {
  const probe = await listen(page)
  let release!: () => void
  const blocked = new Promise<void>(resolve => { release = resolve })
  await page.route('**/assets/drums-*.mp3', async route => {
    await blocked
    await route.continue()
  })
  await reveal(page)
  const demo = page.locator('[data-demo=compare]')
  const seek = demo.locator('.seek input')
  await demo.locator('.play').click()
  await expect.poll(async () => (await probe()).peak).toBeGreaterThan(.001)
  const [first] = (await probe()).starts
  try {
    await demo.locator('.source').selectOption('drums')
    await expect(demo).toHaveAttribute('aria-busy', 'true')
    // This dry selection belongs to Drums. Until it arrives the sounding
    // Full Mix must keep its own preset and processing across the seek.
    await demo.locator('.bypass').click()
    await seek.evaluate((slider: HTMLInputElement) => {
      slider.value = '4'
      slider.dispatchEvent(new Event('input', { bubbles: true }))
    })
    await expect(demo.getByRole('status')).toHaveText('Loading Drums… Playing Full Mix · Wide Master')
    const { starts, time } = await probe()
    expect(starts).toHaveLength(2)
    const resumed = starts[1]
    expect(resumed.from).toBe(first.from)
    expect(resumed.length).toBe(first.length)
    expect(resumed.offset - resumed.from).toBeCloseTo(4, 5)
    // Get past the fade and drain the analyser window before sampling.
    await expect.poll(async () => (await probe()).time).toBeGreaterThan(time + .2)
    expect((await probe()).peak).toBeGreaterThan(.001)
    await expect.poll(async () => Number(await seek.inputValue())).toBeGreaterThan(4.1)
  } finally {
    release()
  }
  await expect(demo).toHaveAttribute('aria-busy', 'false')
  const { starts } = await probe()
  expect(starts).toHaveLength(3)
  const [, resumed, drums] = starts
  expect(drums.from).toBeLessThan(first.from)
  expect(drums.offset - drums.from).toBeCloseTo((4 + drums.when - resumed.when) % duration, 5)
  await expect.poll(async () => (await probe()).peak).toBeGreaterThan(.001)
  await demo.locator('.play').click()
})

test('data saving keeps the demo on demand and still reuses downloaded audio', async ({ page }) => {
  const requests: string[] = []
  page.on('request', r => { if (r.url().endsWith('.mp3')) requests.push(r.url()) })
  await page.addInitScript(() => Object.defineProperty(navigator, 'connection', { value: { saveData: true } }))
  await page.goto('./#features')
  await settle(page)
  expect(requests).toHaveLength(0)
  await page.locator('details:has([data-demo=compare]) summary').click()
  const demo = page.locator('[data-demo=compare]')
  await expect(demo).toHaveAttribute('aria-busy', 'false')
  for (const key of ['bass', 'mix']) {
    await demo.locator('.source').selectOption(key)
    await expect(demo).toHaveAttribute('aria-busy', 'false')
    await expect(demo.getByRole('status')).toBeEmpty()
  }
  expect(requests).toHaveLength(2)
})

test('changing source while paused queues the playable loop first on a serial decoder', async ({ page }) => {
  const probe = await listen(page)
  await reveal(page, 'compare')
  await page.evaluate(() => {
    // Once a full decode starts, WebKit can queue every later clip behind it.
    const gate = new Promise<void>(resolve => Reflect.set(window, 'resumeDecoder', resolve))
    let busy = false
    OfflineAudioContext.prototype.decodeAudioData = new Proxy(OfflineAudioContext.prototype.decodeAudioData, {
      async apply(fn, ctx, args) {
        if (args[0].byteLength > 1_000_000) busy = true
        if (busy) await gate
        return Reflect.apply(fn, ctx, args)
      },
    })
  })
  const demo = page.locator('[data-demo=compare]')
  await demo.locator('.source').selectOption('drums')
  await expect(demo).toHaveAttribute('aria-busy', 'true')
  expect((await probe()).starts).toHaveLength(0)
  await demo.locator('.play').click()
  await expect.poll(async () => (await probe()).peak).toBeGreaterThan(.001)
  expect((await probe()).starts[0].length).toBeLessThan(11)
  await page.evaluate(() => Reflect.get(window, 'resumeDecoder')())
  await expect(demo).toHaveAttribute('aria-busy', 'false')
  expect((await probe()).starts).toHaveLength(1)
  await demo.locator('.play').click()
})

test('Play, Bypass and source changes work before the full bank is decoded', async ({ page }) => {
  const probe = await listen(page)
  await page.addInitScript(() => {
    const full = new Promise<void>(resolve => Reflect.set(window, 'releaseBank', resolve))
    OfflineAudioContext.prototype.decodeAudioData = new Proxy(OfflineAudioContext.prototype.decodeAudioData, {
      async apply(fn, ctx, args) {
        if (args[0].byteLength > 1_000_000) await full
        return Reflect.apply(fn, ctx, args)
      },
    })
  })
  await page.goto('./#features')
  await page.locator('#expand').click()
  const play = page.locator('[data-demo=bands] .play')
  await play.click()
  await expect.poll(async () => (await probe()).peak).toBeGreaterThan(.001)
  await page.locator('.bypass').click()
  await expect.poll(async () => (await probe()).starts.length).toBe(2)
  const [wet, dry] = (await probe()).starts
  expect(wet.length).toBeLessThan(11)
  expect(dry.from).toBeLessThan(wet.from)
  expect(dry.offset - dry.from).toBeCloseTo((dry.when - wet.when) % duration, 5)
  await play.click()
  const source = page.locator('[data-demo=scope] .source')
  await source.selectOption('drums')
  await source.selectOption('bass')
  await page.locator('[data-demo=compare] .play').click()
  await expect.poll(async () => (await probe()).starts.length).toBe(3)
  await expect(page.locator('.play.playing:not(.pending)')).toHaveCount(3)
  await expect(page.locator('[data-demo][aria-busy=true]')).toHaveCount(3)
  await page.evaluate(() => Reflect.get(window, 'releaseBank')())
  await expect(page.locator('[data-demo][aria-busy=false]')).toHaveCount(3, { timeout: 15_000 })
  expect((await probe()).starts).toHaveLength(3)
  await expect(source).toHaveValue('bass')
  await play.click()
})

test('a damaged preload can be retried and playback falls back if fragments are unsupported', async ({ page }) => {
  const probe = await listen(page)
  await page.addInitScript(() => {
    OfflineAudioContext.prototype.decodeAudioData = new Proxy(OfflineAudioContext.prototype.decodeAudioData, {
      async apply(fn, ctx, args) {
        if (args[0].byteLength < 1_000_000) throw new Error('A complete file is required')
        return Reflect.apply(fn, ctx, args)
      },
    })
  })
  let requests = 0
  await page.route('**/assets/drums-*.mp3', route => ++requests === 1
    ? route.fulfill({ contentType: 'audio/mpeg', body: 'truncated' })
    : route.continue())
  await reveal(page, 'compare')
  const demo = page.locator('[data-demo=compare]')
  await expect.poll(() => requests).toBe(1)
  await expect(demo.getByRole('status')).toBeEmpty()
  await demo.locator('.source').selectOption('drums')
  await expect(demo.getByRole('status')).toHaveText(/retry/)
  await demo.locator('.play').click()
  await expect.poll(async () => (await probe()).peak).toBeGreaterThan(.001)
  expect((await probe()).starts[0].length).toBeGreaterThan(108)
  await expect(demo.getByRole('status')).toBeEmpty()
  expect(requests).toBe(2)
  await demo.locator('.play').click()
})

test('a failed download is retryable and a late response cannot replace a later selection', async ({ page }) => {
  let fail = true
  await page.route('**/assets/mix-*.mp3', route => {
    if (!fail) return route.continue()
    return route.fulfill({ status: 503, body: '' })
  })
  await reveal(page, 'compare')
  const demo = page.locator('[data-demo=compare]')
  await expect(demo.getByRole('status')).toHaveText(/retry/)
  fail = false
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

async function offlineOutput(page: Page, frames: number) {
  await page.addInitScript(length => {
    window.AudioContext = new Proxy(AudioContext, {
      construct() {
        const ctx = new OfflineAudioContext(2, length, 48000)
        ctx.resume = async () => {}
        Reflect.set(window, 'renderTest', ctx)
        return ctx
      },
    })
  }, frames)
}

async function prepareSignal(page: Page, frames: number, tone?: number, preset = 0) {
  await offlineOutput(page, frames)
  const length = (presets.length + 1) * stride
  await page.addInitScript(({ start, dry, length, frames, tone }) => {
    let bank: AudioBuffer | undefined
    OfflineAudioContext.prototype.decodeAudioData = async function () {
      if (bank) return bank
      bank = this.createBuffer(2, Math.round(length * 48000), 48000)
      const offset = Math.round(start * 48000)
      if (tone) {
        const sine = Float32Array.from({ length: frames }, (_, i) => .25 * Math.sin(2 * Math.PI * tone * i / 48000))
        for (const ch of [0, 1]) bank.copyToChannel(sine, ch, offset)
      } else {
        // Put a full-scale left impulse after the 16 ms voice fade.
        bank.getChannelData(0)[offset + 2048] = 1
        // Put the dry reference on the other channel to isolate a parallel mix.
        bank.getChannelData(1)[Math.round(dry * 48000) + 2048] = 1
      }
      return bank
    }
  }, { start: loopStart(preset, length), dry: loopStart(-1, length), length, frames, tone })
}

async function setSplits(page: Page, splits: number[]) {
  await reveal(page, 'bands')
  // Isolate the crossover from Wide Master's additional 90 Hz Mono Maker.
  await page.locator('.scope-preset').selectOption('0', { force: true })
  const split = page.locator('.split')
  for (let i = 2; i >= splits.length; i--) await split.nth(i).press('Delete')
  for (const [i, hz] of splits.entries()) {
    await split.nth(i).press('Enter')
    await page.locator('.frequency').fill(hz + ' Hz')
    await page.locator('.frequency').press('Enter')
    await expect(split.nth(i)).toHaveAttribute('aria-valuenow', String(hz))
  }
}

// Replay the plug-in's Test 29 through the actual split handle and output graph.
// Suspend at 60 Hz for deterministic timing. Engines without offline suspend
// deliver the same gesture in a burst before the first render quantum.
async function sweep(page: Page, tone: number, from: number, to: number, steps: number, solo: boolean) {
  await prepareSignal(page, 72000, tone)
  await setSplits(page, [from])
  if (solo) await page.locator('.solo').first().press('Enter')
  await page.locator('[data-demo=bands] .play').click()
  const { move } = await position(page)
  await move(xAt(from, 904), 36)
  await page.mouse.down()
  const render = await page.evaluateHandle(count => {
    const ctx = Reflect.get(window, 'renderTest') as OfflineAudioContext
    const stops = typeof ctx.suspend === 'function'
      ? Array.from({ length: count }, (_, i) => ctx.suspend((i + 1) / 60)) : []
    return { ctx, stops, result: stops.length ? ctx.startRendering() : undefined }
  }, steps)
  for (let i = 0; i < steps; i++) {
    await render.evaluate(({ stops }, index) => stops[index], i)
    await move(xAt(from * (to / from) ** ((i + 1) / steps), 904), 36)
    await render.evaluate(({ ctx, result }) => result && OfflineAudioContext.prototype.resume.call(ctx))
  }
  await page.mouse.up()
  expect(Number(await page.locator('.split').getAttribute('aria-valuenow')) / to).toBeCloseTo(1, 1)
  const { windows, sidePeak } = await render.evaluate(async ({ result, ctx }) => {
    const audio = await (result ?? ctx.startRendering())
    const out = audio.getChannelData(0)
    const right = audio.getChannelData(1)
    let sidePeak = 0
    for (let i = 0; i < out.length; i++) sidePeak = Math.max(sidePeak, Math.abs(out[i] - right[i]))
    const windows = []
    // Skip the initial 16 ms voice fade. Overlapping 100 ms windows include
    // the first audible movement, the tone crossing and the settling tail.
    for (let start = 960; start + 4800 <= out.length; start += 2400) {
      const crossings = []
      let energy = 0, delta = 0
      for (let i = start; i < start + 4800; i++) {
        const a = out[i - 1], b = out[i]
        energy += b * b
        delta = Math.max(delta, Math.abs(b - a))
        if (a <= 0 && b > 0) crossings.push(i - 1 - a / (b - a))
      }
      const hz = (crossings.length - 1) * 48000 / (crossings.at(-1)! - crossings[0])
      windows.push({ time: start / 48000, hz, delta, level: Math.sqrt(2 * energy / 4800) / .125 })
    }
    return { windows, sidePeak }
  })
  await render.dispose()
  // A moving Solo filter must keep a mono input centred on both channels.
  expect(sidePeak).toBeLessThan(1e-6)
  return windows
}

test('pushing and reversing all splits retains the playing loop while a discrete jump crossfades', async ({ page }) => {
  const read = await listen(page)
  await reveal(page, 'bands')
  await page.locator('[data-demo=bands] .play').click()
  await expect.poll(async () => (await read()).peak).toBeGreaterThan(.005)
  const { move } = await position(page)
  const splits = page.locator('.split')
  const before = await read()
  const start = xAt(180, 904)
  await move(start, 36)
  await page.mouse.down()
  for (let i = 1; i <= 16; i++) await move(start + 32 * i, 36)
  expect(Number(await splits.last().getAttribute('aria-valuenow'))).toBeGreaterThan(10000)
  for (let i = 15; i >= 0; i--) await move(start + 32 * i, 36)
  await page.mouse.up()
  await expect(splits.last()).toHaveAttribute('aria-valuenow', '3000')
  const after = await read()
  expect(after.starts).toEqual(before.starts)
  expect(after.ramps).toBeGreaterThan(before.ramps)
  expect(after.time).toBeGreaterThan(before.time)
  await splits.first().press('End')
  expect((await read()).starts).toHaveLength(before.starts.length + 1)
})

test('a fast six-octave split drag bounds pitch shift through a 150 Hz tone', async ({ page }) => {
  const windows = await sweep(page, 150, 6400, 100, 15, false)
  for (const { hz, delta, level } of windows) {
    expect(Math.abs(1200 * Math.log2(hz / 150))).toBeLessThan(18)
    expect(delta).toBeLessThan(.02)
    expect(level).toBeGreaterThan(.95)
  }
})

test('Solo tracks the same moving cutoff and settles on the selected band', async ({ page }) => {
  const windows = await sweep(page, 150, 6400, 100, 15, true)
  // The monitor filters the already reconstructed signal, so both LR4
  // stages contribute phase motion at the same crossing.
  for (const { hz, delta } of windows) {
    expect(Math.abs(1200 * Math.log2(hz / 150))).toBeLessThan(2 * 18)
    expect(delta).toBeLessThan(.02)
  }
  expect(windows.at(-1)!.level).toBeCloseTo(1 / (1 + 1.5 ** 4), 2)
})

test('an ordinary split drag brings the solo edge to the target with the gesture', async ({ page }) => {
  const windows = await sweep(page, 4000, 150, 12000, 57, true)
  expect(windows[0].level).toBeLessThan(.1)
  for (const { time, level } of windows) if (time >= 1.05) expect(level).toBeGreaterThan(.9)
})

test('Percussion through Drum Spread has output headroom even at 200% Width', async ({ page }) => {
  await offlineOutput(page, Math.round(duration * 48000))
  await reveal(page)
  const scope = page.locator('[data-demo=scope]')
  await scope.locator('.source').selectOption('percussion')
  await expect(scope).toHaveAttribute('aria-busy', 'false', { timeout: 15_000 })
  await scope.locator('.scope-preset').selectOption({ label: 'Drum Spread' })
  for (const line of await page.locator('.width').all()) await line.press('End')
  await page.locator('[data-demo=compare] .play').click()
  const peak = await page.evaluate(async () => {
    const audio = await (Reflect.get(window, 'renderTest') as OfflineAudioContext).startRendering()
    let max = 0
    for (const channel of [0, 1]) {
      for (const value of audio.getChannelData(channel)) max = Math.max(max, Math.abs(value))
    }
    return max
  })
  expect(peak).toBeGreaterThan(.5)
  expect(peak).toBeLessThan(1)
})

// A full-scale left impulse in the selected preset should reach the device
// at .5 after the fixed speaker trim when the crossover gain is unity.
async function impulse(page: Page, splits: number[], mask: number) {
  await setSplits(page, splits)
  for (const band of await page.locator('.width').all()) await band.press('0')
  for (let i = 0; i <= splits.length; i++) if (mask & (1 << i)) await page.locator('.solo').nth(i).press('Enter')
  await page.locator('[data-demo=bands] .play').click()
  return page.evaluate(async frequencies => {
    const ctx = Reflect.get(window, 'renderTest') as OfflineAudioContext
    const audio = await ctx.startRendering()
    const energy = [0, 1].map(i => audio.getChannelData(i).reduce((a, x) => a + x * x, 0))
    const left = audio.getChannelData(0)
    const gains = frequencies.map(hz => {
      const omega = 2 * Math.PI * hz / audio.sampleRate
      let re = 0, im = 0
      for (let i = 0; i < left.length; i++) {
        re += left[i] * Math.cos(omega * i)
        im -= left[i] * Math.sin(omega * i)
      }
      return Math.hypot(re, im) / .5
    })
    return { energy, gains }
  }, splits)
}

for (const splits of [[790, 1080], [790, 1080, 6300]]) {
  test('unity gain with all ' + (splits.length + 1) + ' bands soloed matches the unsoloed crossovers', async ({ page }) => {
    await prepareSignal(page, 16384)
    const plain = await impulse(page, splits, 0)
    await page.goto('about:blank')
    const all = await impulse(page, splits, (2 << splits.length) - 1)
    for (const { energy, gains } of [plain, all]) {
      expect(energy[0]).toBeCloseTo(.25, 4)
      expect(energy[1]).toBeLessThan(1e-7)
      for (const gain of gains) expect(gain).toBeCloseTo(1, 3)
    }
  })
}

test('a single 19 kHz split reaches its actual LR4 half-amplitude point at 48 kHz', async ({ page }) => {
  await prepareSignal(page, 16384)
  const { gains } = await impulse(page, [19000], 1)
  expect(gains[0]).toBeCloseTo(.5, 3)
})

// Measure the actual post-fader impulse response. The Side/Mid ratio
// removes common gain and phase, so an extra application is observable.
for (const mode of ['Bass Guard', 'Wide Master', 'Wide Master off', 'Vocal Air']) {
  test('Advanced signal path for ' + mode, async ({ page }) => {
    const name = mode.replace(' off', '')
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await prepareSignal(page, 16384, undefined, presets.indexOf(name))
    await reveal(page)
    await page.locator('.scope-preset').selectOption({ label: name })
    if (mode.endsWith(' off')) await page.locator('.power').click()
    if (name === 'Vocal Air') {
      for (const band of await page.locator('.width').all()) await band.press('Home')
    }
    await page.locator('[data-demo=compare] .play').click()
    const response = await page.evaluate(async frequencies => {
      const audio = await (Reflect.get(window, 'renderTest') as OfflineAudioContext).startRendering()
      const l = audio.getChannelData(0), r = audio.getChannelData(1)
      return frequencies.map(hz => {
        const w = 2 * Math.PI * hz / audio.sampleRate
        let m = 0, n = 0, s = 0, t = 0
        for (let i = 0; i < l.length; i++) {
          m += (l[i] + r[i]) * Math.cos(w * i)
          n += (l[i] + r[i]) * Math.sin(w * i)
          s += (l[i] - r[i]) * Math.cos(w * i)
          t += (l[i] - r[i]) * Math.sin(w * i)
        }
        return { hz, mid: Math.hypot(m, n) * 2, side: (s * m + t * n) / (m * m + n * n), phase: (s * n - t * m) / (m * m + n * n) }
      })
    }, [55, 90, 180, 200, 800, 3000, 12000])
    for (const { hz, mid, side, phase } of response) {
      expect(phase).toBeCloseTo(0, 3)
      if (name === 'Vocal Air') {
        // With wet Width at zero only the phase-aligned dry right impulse
        // contributes Side. Its gain compensates the separate stem trims.
        const dry = .1 * 1.48415
        expect(mid).toBeCloseTo((.9 + dry) * .97678, 3)
        expect(side).toBeCloseTo(-dry / (.9 + dry), 3)
      } else {
        const high = (cutoff: number) => 1 / (1 + (Math.tan(Math.PI * cutoff / 48000) / Math.tan(Math.PI * hz / 48000)) ** 4)
        const width = mode === 'Wide Master' ? .9 + .1 * high(180) + .25 * high(180) * high(800) * high(3000) : 1
        expect(mid).toBeCloseTo(name === 'Bass Guard' ? 1.0749 : 1.0175, 3)
        expect(side).toBeCloseTo(width * high(name === 'Bass Guard' ? 200 : 90), 3)
      }
    }
  })
}
