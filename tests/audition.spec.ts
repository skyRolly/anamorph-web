import { readFileSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'
import waveforms from '../src/demo/waveforms.json' with { type: 'json' }
import { frameWindow } from '../src/demo/mp3.ts'
import { listen } from './audio.ts'
import { settle } from './browser.ts'

const compare = '[data-demo=compare]'
const clearSolo = { name: 'Clear Band Solo', exact: true }
const open = (page: Page, name: string) => page.locator('details:has([data-demo=' + name + ']) summary')
const ready = (page: Page) => expect(page.locator('[data-demo][aria-busy=false]')).toHaveCount(3, { timeout: 12_000 })

// Compare document coordinates, even when clicking a control scrolled it into view.
const layout = (page: Page) => page.locator(
  'details summary, .multiband, .play, .choice, .scope, .seek, .bypass, .presets label, .formats',
).evaluateAll(controls => controls.map(el => {
  const { x, y, width, height } = el.getBoundingClientRect()
  return [x, height ? y + scrollY : 0, width, height].map(Math.round)
}))

test.use({ reducedMotion: 'reduce' })

for (const touch of [false, true]) test.describe(touch ? 'Phone' : 'Desktop', () => {
  test.use(touch ? { hasTouch: true, viewport: { width: 390, height: 844 } } : {})

  test('the demo import recovers after both prefetch and disclosure fail', async ({ page }) => {
    const probe = await listen(page)
    const banks: string[] = []
    page.on('requestfinished', request => { if (request.url().endsWith('.mp3')) banks.push(request.url()) })
    let attempts = 0
    await page.route('**/assets/demo-*.js', route => ++attempts <= 2
      ? route.fulfill({ status: 503, body: '' }) : route.continue())
    await page.goto('./#features')
    await expect.poll(() => attempts).toBe(1)
    if (touch) {
      await page.addStyleTag({ content: 'html { font-size: 200% }' })
      await page.locator('#expand').tap()
    } else await open(page, 'compare').click()
    const row = page.locator('details:has([data-demo=compare])')
    const retry = row.getByRole('button', { name: 'Retry' })
    await expect(retry).toBeVisible()
    await expect(row.getByRole('status')).toHaveText('Audio unavailable.')
    await page.evaluate(() => document.fonts.ready)
    const before = await layout(page)
    expect(attempts).toBe(2)
    if (touch) await retry.tap()
    else {
      await open(page, 'compare').click()
      await open(page, 'compare').click()
    }
    await ready(page)
    expect(await layout(page)).toEqual(before)
    await expect(page.locator('.demo-retry')).toHaveCount(0)
    await expect(page.locator('.demo [role=status]')).toHaveCount(3)
    expect((await probe()).starts).toHaveLength(0)
    expect(attempts).toBe(3)
    await expect.poll(() => banks.length, { timeout: 12_000 }).toBe(8)
    expect(new Set(banks).size).toBe(8)
    await page.locator(compare + ' .play').click()
    await expect.poll(async () => (await probe()).peak).toBeGreaterThan(.001)
    await expect(page.locator('.play.playing')).toHaveCount(3)
    expect((await probe()).starts).toHaveLength(1)
  })

  test('hints and long preset names never displace controls or the next section', async ({ page }) => {
    if (touch) await page.setViewportSize({ width: 320, height: 568 })
    await page.goto('./#features')
    await page.locator('#expand').click()
    await ready(page)
    await page.evaluate(() => document.fonts.ready)
    const base = await layout(page)
    const clear = page.getByRole('button', clearSolo)
    await page.locator('.solo').first().press('Enter')
    await expect(clear).toHaveText(['Band Solo', 'Band Solo'])
    expect(await layout(page)).toEqual(base)
    await page.locator('.width').first().press('Home')
    await page.locator('.solo').nth(2).press('Enter')
    await expect(clear).toHaveText(['Band Solo', 'Band Solo'])
    expect(await layout(page)).toEqual(base)
    await page.locator('.bypass').click()
    await expect(clear).toHaveCount(0)
    expect(await layout(page)).toEqual(base)
    await page.getByRole('button', { name: 'Turn off Bypass' }).click()
    expect(await layout(page)).toEqual(base)
    await clear.last().click()
    await page.locator('.power').click()
    expect(await layout(page)).toEqual(base)
    await page.getByRole('radio', { name: 'Synth Dimension' }).click()
    expect(await layout(page)).toEqual(base)
  })

  test('only closing the last playback row pauses the shared loop', async ({ page }) => {
    const probe = await listen(page)
    await page.goto('./#features')
    await page.locator('#expand').click()
    await ready(page)
    await page.locator(compare + ' .play').click()
    await expect.poll(async () => (await probe()).peak).toBeGreaterThan(.001)
    await page.locator('.bypass').click()
    await page.getByRole('button', { name: 'Turn off Bypass' }).click()
    const { starts } = await probe()
    for (const name of ['bands', 'compare']) {
      await open(page, name).click()
      const { time } = await probe()
      await expect.poll(async () => (await probe()).time).toBeGreaterThan(time + .15)
      await expect.poll(async () => (await probe()).peak).toBeGreaterThan(.001)
      await expect(page.locator('.play[aria-label^=Pause]')).toHaveCount(3)
      expect((await probe()).starts).toEqual(starts)
    }
    await open(page, 'scope').click()
    await expect(page.locator('details[open]')).toHaveCount(1) // 01 has no transport.
    await expect(page.locator('.play.playing')).toHaveCount(0)
    await expect.poll(async () => (await probe()).state).toBe('suspended')
  })

  test('Play resumes the decoded loop offline even when retrying the full bank fails', async ({ page }) => {
    const probe = await listen(page)
    const { requests, release } = await holdMix(page, 'offline')
    const demo = page.locator(compare)
    const play = demo.locator('.play')
    try {
      await page.goto('./#features')
      await open(page, 'compare').click()
      await play.click()
      await expect.poll(async () => (await probe()).peak).toBeGreaterThan(.001)
    } finally {
      release()
    }
    await expect(demo.getByRole('status')).toContainText('Only this loop')
    await play.click()
    await expect.poll(async () => (await probe()).state).toBe('suspended')
    await play.click()
    await expect.poll(async () => (await probe()).starts.length).toBe(2)
    await ready(page)
    await expect(demo.getByRole('status')).toContainText('Only this loop')
    await expect.poll(async () => (await probe()).peak).toBeGreaterThan(.001)
    await expect(play).toHaveAccessibleName(/Pause/)
    expect(requests).toEqual(['full', 'bytes=' + waveforms.ranges.mix.clips[9], 'full'])
  })

  test('the active panel exposes Bypass, edits and Solo without recalling the preset', async ({ page }) => {
    await page.goto('./#features')
    await open(page, 'compare').click()
    await ready(page)
    await page.locator('.bypass').click()
    await open(page, 'compare').click()
    await open(page, 'bands').click()
    const bands = page.locator('[data-demo=bands]')
    const width = bands.locator('.width').first()
    await width.press('Home')
    await bands.locator('.solo').first().press('Enter')
    await bands.locator('.solo').nth(2).press('Enter')
    const restore = bands.getByRole('button', { name: 'Turn off Bypass' })
    await expect(restore).toBeVisible()
    if (touch) await restore.tap()
    else await restore.press('Enter')
    await expect(bands.locator('.demo-info')).toHaveText('Wide Master')
    await expect(width).toHaveAttribute('aria-valuenow', '0')
    await open(page, 'bands').click()
    await open(page, 'scope').click()
    const scope = page.locator('[data-demo=scope]')
    await expect(scope.locator('.demo-info')).toContainText('Multiband edited')
    await expect(scope.getByRole('button', clearSolo)).toHaveText('Band Solo')
    await scope.locator('.scope-preset').selectOption('dry')
    await expect(scope.locator('.demo-info button')).toBeHidden()
    await scope.locator('.scope-preset').selectOption({ label: 'Wide Master' })
    await open(page, 'scope').click()
    await open(page, 'compare').click()
    const clear = page.getByRole('button', clearSolo)
    if (touch) await clear.tap()
    else await clear.press('Enter')
    await expect(page.locator('.solo[aria-pressed=true]')).toHaveCount(0)
    await expect(page.locator(compare + ' .demo-info')).toHaveText('Multiband edited')
    await expect(width).toHaveAttribute('aria-valuenow', '0')
    await open(page, 'bands').click()
    await bands.locator('.power').click()
    await expect(page.locator(compare + ' .demo-info')).toHaveText('Multiband off')
    await page.getByRole('radio', { name: 'Wide Master' }).click()
    await expect(page.locator(compare + ' .demo-info')).toHaveText('')
    await expect(width).toHaveAttribute('aria-valuenow', '90')
  })
})

test('Band Solo stays on one line without moving the edit notice at enlarged mobile text sizes', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 })
  await page.goto('./#features')
  await page.locator('#expand').click()
  await ready(page)
  await page.evaluate(() => document.fonts.ready)
  await page.locator('.width').first().press('Home')
  const clear = page.getByRole('button', clearSolo)
  const notices = page.getByText('Multiband edited', { exact: true })
  await expect(notices).toHaveCount(2)
  const positions = () => notices.evaluateAll(nodes => nodes.map(el => [(el as HTMLElement).offsetTop, el.clientHeight]))
  for (const size of ['100%', '125%', '150%', '200%']) {
    await page.evaluate(value => { document.documentElement.style.fontSize = value }, size)
    await settle(page)
    const before = await layout(page)
    const labels = await positions()
    await page.locator('.solo').first().press('Enter')
    await expect(clear).toHaveText(['Band Solo', 'Band Solo'])
    const buttons = await clear.evaluateAll(nodes => nodes.map(el => {
      const text = document.createRange()
      text.selectNodeContents(el)
      const box = el.getBoundingClientRect()
      const row = el.parentElement!.getBoundingClientRect()
      const label = el.previousElementSibling!.getBoundingClientRect()
      const fits = box.left >= row.left && box.right <= row.right && box.top >= row.top && box.bottom < row.bottom
        && (label.right <= box.left || label.bottom <= box.top)
      return { lines: text.getClientRects().length, cross: getComputedStyle(el, '::after').content, fits }
    }))
    for (const button of buttons) expect(button).toEqual({ lines: 1, cross: '"×"', fits: true })
    expect(await positions()).toEqual(labels)
    expect(await layout(page)).toEqual(before)
    await clear.first().click()
    await expect(clear).toHaveCount(0)
    expect(await positions()).toEqual(labels)
    expect(await layout(page)).toEqual(before)
  }
})

