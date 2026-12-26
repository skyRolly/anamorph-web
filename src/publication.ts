import type { Release } from './release.ts'

function escape(value: string) {
  return value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;')
}

function link(label: string, href: string) {
  if (!label.trim() || new URL(href).protocol !== 'https:') throw new Error('Check the approved link label and HTTPS destination.')
  return `<a href="${escape(href)}">${escape(label)}</a>`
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
  const action = data.action ? link(data.action.label, data.action.href) : ''
  const version = data.version ? `<span>${escape(data.version)}</span>` : ''
  const links = Object.entries(data.links).map(([label, href]) => link(label, href)).join('')
  const formats = data.formats.map(({ system, formats }) =>
    `<div><dt>${escape(system)}</dt><dd>${escape(formats)}</dd></div>`).join('')
  return html
    .replaceAll('<!-- action -->', () => action)
    .replace('<!-- version -->', () => version)
    .replace('<!-- links -->', () => links)
    .replace('<!-- captures -->', () => productViews(data.captures))
    .replace('<!-- formats-title -->', data.formatsConfirmed ? 'Formats' : 'Target formats')
    .replace('<!-- formats -->', () => formats)
    .replace('<!-- format-note -->', () => data.formatNote ? `<p>${escape(data.formatNote)}</p>` : '')
}
