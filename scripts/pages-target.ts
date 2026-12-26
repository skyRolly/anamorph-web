import { strict as assert } from 'node:assert'

export function pagesTarget() {
  const { GITHUB_SHA: sha, GITHUB_REPOSITORY: repository, PAGES_URL: address } = process.env
  assert(sha && /^[0-9a-f]{40}$/.test(sha), 'Expected the triggering commit in GITHUB_SHA')
  assert(address, 'Missing PAGES_URL')
  const url = new URL(address.replace(/\/?$/, '/'))
  assert(/^https:\/\/[\w-]+\.github\.io\/[\w.-]+\/$/.test(url.href), 'Expected an HTTPS Pages project URL')
  if (repository) {
    const [owner, project] = repository.split('/')
    assert.equal(url.href, `https://${owner.toLowerCase()}.github.io/${project}/`, 'Unexpected Pages project')
  }
  return { sha, url }
}
