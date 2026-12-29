import { strict as assert } from 'node:assert'
import { createHash } from 'node:crypto'
import { appendFileSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { setTimeout as delay } from 'node:timers/promises'
import { presets, sources } from '../src/demo/catalog.ts'
import { platforms, release } from '../src/release.ts'
import { pagesTarget } from './pages-target.ts'

const { sha, url } = pagesTarget()
const marker = `<meta name="anamorph-commit" content="${sha}">`
const hash = (data: Uint8Array) => createHash('sha256').update(data).digest('hex')
const notices = ['Geist-LICENSE.txt', 'SpaceGrotesk-LICENSE.txt', 'FontAwesome-NOTICE.txt']
type Manifest = Record<string, string>

function prepare() {
  const manifest: Manifest = {}
  const index = 'dist/index.html'
  // The Pages archiver dereferences symlinks. Reject them before stamping
  // any files, along with unexpected public files and source maps.
  const files: string[] = []
  const banks = new Set(Object.keys(sources))
  for (const entry of readdirSync('dist', { recursive: true, withFileTypes: true })) {
    const file = `${entry.parentPath}/${entry.name}`.replace(/^dist\//, '')
    if (entry.isDirectory() && file === 'assets') continue
    const asset = /^assets\/[\w.-]+-[\w-]{8}\.(?:css|js|woff2|svg|png|jpe?g|avif|webp)$/
    assert(entry.isFile(), 'Expected a regular file: ' + file)
    const audio = /^assets\/(\w+)-[\w-]{8}\.mp3$/.exec(file)
    if (audio) {
      assert(banks.delete(audio[1]), 'Unexpected audio bank: ' + file)
      assert(readFileSync('dist/' + file).equals(readFileSync('src/demo/audio/' + audio[1] + '.mp3')))
    }
    assert(file === 'index.html' || notices.includes(file) || asset.test(file) || audio,
      `Unexpected production file: ${file}`)
    files.push(file)
  }
  assert.equal(banks.size, 0, 'Missing audio bank')
  const html = readFileSync(index, 'utf8')
  assert(html.includes('<meta name="robots" content="noindex, nofollow">'))
  assert(html.includes('<title>Anamorph — Stereo imaging plug-in by RollyTech</title>'))
  const card = /<meta property="og:image" content="\.\/(assets\/anamorph-share-[\w-]{8}\.png)">/.exec(html)
  const icon = /<link rel="icon" [^>]*href="\.\/(assets\/anamorph-32-[\w-]{8}\.png)">/.exec(html)
  assert(card && icon && !html.includes('property="og:url"'), 'Expected local, unstamped sharing assets')
  assert(readFileSync('dist/' + card[1]).equals(readFileSync('src/approved/anamorph-share.png')))
  assert.equal(hash(readFileSync('dist/' + icon[1])), 'f2a80389e5f47c23b69a0e8956f0492c5f1194a6970df0726c172bf633fb2002')
  assert.equal(html.match(/<svg class="still"/g)?.length, 2, 'Expected Mono and Stereo fallback art')
  for (const id of ['one', 'two']) assert(html.includes(`<use ${id === 'two' ? 'x="-110" ' : ''}href="#${id}"`))
  const images = [...html.matchAll(/<img class="(?:still|icon)" src="\.\/(assets\/anamorph-rounded-1024-[\w-]{8}\.png)"/g)]
  assert.equal(images.length, 2, 'Expected the unframed and final B0 images')
  assert.equal(images[0][1], images[1][1])
  assert.equal(hash(readFileSync('dist/' + images[0][1])), 'b7dd6efd377125a08360f1ce2bf5c82450bf05932d70a7c957f329b73bc29b0e')
  assert(html.includes('id="download"') && html.includes('href="#download"') && html.includes('id="features"'))
  assert(!html.includes('id="demo"') && !html.includes('href="#demo"') && !html.includes('Audio demo'))
  assert(html.includes('href="#download" draggable="false">Download</a>'))
  assert(html.includes('<h1 id="name">Anamorph') && html.includes('Precise. Essential. Unbound.'))
  assert(!/id="study"|unavailable in this preview/.test(html))
  const controls = [...html.matchAll(/<a class="installer" ([^>]+)>\s*<svg class="os"[^>]*><path[^>]+><\/svg>\s*(\w+)/g)]
  assert.deepEqual(controls.map(m => m[2]), [...platforms])
  for (const [i, platform] of platforms.entries()) {
    const url = release.downloads[platform]
    const tag = controls[i][1]
    if (url) {
      assert(tag.includes('aria-label="Download Anamorph for ' + platform + '"'))
      assert(tag.includes('href="' + new URL(url).href.replaceAll('&', '&amp;') + '"'))
    } else {
      assert(tag.includes('href="#formats-' + platform + '"'))
      assert(html.includes('id="formats-' + platform + '"'))
    }
  }
  assert.deepEqual([...html.matchAll(/data-demo="(\w+)"/g)].map(m => m[1]), ['bands', 'scope', 'compare'])
  const choices = [...html.matchAll(/name="preset"[^>]*>\s*<span>([^<]+)<\/span>/g)]
  assert.deepEqual(choices.map(m => m[1]), presets)
  assert(!/anamorph-commit|localhost|127\.0\.0\.1|\/(?:reference|node_modules|src)\/|(?:href|src)="\//i.test(html),
    'Unexpected development URL, root-relative asset or previously stamped build')
  assert.match(html, /<script type="module"[^>]+src="\.\/assets\/[^"]+\.js"/)
  assert.match(html, /<link rel="stylesheet"[^>]+href="\.\/assets\/[^"]+\.css"/)
  assert.match(html, /href="\.\/assets\/geist-[^"]+\.woff2"/)
  assert(files.some(file => file.startsWith('assets/space-grotesk-') && file.endsWith('.woff2')))
  for (const file of notices) assert(readFileSync('dist/' + file).equals(readFileSync('public/' + file)))
  // Crawlers read the HTML without running the app. Resolve only the share
  // metadata against this Pages project, leaving the site's assets relative.
  const sharing = `<meta property="og:url" content="${url.href}">\n    <meta property="og:image" content="${new URL(card[1], url).href}">`
  writeFileSync(index, html.replace(card[0], sharing).replace('</head>', `  ${marker}\n  </head>`))

  for (const file of files) {
    const bytes = readFileSync('dist/' + file)
    assert(bytes.length > 0, `Empty production file: ${file}`)
    manifest[file] = hash(bytes)
    console.log(file, bytes.length, 'bytes')
  }
  for (const match of html.matchAll(/(?:src|href)="\.\/(assets\/[^"]+)"/g)) {
    assert(manifest[match[1]], `Missing production asset: ${match[1]}`)
  }
  const output = process.env.GITHUB_OUTPUT
  if (output) appendFileSync(output, `manifest=${JSON.stringify(manifest)}\n`)
  else console.log(JSON.stringify(manifest))
}

async function verify() {
  const manifest: Manifest = JSON.parse(process.env.PAGES_MANIFEST || '{}')
  assert(manifest['index.html'] && notices.every(file => manifest[file]), 'Missing build manifest')
  const deadline = Date.now() + 11 * 60_000
  async function check(file: string) {
    const target = file === 'index.html' ? url : new URL(file, url)
    assert(target.href.startsWith(url.href), 'Asset outside project')
    const res = await fetch(target, { redirect: 'error', cache: 'no-store', signal: AbortSignal.timeout(15_000) })
    assert.equal(res.status, 200, `${target} returned HTTP ${res.status}`)
    const bytes = Buffer.from(await res.arrayBuffer())
    if (file === 'index.html') assert(bytes.includes(marker), `${target} does not yet serve ${sha}`)
    assert.equal(hash(bytes), manifest[file], `Published bytes differ at ${target}`)
    console.log(`Verified ${target}`)
  }

  // Fetch the ordinary public address, without credentials or a cache-busting URL.
  for (;;) {
    try {
      await check('index.html')
      await Promise.all(Object.keys(manifest).filter(f => f !== 'index.html').map(check))
      return
    } catch (error) {
      console.error(`Checking ${url} for ${sha}:`, error)
      if (Date.now() >= deadline) throw error
      await delay(15_000)
    }
  }
}

if (process.argv[2] === 'prepare') prepare()
else if (process.argv[2] === 'verify') await verify()
else throw new Error('Expected prepare or verify')
