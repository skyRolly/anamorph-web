import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { test, expect, type Page } from '@playwright/test'
import { pagesTarget } from '../scripts/pages-target.ts'
import { presets, sources } from '../src/demo/catalog.ts'
import { platforms, release } from '../src/release.ts'
import { move, settle } from './browser.ts'

async function checkDownloads(page: Page) {
  await expect(page.getByRole('heading', { level: 1 })).toHaveAccessibleName(/Anamorph.*Stereo imaging plug-in/)
  await expect(page.locator('h1')).toBeInViewport({ ratio: 1 })
  await expect(page.locator('h1')).toHaveCSS('opacity', '1')
  await expect(page.locator('.motto')).toHaveText('Precise. Essential. Unbound.')
  await expect(page.locator('.motto')).toHaveCSS('opacity', '1')
  await expect(page.locator('.actions')).toHaveCSS('opacity', '1')
  await expect(page.locator('.actions')).not.toHaveAttribute('inert')
  await expect(page.locator('.installer')).toHaveText([...platforms])
  for (const [i, platform] of platforms.entries()) {
    const control = page.locator('.installer').nth(i)
    await expect(control).toBeInViewport({ ratio: 1 })
    await expect(control.locator('svg.os:first-child')).toBeVisible()
    await expect(control).toHaveRole('link')
    await expect(control).not.toHaveAttribute('download')
    const url = release.downloads[platform]
    if (url) {
      await expect(control).toHaveAccessibleName('Download Anamorph for ' + platform)
      await expect(control).toHaveAttribute('href', new URL(url).href)
    } else {
      await expect(control).toHaveAccessibleName(platform + ' formats')
      await expect(control).toHaveAttribute('href', '#formats-' + platform)
      await expect(page.locator('#formats-' + platform + ' dt')).toHaveText(platform)
    }
  }
  await expect(page.locator('#availability, .installer:disabled')).toHaveCount(0)
  await expect(page.locator('.icon')).toBeInViewport({ ratio: 1 })
  await expect(page.locator('.icon')).toHaveCSS('opacity', '1')
  await expect(page.locator('.icon')).toHaveCSS('transform', 'none')
  expect(await page.locator('.icon').evaluate((img: HTMLImageElement) =>
    [img.naturalWidth, img.naturalHeight])).toEqual([1024, 1024])
}

