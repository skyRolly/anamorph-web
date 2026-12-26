import { createHash } from 'node:crypto'
import { test, expect, type Page } from '@playwright/test'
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
    await expect(control).toHaveAccessibleName(`Download Anamorph for ${platform}`)
    await expect(control).toBeInViewport({ ratio: 1 })
    const url = release.downloads[platform]
    if (url) {
      await expect(control).toHaveRole('link')
      await expect(control).toHaveAttribute('href', new URL(url).href)
      await expect(control).not.toHaveAttribute('download')
    } else {
      await expect(control).toBeDisabled()
      await expect(control).not.toHaveAttribute('href')
      await expect(control).toHaveAccessibleDescription(/unavailable in this preview/)
    }
  }
  if (platforms.every(p => !release.downloads[p])) {
    await expect(page.getByText('Downloads are unavailable in this preview.', { exact: true })).toBeInViewport()
  }
  await expect(page.locator('.icon')).toBeInViewport({ ratio: 1 })
  await expect(page.locator('.icon')).toHaveCSS('opacity', '1')
  await expect(page.locator('.icon')).toHaveCSS('transform', 'none')
  expect(await page.locator('.icon').evaluate((img: HTMLImageElement) =>
    [img.naturalWidth, img.naturalHeight])).toEqual([1024, 1024])
}

test('preview identity, local assets, B0 reveal, downloads and navigation', async ({ page, baseURL }, info) => {
  const root = new URL('./', baseURL).href
  const errors: string[] = []
  const resources = new Set<string>()
  page.on('pageerror', error => errors.push(error.message))
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()) })
  page.on('requestfailed', request => errors.push(`${request.url()} ${request.failure()?.errorText}`))
  page.on('response', response => {
    const type = response.request().resourceType()
    const mime = response.headers()['content-type'] || ''
    if (!response.ok() || !response.url().startsWith(root) ||
        (type === 'script' && !/javascript/.test(mime)) || (type === 'stylesheet' && !mime.includes('text/css')) ||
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
  await expect(page.locator('input[type=range], #study, #features :is(svg,canvas,img)')).toHaveCount(0)

  const light = () => page.locator('canvas').evaluate((canvas: HTMLCanvasElement) => {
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
  await expect(page.locator('.example dd')).toHaveText(['Velvet Noise', '80%', '60%', '115%', '112%', '90%', '125%', '90 Hz'])
  await page.locator('.settings summary').click()
  await expect(page.locator('.settings p')).toBeVisible()
  await page.getByRole('button', { name: 'Collapse all' }).click()
  await expect(page.locator('.measure > details[open]')).toHaveCount(0)
  await page.getByRole('link', { name: 'Back to top' }).click()
  await expect(page.locator('.masthead')).toBeInViewport()
  await page.getByRole('link', { name: 'Features' }).click()
  await expect(page).toHaveURL(root + '#features')
  expect(errors, `Unexpected errors at ${root}`).toEqual([])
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
    await expect(page.locator('.example p')).toHaveText(['Factory presetMono To Stereo', 'Factory presetWide Master'])
    await expect(page.locator('.example dt')).toHaveText([
      'Algorithm', 'Amount', 'Density', 'Width', 'Global Width', 'Low band', 'High band', 'Mono Maker',
    ])
    await expect(page.locator('.example dd')).toHaveText(['Velvet Noise', '80%', '60%', '115%', '112%', '90%', '125%', '90 Hz'])
  } finally {
    await page.close()
  }
})
