// Local visual QA only. This separate entry point is never imported by Vite.
import { existsSync } from 'node:fs'
import { copyFile, cp, mkdir, writeFile } from 'node:fs/promises'
import { preview } from 'vite'
import { chromium } from '@playwright/test'

const captures = 'test-results/captures/chromium'
const desktop = 'screens/1440x900'
const phone = 'screens/390x844'
const moments = [
  ['01-mono', '0.00', 'Mono', 'One continuous horizon fills 89.6% of the phone width.'],
  ['02-stereo', '0.43', 'Stereo', 'Both circles remain whole. The phone sets “Two horizons.” on two lines.'],
  ['03-lens', '0.64', 'Narrow lens', 'The desktop lens is about 84 px wide. On the phone the outer rims pass beyond the edges.'],
  ['04-mark', '0.85', 'B0 mark', 'The same two asymmetric paths scale together. The light source sits just right of center.'],
  ['05-field', '1.00', 'Stereo field', 'Three rings and the same axes frame a new, deterministic stereo example.'],
]

if (!existsSync(captures + '/1440x900/06-features.png')) throw new Error('Run npm run test:browser first.')
await mkdir('review/frames', { recursive: true })
await cp(captures, 'review/screens', { recursive: true })
for (const [file] of moments) {
  const name = file.slice(0, 2) + '.png'
  await copyFile('reference/frames/' + name, 'review/frames/' + name)
}
await copyFile('node_modules/@fontsource-variable/geist/files/geist-latin-wght-normal.woff2', 'review/geist.woff2')
await copyFile('public/Geist-LICENSE.txt', 'review/Geist-LICENSE.txt')

const image = (url: string, alt: string) => `<a href="${url}"><img src="${url}" alt="${alt}"></a>`
const rows = moments.map(([file, p, name, note]) => {
  const number = file.slice(0, 2)
  return `<section>
    <div class="row"><span>${number} &nbsp; / &nbsp; p = ${p}</span><h2>${name}</h2><p>${note}</p>
      <button type="button" aria-label="Overlay desktop and reference for ${name}">Overlay</button></div>
    <div class="images">
      ${image('frames/' + number + '.png', 'Reference ' + name)}
      ${image(desktop + '/' + file + '.png', 'Desktop ' + name)}
      ${image(phone + '/' + file + '.png', 'Phone ' + name)}
    </div>
  </section>`
}).join('\n')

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
.row button{margin-left:auto;font-size:14px}
.images,.head{display:grid;grid-template-columns:1fr 1fr .2888fr;gap:14px}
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
  .images{grid-template-columns:1fr .563fr;gap:6px}
  .images a:last-child{grid-area:1/2/3}
  h1{font-size:30px}
  h2{font-size:18px}
  .row span{min-width:0;font-size:11px}
  .tools span{font-size:10px}
}
</style></head>
<body>
<header><h1>Anamorph <span> &nbsp; / &nbsp; Visual review</span></h1>
<p>Chromium · All five reference stills are desktop-sized. The phone view is emulated.</p></header>
<main>
  <div class="head"><div>Supplied still · 1440 × 900</div><div>Desktop · 1440 × 900</div><div>Phone · 390 × 844</div></div>
  ${rows}
</main>
<footer><span>More views</span>
<a href="${desktop}/06-features.png">Features</a><a href="${phone}/06-features.png">Mobile features</a>
<a href="${desktop}/14-features-expanded.png">All details</a><a href="${phone}/08-width-000.png">Width 0%</a>
<a href="${phone}/07-width-100.png">100%</a><a href="${phone}/09-width-200.png">200%</a>
<a href="${phone}/10-reduced-motion.png">Reduced motion</a><a href="${phone}/11-no-js.png">No JavaScript</a>
<a href="${desktop}/12-zoom-200.png">200% zoom</a></footer>
<dialog aria-label="Compare the reference with the desktop render">
  <div class="blend"><img alt="Reference"><img alt="Desktop render"></div>
  <div class="tools"><span>Reference</span><input type="range" aria-label="Desktop opacity" min="0" max="100" value="50">
    <span>Desktop</span><button type="button">Close</button></div>
</dialog>
<script>
const dialog=document.querySelector('dialog'), slider=dialog.querySelector('input'), layers=dialog.querySelectorAll('img')
const blend=()=>layers[1].style.opacity=slider.valueAsNumber/100
document.querySelectorAll('section').forEach(section=>{
  section.querySelector('button').onclick=()=>{
    const images=section.querySelectorAll('img')
    layers.forEach((layer,i)=>layer.src=images[i].src)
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
  console.log('Open review/index.html for the visual comparison or review/comparison.png for the contact sheet.')
} finally {
  await Promise.all([browser.close(), server.close()])
}
