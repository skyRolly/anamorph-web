import { platforms, type Release } from './release.ts'

function escape(value: string) {
  return value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;')
}

function destination(href: string) {
  const url = new URL(href)
  if (!href.startsWith('https://') || url.protocol !== 'https:' || url.username || url.password) {
    throw new Error('Expected an approved HTTPS destination without credentials.')
  }
  return escape(url.href)
}

function link(label: string, href: string) {
  if (!label.trim()) throw new Error('Expected a link label.')
  return `<a href="${destination(href)}">${escape(label)}</a>`
}

function installers(urls: Release['downloads']) {
  const missing = platforms.filter(platform => urls[platform] === undefined)
  const controls = platforms.map(platform => {
    const href = urls[platform]
    const attrs = `class="installer" aria-label="Download Anamorph for ${platform}"`
    const content = `${platform}<svg aria-hidden="true" width="19" height="22" viewBox="0 0 20 22">
      <path d="M10 1v14m-7-7 7 7 7-7M1 17v3h18v-3"/></svg>`
    return href === undefined
      ? `<button type="button" ${attrs} disabled aria-describedby="availability">${content}</button>`
      : `<a ${attrs} href="${destination(href)}">${content}</a>`
  })
  const notice = missing.length === platforms.length ? 'Downloads are unavailable in this preview.'
    : missing.map(platform => `${platform} is unavailable in this preview.`).join(' ')
  return `<div class="platforms">${controls.join('')}</div>` + (notice ? `<p id="availability">${notice}</p>` : '')
}

function productViews(captures: Release['captures']) {
  const images = (['simple', 'advanced'] as const).flatMap(key => {
    const capture = captures?.[key]
    if (!capture) return []
    if (!capture.alt.trim() || !/^\/src\/approved\/[\w.-]+\.(png|webp|avif|jpe?g)$/i.test(capture.src)) {
      throw new Error('Each approved view needs a local capture and descriptive alt text.')
    }
    const label = key === 'simple' ? 'Simple' : 'Advanced'
    const src = escape(capture.src)
    return [{
      button: `<label><input type="radio" name="view" value="${key}" ${key === 'simple' ? 'checked' : ''}>${label}</label>`,
      image: `<a class="${key}" href="${src}" aria-label="Inspect the ${label} view at full size"><img src="${src}" loading="lazy" alt="${escape(capture.alt)}"></a>`,
    }]
  })
  if (!images.length) return ''
  const toggle = images.length === 2
    ? `<fieldset><legend class="sr-only">Plug-in view</legend>${images.map(i => i.button).join('')}</fieldset>`
    : ''
  return `<section aria-label="Anamorph interface" class="captures">${toggle}${images.map(i => i.image).join('')}</section>`
}

// Insert confirmed material into the HTML before Vite resolves assets.
// All links and any approved images also work without client-side JS.
export function withRelease(html: string, data: Release) {
  const version = data.version ? `<span>${escape(data.version)}</span>` : ''
  const links = Object.entries(data.links).map(([label, href]) => link(label, href)).join('')
  const formats = data.formats.map(({ system, formats }) =>
    `<div><dt>${escape(system)}</dt><dd>${escape(formats)}` +
    (system === 'Linux' && data.formatNote ? `<p>${escape(data.formatNote)}</p>` : '') + '</dd></div>').join('')
  return html
    .replace('<!-- downloads -->', () => installers(data.downloads))
    .replace('<!-- version -->', () => version)
    .replace('<!-- links -->', () => links)
    .replace('<!-- captures -->', () => productViews(data.captures))
    .replace('<!-- formats-title -->', data.formatsConfirmed ? 'Formats' : 'Target formats')
    .replace('<!-- formats -->', () => formats)
}
