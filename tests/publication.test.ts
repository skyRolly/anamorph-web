import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import { withRelease } from '../src/publication.ts'
import { release, type Release } from '../src/release.ts'

const page = readFileSync(new URL('../index.html', import.meta.url), 'utf8')
const preview: Release = { ...release, links: {}, version: null, action: null, audio: null, captures: null, formatsConfirmed: false }

test('unconfirmed assets leave no slot, action or inferred destination', () => {
  const html = withRelease(page, preview)
  assert.doesNotMatch(html, /<audio|<video|<img|<a href="https?:|download|coming soon|<a href="#"/i)
  assert.match(html, /href="#features"/)
  assert.match(html, /Target formats/)
  assert.match(html, /noindex/)
})

test('the approved action is repeated exactly twice and copy is escaped', () => {
  const html = withRelease(page, {
    ...preview,
    action: { label: 'Listen & explore', href: 'https://example.org/a?x=1&z=2' },
    links: { Manual: 'https://example.org/manual' },
    version: 'Example build',
    formatsConfirmed: true,
  })
  assert.equal(html.match(/href="https:\/\/example.org\/a\?x=1&amp;z=2">Listen &amp; explore/g)?.length, 2)
  assert.match(html, /href="https:\/\/example.org\/manual">Manual/)
  assert.match(html, /Example build/)
  assert.doesNotMatch(html, /Target formats/)
  assert.throws(() => withRelease(page, { ...preview, action: { label: ' ', href: 'https://example.org' } }))
})

test('the image switch requires both approved captures', () => {
  const simple = { src: '/src/approved/simple.png', alt: 'Simple view' } as const
  const advanced = { src: '/src/approved/advanced.png', alt: 'Advanced view' } as const
  const single = withRelease(page, { ...preview, captures: { simple } })
  assert.match(single, /alt="Simple view"/)
  assert.doesNotMatch(single, /type="radio"/)
  const both = withRelease(page, { ...preview, captures: { simple, advanced } })
  assert.equal(both.match(/type="radio"/g)?.length, 2)
  assert.equal(both.match(/<img /g)?.length, 2)
  assert.throws(() => withRelease(page, { ...preview, captures: { simple: { ...simple, alt: ' ' } } }))
})
