// Local visual QA only. This separate entry point is never imported by Vite.
import { existsSync } from 'node:fs'
import { copyFile, mkdir, writeFile } from 'node:fs/promises'
import { preview } from 'vite'
import { chromium } from '@playwright/test'

const captures = 'test-results/captures/chromium'
const desktop = 'screens/1440x900'
const phone = 'screens/390x844'
// The supplied desktop numbering starts at Stereo. Only the original
// Mono frame predates the reveal brief. Never replace a missing reference.
const moments = [
  ['01-mono', '0.000', 'Mono', 'One source.'],
  ['02-stereo', '0.320', 'Stereo', 'The two complete horizons pause.'],
  ['03-lens', '0.471', 'Narrow lens', 'The outer light recedes along the same circles.'],
  ['04-contact', '0.500', 'Contact', 'The rims touch on the center axis.'],
  ['05-slit', '0.551', 'Open slit', 'The glint follows the growing gap.'],
  ['06-mark', '0.645', 'Unframed B0', 'Registered light at the full size.', '01'],
  ['08-enclosure', '0.735', 'Enclosure', 'The upper-left lip resolves around the same light.'],
  ['09-zoom', '0.804', 'Receding icon', 'The entire square scales uniformly.'],
  ['10-name', '0.886', 'Product name', 'The title appears below the icon.'],
  ['19-enabled-fixture', 'Fixture', 'Enabled downloads', 'Local fixtures only. No installer URLs ship.', '02'],
  ['20-hover-fixture', 'Fixture', 'Windows hover', 'Desktop pointer over a local fixture.'],
  ['11-downloads', '1.000', 'Downloads', 'The current preview state.', '03'],
  ['12-features', 'Index', 'Features', 'All four summaries and the target formats.', '04'],
  ['21-width-hover', 'Row 01', 'Create width.', 'Desktop pointer on the first summary.'],
  ['14-algorithms', 'Row 01', 'Algorithms', 'The four widening algorithms.'],
  ['22-bands-hover', 'Row 02', 'Shape each band.', 'Desktop pointer on the second summary.'],
  ['15-multiband', 'Row 02', 'Multiband', 'The interactive crossover editor.'],
]
const additional = [
  [desktop, 'overlay-0.435-2x', 'Circles at 0.435'], [desktop, 'overlay-0.455-2x', 'Circles at 0.455'],
  [desktop, '07-lip', 'First lip'], [desktop, '13-horizon', 'Closing horizon'],
  [desktop, '16-all-details', 'Expanded desktop'], [phone, '16-all-details', 'Expanded phone'],
  [desktop, '25-vectorscope', 'Vectorscope'], [phone, '25-vectorscope', 'Vectorscope on phone'],
  [desktop, '26-compare', 'Preset comparison'], [phone, '26-compare', 'Preset comparison on phone'],
  [phone, '17-reduced-motion', 'Reduced motion'], [phone, '18-no-js', 'No JavaScript'],
  [phone, '20-partial-fixture', 'Partial fixture'], [desktop, '21-zoom-200-downloads', '200% zoom'],
]

if (!existsSync(captures + '/1440x900/12-features.png')) throw new Error('Run npm run test:browser first.')
for (const dir of ['frames', desktop, phone]) await mkdir('review/' + dir, { recursive: true })
await copyFile('node_modules/@fontsource-variable/geist/files/geist-latin-wght-normal.woff2', 'review/geist.woff2')
await copyFile('public/Geist-LICENSE.txt', 'review/Geist-LICENSE.txt')

async function shot(dir: string, file: string) {
  const path = dir + '/' + file + '.png'
  await copyFile(path.replace('screens', captures), 'review/' + path)
  return path
}
const image = (url: string, alt: string) => `<a href="${url}"><img src="${url}" alt="${alt}"></a>`
const rows: string[] = []
for (const [i, [file, p, name, note, phoneId]] of moments.entries()) {
  const ref = i ? 'desktop-' + String(i).padStart(2, '0') : 'mono'
  const source = i ? 'reference/reveal/frames/' + ref + '.png' : 'reference/frames/01.png'
  await copyFile(source, 'review/frames/' + ref + '.png')
  const views = [
    image('frames/' + ref + '.png', 'Reference ' + name),
    image(await shot(desktop, file === '14-algorithms' ? '23-algorithms-pointer'
      : file === '15-multiband' ? '24-multiband-pointer' : file), 'Desktop ' + name),
  ]
  if (phoneId) {
    const reference = 'frames/phone-' + phoneId + '.png'
    await copyFile('reference/reveal/' + reference, 'review/' + reference)
    views.push(image(reference, 'Phone reference ' + name))
  }
  // There is no hover state on touchscreens.
  if (!file.includes('hover')) views.push(image(await shot(phone, file), 'Phone ' + name))
  rows.push(`<section>
    <div class="row"><span>${p}</span><h2>${name}</h2><p>${note}</p>
      <button type="button" aria-label="Overlay desktop and reference for ${name}">Overlay desktop</button>
      ${phoneId ? '<button type="button" class="phone">Overlay phone</button>' : ''}</div>
    <div class="images">${views.join('')}</div>
  </section>`)
}
const links = []
for (const [dir, file, text] of additional) links.push(`<a href="${await shot(dir, file)}">${text}</a>`)