test('the reset buttons brighten on hover and return to their active colors', async ({ page }) => {
  await page.goto('./#features')
  await page.locator('#expand').click()
  await ready(page)
  await page.locator('.bypass').click()
  const colors = (selector: string) => page.locator(selector).evaluate(el => {
    const { color, borderColor, backgroundColor } = getComputedStyle(el)
    return [color, borderColor, backgroundColor]
  })
  const hover = await colors('.bypass')
  await page.mouse.move(5, 5)
  const active = await colors('.bypass')
  expect(hover).not.toEqual(active)
  const reset = '[data-demo=bands] .demo-info button'
  expect(await colors(reset)).toEqual(active)
  await page.locator(reset).hover()
  expect(await colors(reset)).toEqual(hover)
  await page.locator(reset).click()
  await page.locator('.solo').first().press('Enter')
  for (const name of ['scope', 'compare']) {
    const solo = '[data-demo=' + name + '] .demo-info button'
    await page.mouse.move(5, 5)
    const normal = await colors(solo)
    await page.locator(solo).hover()
    const bright = await colors(solo)
    for (const [i, color] of bright.entries()) expect(color).not.toBe(normal[i])
    await page.mouse.move(5, 5)
    expect(await colors(solo)).toEqual(normal)
  }
})

// Hold the full bank behind a gate. Serve the exact VBR bytes a static host
// would send, or simulate a host which ignores or misreports Range.
async function holdMix(page: Page, mode: 'partial' | 'ignore' | 'wrong' | 'late' | 'offline' = 'partial') {
  const file = readFileSync('src/demo/audio/mix.mp3')
  let release!: () => void
  const gate = new Promise<void>(resolve => { release = resolve })
  const requests: string[] = []
  await page.route('**/assets/mix-*.mp3', async route => {
    const range = route.request().headers().range
    requests.push(range || 'full')
    if (!range) {
      await gate
      return mode === 'offline' ? route.abort('internetdisconnected') : route.continue()
    }
    if (mode === 'ignore') return route.fulfill({ contentType: 'audio/mpeg', body: file })
    if (mode === 'late' && range === 'bytes=' + waveforms.ranges.mix.clips[9]) await gate
    const bytes = range.slice(6)
    const [from, to] = bytes.split('-').map(Number)
    const total = mode === 'wrong' ? file.length + 1 : file.length
    await route.fulfill({
      status: 206, contentType: 'audio/mpeg', body: file.subarray(from, to + 1),
      headers: { 'Content-Range': 'bytes ' + bytes + '/' + total },
    })
  })
  return { requests, release }
}

