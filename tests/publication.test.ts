import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { PNG } from 'pngjs'
import { presets } from '../src/demo/catalog.ts'
import { withRelease } from '../src/publication.ts'
import { release, type Release } from '../src/release.ts'
import { withStills } from '../src/stills.ts'

const page = readFileSync(new URL('../index.html', import.meta.url), 'utf8')
const preview: Release = { ...release, links: {}, version: null, downloads: {}, captures: null, formatsConfirmed: false }

test('the share card and favicon have their advertised dimensions and a canonical URL requires approval', () => {
  const html = withRelease(page, { ...preview, canonical: undefined })
  assert.doesNotMatch(html, /rel="canonical"|property="og:url"/)
  assert.match(html, /property="og:image" content="\/src\/approved\/anamorph-share.png"/)
  assert.match(html, /property="og:image:alt" content="Anamorph [^"]+"/)
  assert.match(html, /rel="icon" type="image\/png" sizes="32x32" href="\/src\/approved\/anamorph-32.png\?no-inline"/)
  for (const [name, width, height] of [['share', 1200, 630], ['32', 32, 32]] as const) {
    const png = PNG.sync.read(readFileSync('src/approved/anamorph-' + name + '.png'))
    assert.deepEqual([png.width, png.height], [width, height])
  }
  const approved = withRelease(page, { ...preview, canonical: 'https://example.org/product/' })
  assert.match(approved, /<link rel="canonical" href="https:\/\/example\.org\/product\/">/)
  assert.throws(() => withRelease(page, { ...preview, canonical: 'https://user:secret@example.org/' }))
})