const html = `<!doctype html><html lang="en"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex,nofollow">
<title>Anamorph · Visual review</title>
<style>
@font-face{font-family:Geist;src:url(geist.woff2)}
*{box-sizing:border-box}
body{font:16px/1.5 Geist,Arial,sans-serif;background:#0f131a;color:#edf2fa;margin:auto;padding:32px 3.25vw;max-width:1850px}
p,h1,h2{margin:0;font-weight:390}
h1{letter-spacing:-.04em;font-weight:320;font-size:38px}
h2{font-size:22px;letter-spacing:-.02em}
header,.row,.tools,footer{display:flex;align-items:center;gap:22px;flex-wrap:wrap}
header{justify-content:space-between;padding-bottom:28px}
span,.head{font-size:13px;font-weight:500;text-transform:uppercase;letter-spacing:.13em;color:#93d4e8}
p{color:#b9c4d3;font-size:15px}
a,button{color:#9ddff1;text-decoration:none}
button{font:inherit;background:transparent;border:0;min-height:44px;cursor:pointer;padding:0}
button:hover,a:hover{text-decoration:underline}
button:focus-visible,a:focus-visible,input:focus-visible{outline:2px solid #35d0c0;outline-offset:4px}
.row{margin:12px 0}
.row span{font-variant-numeric:tabular-nums;font-size:13px;min-width:120px}
.row button{font-size:14px}
.row button:first-of-type{margin-left:auto}
.images a:nth-child(3):last-child{grid-column:4}
dialog.phone{width:min(95vw,42vh)}
.images,.head{display:grid;grid-template-columns:1fr 1fr .2888fr .2888fr;gap:14px}
.head{padding-block:9px 16px;border-bottom:1px solid #33404d}
img{display:block;width:100%}
section{padding-bottom:24px;border-bottom:1px solid #33404d}
footer{padding-block:22px 8px;font-size:15px}
dialog{background:#0c141f;color:#edf2fa;padding:18px;border:1px solid #33404d;width:min(95vw,1520px,140vh);max-height:98vh}
dialog::backdrop{background:#030811ec}
.tools{margin-top:10px}
.tools input{flex:1;accent-color:#35d0c0;min-width:80px}
.tools button{margin-left:12px}
.blend{display:grid}
.blend img{grid-area:1 / 1}
@media(max-width:950px){
  .head{display:none}
  .row,.tools,header,footer{gap:10px}
  .row p{order:1;flex:0 0 100%}
  .images{grid-template-columns:1fr 1fr;gap:6px}
  .images a:nth-child(3):last-child{grid-column:auto}
  h1{font-size:30px}
  h2{font-size:18px}
  .row span{min-width:0;font-size:11px}
  .tools span{font-size:10px}
}
</style></head>
<body>
<header><h1>Anamorph <span> &nbsp; / &nbsp; Visual review</span></h1>
<p>Chromium · 1440 × 900 and emulated 390 × 844. Select a still to open it at native resolution.</p></header>
<footer><span>More views</span>${links.join(' ')}</footer>
<main>
  <div class="head"><div>Desktop reference</div><div>Desktop render</div><div>Phone reference</div><div>Phone render</div></div>
  ${rows.join('\n')}
</main>
<dialog aria-label="Compare the reference with the render">
  <div class="blend"><img alt="Reference"><img alt="Browser render"></div>
  <div class="tools"><span>Reference</span><input type="range" aria-label="Render opacity" min="0" max="100" value="50">
    <span>Render</span><button type="button">Close</button></div>
</dialog>
<script>
const dialog=document.querySelector('dialog'), slider=dialog.querySelector('input'), layers=dialog.querySelectorAll('img')
const blend=()=>layers[1].style.opacity=slider.valueAsNumber/100
document.querySelectorAll('section button').forEach(button=>{
  button.onclick=()=>{
    const images=button.closest('section').querySelectorAll('img')
    const phone=button.classList.contains('phone')
    dialog.classList.toggle('phone',phone)
    layers.forEach((layer,i)=>layer.src=images[(phone?2:0)+i].src)
    slider.value='50'
    blend()
    dialog.showModal()
    slider.focus()
  }
})
slider.oninput=blend
dialog.querySelector('button').onclick=()=>dialog.close()
</script></body></html>`
await writeFile('review/index.html', html)
const executablePath = process.env.CHROMIUM_PATH ?? (existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined)
const browser = await chromium.launch({ executablePath })
const server = await preview({ configFile: false, build: { outDir: 'review' }, preview: { host: '127.0.0.1', port: 4182 } })
try {
  const page = await browser.newPage({ viewport: { width: 1640, height: 1000 } })
  await page.goto(server.resolvedUrls!.local[0])
  await page.evaluate(() => document.fonts.ready)
  await page.evaluate(() => Promise.all(Array.from(document.images).filter(img => img.src).map(img => img.decode())))
  await page.screenshot({ path: 'review/comparison.png', fullPage: true })
  await page.getByRole('button', { name: /overlay.*B0/i }).click()
  await page.keyboard.press('End')
  if (await page.locator('.blend img').last().evaluate(img => getComputedStyle(img).opacity) !== '1') {
    throw new Error('The comparison overlay is unavailable.')
  }
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: 'Overlay phone' }).first().click()
  await page.locator('.blend img').last().evaluate((img: HTMLImageElement) => img.decode())
  await page.keyboard.press('Escape')
  console.log('Open review/index.html for the visual comparison or review/comparison.png for the contact sheet.')
} finally {
  await Promise.all([browser.close(), server.close()])
}