test.describe('Mobile cold start', () => {
  test.use({ hasTouch: true, viewport: { width: 390, height: 844 } })

  test('Play starts from one requested loop, blends Vocal Air in phase and never restarts on bank arrival', async ({ page }) => {
    const probe = await listen(page)
    const { requests, release } = await holdMix(page)
    const demo = page.locator(compare)
    try {
      await page.goto('./#features')
      await open(page, 'compare').tap()
      await expect(demo).toHaveAttribute('aria-busy', 'true')
      await expect.poll(() => requests).toEqual(['full'])
      await demo.locator('.play').tap()
      await expect(demo.getByRole('status')).toHaveText('Loading Full Mix…')
      await expect.poll(async () => (await probe()).peak).toBeGreaterThan(.001)
      expect(requests).toEqual(['full', 'bytes=' + waveforms.ranges.mix.clips[9]])
      await expect(demo.getByRole('status')).toBeEmpty()
      await expect(demo).toHaveAttribute('aria-busy', 'true')
      const [wide] = (await probe()).starts
      expect(wide.length).toBeLessThan(11)
      await page.getByRole('radio', { name: 'Vocal Air' }).tap()
      await expect(demo.getByRole('status')).toHaveText('Loading Vocal Air… Playing Full Mix · Wide Master')
      await expect.poll(async () => (await probe()).starts.length).toBe(3)
      const [, dry, wet] = (await probe()).starts
      expect(requests.slice(2).sort()).toEqual([0, 4].map(i => 'bytes=' + waveforms.ranges.mix.clips[i]).sort())
      expect(dry.when).toBe(wet.when)
      expect(dry.offset - dry.from).toBeCloseTo(wet.offset - wet.from, 5)
      expect(wet.offset - wet.from).toBeCloseTo((wet.when - wide.when) % 9.6, 5)
      // Returning to either side of A/B reuses its downloaded frames.
      await demo.locator('.bypass').tap()
      await expect.poll(async () => (await probe()).starts.length).toBe(4)
      await demo.locator('.bypass').tap()
      await expect.poll(async () => (await probe()).starts.length).toBe(6)
    } finally {
      release()
    }
    await ready(page)
    expect((await probe()).starts).toHaveLength(6)
    await expect.poll(async () => (await probe()).peak).toBeGreaterThan(.001)
    await demo.locator('.bypass').tap()
    expect((await probe()).starts.at(-1)!.length).toBeGreaterThan(108)
    expect(requests).toHaveLength(4)
  })

  test('cancelling the initial wait prevents late playback', async ({ page }) => {
    const probe = await listen(page)
    const { requests, release } = await holdMix(page, 'late')
    try {
      await page.goto('./#features')
      await open(page, 'bands').tap()
      const demo = page.locator('[data-demo=bands]')
      await demo.locator('.play').tap()
      await expect(demo.getByRole('status')).toHaveText('Loading Full Mix…')
      await expect.poll(() => requests.length).toBe(2)
      await expect(demo.locator('.play')).toHaveCSS('border-top-style', 'dashed')
      await demo.getByRole('button', { name: /Cancel playback/ }).tap()
      await expect(demo.getByRole('status')).toBeEmpty()
    } finally {
      release()
    }
    await ready(page)
    await settle(page)
    await expect(page.locator('.play.playing')).toHaveCount(0)
    expect((await probe()).starts).toHaveLength(0)
    await page.locator('[data-demo=bands] .play').tap()
    await expect.poll(async () => (await probe()).peak).toBeGreaterThan(.001)
    expect(requests).toHaveLength(2)
  })

  test('the last open player cancels a cold start even if another row requested it', async ({ page }) => {
    const probe = await listen(page)
    const { requests, release } = await holdMix(page, 'late')
    try {
      await page.goto('./#features')
      await open(page, 'bands').tap()
      await open(page, 'scope').tap()
      await page.locator('[data-demo=scope] .play').tap()
      await expect.poll(() => requests.length).toBe(2)
      await open(page, 'scope').tap()
      await expect(page.locator('[data-demo=bands] .play')).toHaveAccessibleName(/Cancel playback/)
      await open(page, 'bands').tap()
      await expect(page.locator('.play.playing')).toHaveCount(0)
    } finally {
      release()
    }
    await ready(page)
    await settle(page)
    expect((await probe()).starts).toHaveLength(0)
  })

  test('a newer Bypass choice wins over a late wet loop and its bank', async ({ page }) => {
    const probe = await listen(page)
    const { requests, release } = await holdMix(page, 'late')
    try {
      await page.goto('./#features')
      await open(page, 'compare').tap()
      await page.locator(compare + ' .play').tap()
      await expect.poll(() => requests.length).toBe(2)
      await page.locator('.bypass').tap()
      await expect.poll(async () => (await probe()).peak).toBeGreaterThan(.001)
      expect(requests.at(-1)).toBe('bytes=' + waveforms.ranges.mix.clips[0])
      expect((await probe()).starts[0].from).toBeCloseTo(frameWindow(-1).start, 5)
    } finally {
      release()
    }
    await ready(page)
    expect((await probe()).starts).toHaveLength(1)
    await expect(page.locator('.bypass')).toHaveAttribute('aria-pressed', 'true')
  })
})