test('preview identity, local assets, B0 reveal, downloads and navigation', async ({ page, baseURL }, info) => {
  const root = new URL('./', baseURL).href
  const errors: string[] = []
  const banks: string[] = []
  const resources = new Set<string>()
  page.on('requestfinished', request => {
    const bank = request.url().match(/\/assets\/(\w+)-[\w-]+\.mp3$/)
    if (bank) banks.push(bank[1])
  })
  page.on('pageerror', error => errors.push(error.message))
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()) })
  page.on('requestfailed', request => errors.push(`${request.url()} ${request.failure()?.errorText}`))
  page.on('response', response => {
    const type = response.request().resourceType()
    const mime = response.headers()['content-type'] || ''
    if (!response.ok() || !response.url().startsWith(root) ||
        (type === 'script' && !/javascript/.test(mime)) || (type === 'stylesheet' && !mime.includes('text/css')) ||
        (response.url().endsWith('.mp3') && !mime.startsWith('audio/')) ||
        (type === 'image' && !mime.startsWith('image/'))) {
      errors.push(`${response.status()} ${mime} ${response.url()}`)
    }
    resources.add(type)
  })

  const icon = page.waitForResponse(res => /\/assets\/anamorph-rounded-1024-[\w-]{8}\.png$/.test(res.url()))
  const response = await page.goto('./')
  expect(response?.status(), root).toBe(200)
  await expect(page).toHaveURL(root)
  await expect(page).toHaveTitle('Anamorph — Stereo imaging plug-in by RollyTech')
  await expect(page.locator('meta[name=robots]')).toHaveAttribute('content', 'noindex, nofollow')
  const commit = info.config.metadata.commit
  if (commit) await expect(page.locator('meta[name=anamorph-commit]'), root).toHaveAttribute('content', commit)
  expect(createHash('sha256').update(await (await icon).body()).digest('hex')).toBe(
    'b7dd6efd377125a08360f1ce2bf5c82450bf05932d70a7c957f329b73bc29b0e')

  await page.evaluate(() => document.fonts.ready)
  expect(await page.evaluate(() => [...document.fonts].some(f => f.family === 'Geist' && f.status === 'loaded'))).toBe(true)
  expect([...resources]).toEqual(expect.arrayContaining(['script', 'stylesheet', 'font', 'image']))
  await expect(page.locator('.opening')).toHaveClass(/motion/)
  await expect(page.locator('.stage')).toHaveCSS('position', 'sticky')
  await expect(page.locator('svg.still')).toHaveCount(2)
  await expect(page.locator('nav svg')).toBeVisible()
  await expect(page.locator('.category')).toHaveText('Stereo imaging plug-in')
  await expect(page.locator('.category')).toBeInViewport()
  await expect(page.locator('#study, #features :is(svg,img), #features canvas:visible')).toHaveCount(0)
  await expect(page.locator('.wordmark')).toHaveText(['RollyTech', 'RollyTech'])
  await expect(page.locator('.credit')).toHaveCSS('font-family', /Space Grotesk/)

  const light = () => page.locator('.stage canvas').evaluate((canvas: HTMLCanvasElement) => {
    const { width, height } = canvas
    const rgba = canvas.getContext('2d')!.getImageData(0, 0, width, height).data
    let bright = 0, waist = 0
    for (let i = 0; i < rgba.length; i += 4) {
      if (rgba[i + 2] * rgba[i + 3] <= 100 * 255) continue
      bright++
      if (Math.abs(i / 4 % width - width / 2) < 42 && Math.abs(i / 4 / width - 374) < 24) waist++
    }
    return { bright, waist }
  })
  await move(page, 0)
  const mono = await light()
  expect(mono.bright).toBeGreaterThan(100)
  await expect(page.locator('.actions')).toHaveAttribute('inert', '')
  await move(page, 0.32)
  await expect(page.locator('.stereo .words')).toHaveCSS('opacity', '1')
  expect((await light()).bright).not.toBe(mono.bright)
  await move(page, 0.5)
  const contact = await light()
  expect(contact.waist).toBeGreaterThan(50)
  await move(page, 0.645)
  const mark = await light()
  expect(mark.waist).toBeGreaterThan(300)
  expect(mark.bright).toBeGreaterThan(1000)
  await expect(page.locator('.conclusion')).toHaveCSS('opacity', '1')
  await move(page, 0.8)
  const large = await page.locator('.icon').boundingBox()
  await expect(page.locator('.icon')).toHaveCSS('opacity', '1')
  await move(page, .94)
  await expect(page.locator('.actions')).toHaveAttribute('inert', '')
  await move(page, .955)
  await expect(page.locator('.actions')).not.toHaveAttribute('inert')
  await expect(page.locator('.actions')).not.toHaveCSS('opacity', '1')
  await move(page, 1)
  await checkDownloads(page)
  expect(large!.width).toBeGreaterThan((await page.locator('.icon').boundingBox())!.width)
  expect((await light()).bright).toBe(0)
  await move(page, 0.5)
  expect(await light()).toEqual(contact)

  await page.goto('./#download')
  await settle(page)
  await checkDownloads(page)
  await page.goto('./#features')
  await expect(page.locator('#features-title')).toBeInViewport()
  await page.getByRole('button', { name: 'Expand all' }).click()
  await expect(page.locator('.measure > details[open]')).toHaveCount(4)
  await expect(page.locator('.algorithms dt')).toHaveText(['Haas', 'Velvet Noise', 'Chorus', 'Dimensional'])
  await expect(page.locator('.presets span')).toHaveText(presets)
  await expect(page.locator('.scope-preset option')).toHaveText([...presets, 'Bypass'])
  await expect(page.locator('[data-demo][aria-busy=false]')).toHaveCount(3, { timeout: 25_000 })
  await expect(page.locator('.demo [role=status]')).toHaveText(['', '', ''])
  await expect(page.locator('.scope')).toBeVisible()
  const split = page.getByRole('slider', { name: 'Split 2 frequency' })
  await expect(split).toHaveAttribute('aria-valuenow', '800')
  await split.press('ArrowRight')
  await expect(split).not.toHaveAttribute('aria-valuenow', '800')
  await page.locator('.scope-preset').selectOption({ label: 'Drum Spread' })
  await expect(page.getByRole('radio', { name: 'Drum Spread' })).toBeChecked()
  await expect(split).toHaveAttribute('aria-valuenow', '800')
  const low = page.getByRole('slider', { name: 'Band 1 width' })
  await low.press('Home')
  await page.getByRole('radio', { name: 'Bass Guard' }).check()
  await expect(page.locator('.scope-preset option:checked')).toHaveText('Bass Guard')
  await expect(low).toHaveAttribute('aria-valuenow', '100')
  await page.locator('[data-demo=compare] .play').click()
  await expect(page.locator('.play.playing[aria-label^=Pause]')).toHaveCount(3)
  await split.press('Enter')
  await page.locator('.frequency').press('Escape')
  await low.press('ArrowUp')
  await expect(low).toHaveAttribute('aria-valuenow', '101')
  await expect(page.locator('.scope-preset option:checked')).toHaveText('Bass Guard')
  await expect(page.getByRole('radio', { name: 'Bass Guard' })).toBeChecked()
  await page.locator('[data-demo=bands] .play').click()
  await expect(page.locator('.play[aria-label^=Play]')).toHaveCount(3)
  await expect(page.locator('.demo [role=status]')).toHaveText(['', '', ''])
  await page.getByRole('button', { name: 'Collapse all' }).click()
  await expect(page.locator('.measure > details[open]')).toHaveCount(0)
  await page.getByRole('link', { name: 'Back to top' }).click()
  await expect.poll(() => page.evaluate(() => scrollY)).toBe(0)
  await page.getByRole('link', { name: 'Features' }).click()
  await expect(page).toHaveURL(root + '#features')
  await expect(page.locator('#features-title')).toBeInViewport()
  await expect.poll(() => banks.slice().sort(), { timeout: 20_000 }).toEqual(Object.keys(sources).sort())
  expect(errors, `Unexpected errors at ${root}`).toEqual([])
})

