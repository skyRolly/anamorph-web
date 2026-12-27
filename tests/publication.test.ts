import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { withRelease } from '../src/publication.ts'
import { release, type Release } from '../src/release.ts'
import { withStills } from '../src/stills.ts'

const page = readFileSync(new URL('../index.html', import.meta.url), 'utf8')
const preview: Release = { ...release, links: {}, version: null, downloads: {}, audio: null, captures: null, formatsConfirmed: false }

test('the approved icon, two still horizons and exact selected factory settings exist before JavaScript', () => {
  const icon = readFileSync('src/approved/anamorph-rounded-1024.png')
  assert.equal(createHash('sha256').update(icon).digest('hex'), 'b7dd6efd377125a08360f1ce2bf5c82450bf05932d70a7c957f329b73bc29b0e')
  const html = withStills(withRelease(page, preview))
  assert.equal(html.match(/<svg class="still"/g)?.length, 2)
  assert.equal(html.match(/src="\/src\/approved\/anamorph-rounded-1024.png"/g)?.length, 2)
  assert.doesNotMatch(html, /#study|type="range"|interactive vectorscope|See the stereo field/)
  assert.equal(html.match(/<h1\b/g)?.length, 1)
  assert.match(html, /Precise\. Essential\. Unbound\./)
  const features = html.split('id="features"')[1].split('</main>')[0]
  assert.doesNotMatch(features, /<(svg|canvas|img|video|picture)\b/)
  assert.deepEqual([...features.matchAll(/<span>Factory preset<\/span>([^<]+)/g)].map(m => m[1]), ['Mono To Stereo', 'Wide Master'])
  const pairs = [...features.matchAll(/<div class="example">([\s\S]*?)<\/dl>/g)].flatMap(example =>
    [...example[1].matchAll(/<dt>([^<]+)<\/dt><dd>([^<]+)<\/dd>/g)].map(m => m.slice(1)))
  assert.deepEqual(pairs, [
    ['Algorithm', 'Velvet Noise'], ['Amount', '80%'], ['Density', '60%'], ['Width', '115%'],
    ['Global Width', '112%'], ['Low band', '90%'], ['High band', '125%'], ['Mono Maker', '90 Hz'],
  ])
})

test('preview has a single row, three disabled controls and no inferred destinations', () => {
  const html = withRelease(page, preview)
  assert.doesNotMatch(html, /<audio|<video|href="https?:|coming soon|<a href="#"/i)
  assert.equal(html.match(/class="platforms"/g)?.length, 1)
  assert.equal(html.match(/disabled aria-describedby="availability"/g)?.length, 3)
  assert.equal(html.match(/Downloads are unavailable in this preview\./g)?.length, 1)
  assert.match(html, /href="#download"/)
  assert.match(html, /href="#features"/)
  assert.match(html, /Target formats/)
  assert.match(html, /Linux<\/dt><dd>VST3 \/ portable Standalone<p>The Linux installer handles VST3 only\.<\/p>/)
  assert.match(html, /noindex/)
})

test('an approved HTTPS link enables just that platform and escapes its URL', () => {
  const html = withRelease(page, { ...preview, downloads: { Windows: 'https://example.org/a?x=1&z=2' } })
  assert.match(html, /Download Anamorph for Windows" href="https:\/\/example.org\/a\?x=1&amp;z=2"/)
  assert.equal(html.match(/disabled aria-describedby/g)?.length, 2)
  assert.match(html, /macOS is unavailable in this preview\. Linux is unavailable in this preview\./)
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
  const simple = { src: '/src/approved/simple.png', alt: 'Simple view' } as const
  const advanced = { src: '/src/approved/advanced.png', alt: 'Advanced view' } as const
  const single = withRelease(page, { ...preview, captures: { simple } })
  assert.match(single, /alt="Simple view"/)
  assert.doesNotMatch(single, /type="radio"/)
  const both = withRelease(page, { ...preview, captures: { simple, advanced } })
  assert.equal(both.match(/type="radio"/g)?.length, 2)
  assert.equal(both.match(/<img src="\/src\/approved\/(simple|advanced)\.png"/g)?.length, 2)
  assert.throws(() => withRelease(page, { ...preview, captures: { simple: { ...simple, alt: ' ' } } }))
})