test('a cold explicit selection gets priority but a stalled excerpt cannot block the bank', async ({ page }) => {
  const probe = await listen(page)
  await page.clock.install()
  const { requests: mix, release } = await holdMix(page)
  const drums: string[] = []
  let finish!: () => void
  const stalled = new Promise<void>(resolve => { finish = resolve })
  await page.route('**/assets/drums-*.mp3', async route => {
    const range = route.request().headers().range
    drums.push(range || 'full')
    if (range) await stalled
    await route.continue()
  })
  try {
    await page.goto('./#features')
    await open(page, 'compare').click()
    await expect.poll(() => mix).toEqual(['full'])
    await page.clock.fastForward(500)
    await page.locator(compare + ' .source').selectOption('drums')
    await expect.poll(() => drums).toEqual(['bytes=' + waveforms.ranges.drums.clips[9]])
    await page.locator(compare + ' .play').click()
    await expect(page.locator(compare).getByRole('status')).toHaveText('Loading Drums…')
    await page.clock.fastForward(4100)
    await ready(page)
    await expect.poll(async () => (await probe()).peak).toBeGreaterThan(.001)
    expect(drums).toEqual(['bytes=' + waveforms.ranges.drums.clips[9], 'full'])
  } finally {
    finish()
    release()
  }
  await settle(page)
  expect((await probe()).starts).toHaveLength(1)
})