test('the project serves the share image, favicon and mobile Features navigation', async ({ page, baseURL }, info) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('./#features')
  const root = new URL('./', baseURL)
  const card = (await page.locator('[property="og:image"]').getAttribute('content'))!
  const icon = (await page.locator('link[rel=icon]').getAttribute('href'))!
  const commit = info.config.metadata.commit
  const address = commit ? pagesTarget().url : root
  if (commit) {
    await expect(page.locator('meta[name=anamorph-commit]')).toHaveAttribute('content', commit)
    await expect(page.locator('[property="og:url"]')).toHaveAttribute('content', address.href)
    expect(card).toBe(new URL(card, address).href)
  }
  if (release.canonical) await expect(page.locator('link[rel=canonical]')).toHaveAttribute('href', new URL(release.canonical).href)
  else await expect(page.locator('link[rel=canonical]')).toHaveCount(0)
  for (const [link, name] of [[card, 'anamorph-share'], [icon, 'anamorph-32']]) {
    const href = new URL(link, address)
    expect(href.href.startsWith(address.href + 'assets/' + name + '-')).toBe(true)
    // Test the same fingerprinted bytes locally before Pages publishes them.
    const res = await page.request.get(new URL(href.pathname, root).href, { maxRedirects: 0 })
    expect(res.status()).toBe(200)
    expect(res.headers()['content-type']).toContain('image/png')
    expect((await res.body()).equals(readFileSync('src/approved/' + name + '.png'))).toBe(true)
  }
  await expect(page.locator('nav .jump')).toHaveText(['Features'])
  await expect(page.locator('#demo, [href="#demo"], .demo-tag')).toHaveCount(0)
  await expect(page.locator('details[open]')).toHaveCount(0)
  await page.locator('details:has([data-demo=compare]) summary').click()
  await expect(page.locator('details[open]')).toHaveCount(1)
  await expect(page.locator('[data-demo=compare] .play')).toHaveAccessibleName('Play preset comparison')
  await page.locator('[data-demo=compare] .play').scrollIntoViewIfNeeded()
  await expect(page.locator('[data-demo=compare] .play')).toBeInViewport({ ratio: 1 })
  await expect(page.locator('footer a[href="#download"]')).toHaveText('Download')
  await page.locator('footer a[href="#download"]').click()
  await expect(page).toHaveURL(root.href + '#download')
  await checkDownloads(page)
})

test('the project subpath delivers real fallback art and native product details without JS', async ({ browser, baseURL }, info) => {
  const page = await browser.newPage({ baseURL, javaScriptEnabled: false, viewport: { width: 390, height: 844 } })
  try {
    await page.goto('./#download')
    const sha = info.config.metadata.commit
    if (sha) await expect(page.locator('meta[name=anamorph-commit]')).toHaveAttribute('content', sha)
    await expect(page.locator('.mono svg, .stereo svg')).toHaveCount(2)
    await expect(page.locator('.mark img.still')).toBeVisible()
    await checkDownloads(page)
    await page.goto('./#features')
    for (const summary of await page.locator('.measure > details > summary').all()) await summary.click()
    await expect(page.locator('.algorithms dt')).toHaveText(['Haas', 'Velvet Noise', 'Chorus', 'Dimensional'])
    await expect(page.locator('.measure > details[open]')).toHaveCount(4)
    await expect(page.locator('.demo:visible, canvas:visible')).toHaveCount(0)
    await expect(page.locator('#demo, [href="#demo"], .demo-tag')).toHaveCount(0)
    await expect(page.locator('.summary').nth(1)).toHaveText('Independent width control across the spectrum.')
    await expect(page.locator('.detail').nth(3)).toContainText('Start with one of ten factory presets')
  } finally {
    await page.close()
  }
})