test('the approved icon, two still horizons and feature descriptions exist before JavaScript', () => {
  const icon = readFileSync('src/approved/anamorph-rounded-1024.png')
  assert.equal(createHash('sha256').update(icon).digest('hex'), 'b7dd6efd377125a08360f1ce2bf5c82450bf05932d70a7c957f329b73bc29b0e')
  const html = withStills(withRelease(page, preview))
  assert.equal(html.match(/<svg class="still"/g)?.length, 2)
  assert.equal(html.match(/src="\/src\/approved\/anamorph-rounded-1024.png"/g)?.length, 2)
  assert.doesNotMatch(html, /#study|interactive vectorscope/)
  assert.equal(html.match(/<h1\b/g)?.length, 1)
  assert.match(html, /Precise\. Essential\. Unbound\./)
  const features = html.split('id="features"')[1].split('</main>')[0]
  assert.doesNotMatch(features, /<(svg|img|video|picture)\b|With no Side|Check the result in mono|persistence|Settings/)
  assert.equal(features.match(/<canvas\b/g)?.length, 3)
  const [algorithms, bands, scope, compare] = features.split('<details>').slice(1)
  assert.match(algorithms, /<h3>Algorithms<\/h3>/)
  assert.deepEqual([...algorithms.matchAll(/<dt>([^<]+)<\/dt>/g)].map(m => m[1]), ['Haas', 'Velvet Noise', 'Chorus', 'Dimensional'])
  assert.doesNotMatch(algorithms + bands, /Factory preset|Mono To Stereo|Wide Master/)
  assert.match(bands, /Independent width control across the spectrum\./)
  assert.match(bands, /data-demo="bands"/)
  assert.match(scope, /data-demo="scope"/)
  assert.match(compare, /Start with one of ten factory presets or save your own user presets\.<\/p>\s*<div class="demo" data-demo="compare"/)
  assert.deepEqual([...compare.matchAll(/<span>([^<]+)<\/span>/g)].map(m => m[1]), presets)
})

test('each preview installer links to its own platform formats with an OS mark and an arrow', () => {
  const html = withRelease(page, preview)
  assert.doesNotMatch(html, /<audio|<video|href="https?:|coming soon|<a href="#"|unavailable|disabled|portable|VST3 only/i)
  assert.equal(html.match(/class="platforms"/g)?.length, 1)
  assert.deepEqual([...html.matchAll(/href="#formats-(\w+)"/g)].map(m => m[1]), ['macOS', 'Windows', 'Linux'])
  assert.equal(new Set([...html.matchAll(/<svg class="os"[^>]*><path d="([^"]+)"/g)].map(m => m[1])).size, 3)
  assert.equal(html.match(/<svg class="download-arrow"/g)?.length, 3)
  assert.match(html, /href="#download"/)
  assert.match(html, /href="#features"/)
  assert.match(html, /href="#demo" draggable="false" hidden>Audio demo<\/a>/)
  assert.match(html, /href="#download" draggable="false">Platforms<\/a>/)
  assert.match(html, /<h3 id="formats-title">Formats<\/h3>/)
  assert.match(html, /id="formats-Linux" tabindex="-1"><dt>Linux<\/dt><dd>VST3 \/ Standalone<\/dd>/)
  assert.match(html, /noindex/)
})

test('an approved HTTPS link replaces just that platform destination and escapes its URL', () => {
  const html = withRelease(page, { ...preview, downloads: { Windows: 'https://example.org/a?x=1&z=2' } })
  assert.match(html, /href="#download" draggable="false">Downloads<\/a>/)
  assert.match(html, /Download Anamorph for Windows" href="https:\/\/example.org\/a\?x=1&amp;z=2"/)
  assert.deepEqual([...html.matchAll(/href="#formats-(\w+)"/g)].map(m => m[1]), ['macOS', 'Linux'])
  for (const bad of ['http://example.org', 'https://user:secret@example.org', 'javascript:void(0)', '']) {
    assert.throws(() => withRelease(page, { ...preview, downloads: { Linux: bad as `https://${string}` } }))
  }
})

test('all installers use ordinary navigation in a fixed order and retain approved metadata', () => {
  const html = withRelease(page, {
    ...preview,
    downloads: { Linux: 'https://example.org/linux', macOS: 'https://example.org/mac', Windows: 'https://example.org/windows' },
    links: { Manual: 'https://example.org/manual' }, version: 'Example & build', formatsConfirmed: true,
  })
  assert.deepEqual([...html.matchAll(/<a class="installer" aria-label="Download Anamorph for (\w+)"/g)].map(m => m[1]),
    ['macOS', 'Windows', 'Linux'])
  assert.match(html, /href="https:\/\/example.org\/manual">Manual/)
  assert.match(html, /Example &amp; build/)
  assert.doesNotMatch(html, /Target formats|availability|disabled| download[ =>]/)
})

test('the image switch requires both approved captures', () => {
  const simple = { src: '/src/approved/simple.png', width: 1480, height: 740, alt: 'Simple view' } as const
  const advanced = { src: '/src/approved/advanced.png', width: 1720, height: 1120, alt: 'Advanced view' } as const
  const single = withRelease(page, { ...preview, captures: { simple } })
  assert.match(single, /alt="Simple view"/)
  assert.doesNotMatch(single, /type="radio" name="view"/)
  const both = withRelease(page, { ...preview, captures: { simple, advanced } })
  assert.equal(both.match(/type="radio" name="view"/g)?.length, 2)
  assert.equal(both.match(/<img src="\/src\/approved\/(simple|advanced)\.png"/g)?.length, 2)
  assert.match(both, /simple\.png" width="1480" height="740" loading="lazy"/)
  assert.match(both, /advanced\.png" width="1720" height="1120" loading="lazy"/)
  assert.throws(() => withRelease(page, { ...preview, captures: { simple: { ...simple, alt: ' ' } } }))
  for (const size of [{ width: 0 }, { height: -1 }, { width: 2.5 }, { height: NaN }]) {
    assert.throws(() => withRelease(page, { ...preview, captures: { simple: { ...simple, ...size } } }))
  }
})