for (const mode of ['ignore', 'wrong'] as const) {
  test('Play falls back to the shared full bank when range handling is ' + (mode === 'ignore' ? 'absent' : 'incorrect'), async ({ page }) => {
    const probe = await listen(page)
    const { requests, release } = await holdMix(page, mode)
    try {
      await page.goto('./#features')
      await open(page, 'compare').click()
      const response = page.waitForResponse(r => !!r.request().headers().range)
      await page.locator(compare + ' .play').click()
      await response
      await settle(page)
      expect((await probe()).starts).toHaveLength(0)
    } finally {
      release()
    }
    await ready(page)
    await expect.poll(async () => (await probe()).peak).toBeGreaterThan(.001)
    expect(requests).toEqual(['full', 'bytes=' + waveforms.ranges.mix.clips[9]])
    expect((await probe()).starts).toHaveLength(1)
  })
}

test('warm switches keep the preset grid still but report a stalled decoder', async ({ page }) => {
  const probe = await listen(page)
  await page.setViewportSize({ width: 390, height: 844 })
  let finished = 0
  page.on('requestfinished', request => { if (request.url().endsWith('.mp3')) finished++ })
  await page.goto('./#features')
  await expect.poll(() => finished, { timeout: 12_000 }).toBe(8)
  await page.locator('#expand').click()
  await ready(page)
  const demo = page.locator(compare)
  await demo.locator('.play').click()
  const before = await layout(page)
  const delta = await demo.locator('.source').evaluate((el: HTMLSelectElement) => {
    const gate = new Promise<void>(resolve => Reflect.set(window, 'resumeDecoder', resolve))
    OfflineAudioContext.prototype.decodeAudioData = new Proxy(OfflineAudioContext.prototype.decodeAudioData, {
      async apply(fn, ctx, args) {
        await gate
        return Reflect.apply(fn, ctx, args)
      },
    })
    const top = () => document.querySelector('.presets')!.getBoundingClientRect().top + window.scrollY
    const before = top()
    el.value = 'percussion'
    el.dispatchEvent(new Event('change', { bubbles: true }))
    return top() - before
  })
  expect(delta).toBe(0)
  await expect(demo.getByRole('status')).toHaveText('Loading Percussion… Playing Full Mix · Wide Master')
  expect(await layout(page)).toEqual(before)
  await expect.poll(async () => (await probe()).peak).toBeGreaterThan(.001)
  for (const button of await page.locator('.play').all()) {
    await expect(button).toHaveAccessibleName(/Pause/)
    await expect(button).toHaveCSS('border-top-style', 'solid')
  }
  await page.evaluate(() => Reflect.get(window, 'resumeDecoder')())
  await ready(page)
  await expect(demo.getByRole('status')).toBeEmpty()
  expect(await layout(page)).toEqual(before)
})

test('immediate Play after a preset change skips superseded offline analysis', async ({ page }) => {
  const probe = await listen(page)
  await page.goto('./#features')
  await open(page, 'compare').click()
  await ready(page)
  const renders = await page.locator(compare).evaluate(async demo => {
    let count = 0
    const render = OfflineAudioContext.prototype.startRendering
    OfflineAudioContext.prototype.startRendering = function () {
      count++
      return render.call(this)
    }
    demo.querySelector<HTMLInputElement>('.presets input')!.click()
    demo.querySelector<HTMLButtonElement>('.play')!.click()
    await Promise.resolve()
    return count
  })
  expect(renders).toBe(0)
  await expect.poll(async () => (await probe()).peak).toBeGreaterThan(.001)
  expect((await probe()).starts).toHaveLength(1)
})
