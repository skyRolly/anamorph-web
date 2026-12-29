// Rebuild the link preview locally with `node scripts/share.ts`. Only the
// finished image goes through Vite. Opening the site never renders this card.
import { existsSync, readFileSync } from 'node:fs'
import { chromium } from '@playwright/test'

function asset(path: string, type: string) {
  return `data:${type};base64,${readFileSync(path).toString('base64')}`
}

const font = (name: string) =>
  asset(`node_modules/@fontsource-variable/${name}/files/${name}-latin-wght-normal.woff2`, 'font/woff2')
const icon = asset('src/approved/anamorph-rounded-1024.png', 'image/png')
const executablePath = process.env.CHROMIUM_PATH ?? (existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined)
const browser = await chromium.launch({ executablePath })
try {
  const page = await browser.newPage({ viewport: { width: 1200, height: 630 } })
  await page.setContent(`<!doctype html>
    <html lang="en">
    <meta charset="utf-8">
    <style>
      @font-face { font-family: Geist; font-weight: 100 900; src: url(${font('geist')}) }
      @font-face { font-family: Space; font-weight: 300 700; src: url(${font('space-grotesk')}) }
      body {
        margin: 0; height: 100vh; display: grid; justify-items: center; align-content: center;
        background: radial-gradient(ellipse 76% 112% at 50% 31%, #0e2434, #091624 35%, #050c17 71%, #030812);
        font: 380 36px/1.15 Geist; color: #b4d9e8;
      }
      header { position: absolute; top: 46px; left: 60px; font: 650 34px Space; letter-spacing: -.058em; color: #e3effa }
      span { font-weight: 420; letter-spacing: -.055em; color: #b9d8ea }
      img { filter: drop-shadow(0 12px 30px #01061065) }
      h1 { margin: 13px 0 10px; font-size: 110px; font-weight: 288; letter-spacing: -.055em; color: #eef5fc }
      p { margin: 0; letter-spacing: .012em }
    </style>
    <header>Rolly<span>Tech</span></header>
    <img src="${icon}" width="315" height="315" alt="">
    <h1>Anamorph</h1>
    <p>Stereo imaging plug-in</p>`)
  await page.evaluate(async () => {
    await Promise.all([document.fonts.ready, document.images[0].decode()])
    if ([...document.fonts].some(f => f.status !== 'loaded')) throw new Error('Missing card font')
  })
  await page.screenshot({ path: 'src/approved/anamorph-share.png' })
} finally {
  await browser.close()
}
