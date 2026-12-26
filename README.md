# Anamorph

English preview of RollyTech’s stereo imaging plug-in. One native scroll moves from a single horizon through the B0 mark to an interactive, silent Width study. The Features link takes visitors directly to the index.

## Run locally

Use Node.js 24 or Node.js 22.18+ on the 22.x line. Install from the lockfile, then start Vite.

```sh
npm ci
npm run dev
```

Open the local address printed by Vite. For the static production build, run the following in a separate terminal.

```sh
npm run build
npm run preview
```

The usual local ports are 5173 and 4173. Try `/#study` for the Width control and `/#features` for the full index. The build uses relative asset URLs and can also be served from a subdirectory.

## Verify and compare

```sh
npm test
npx playwright install chromium firefox webkit
npm run test:browsers
npm run review
```

- `npm test` runs the Node tests for progress, curve continuity, exact B0 coordinates, the stereo projection and conditional release content.
- `npm run test:browser` builds and tests Chromium only. `npm run test:browsers` builds and runs Chromium, Firefox and WebKit. Both commands start a fresh preview of this checkout’s `dist/` on port 4173. If the port is in use, Playwright stops before running tests or capturing screenshots.
- Linux hosts may need the shared libraries installed by `npx playwright install --with-deps`. The tests use `CHROMIUM_PATH`, then `/usr/bin/chromium` if present, then Playwright Chromium. `WEBKIT_PATH` can point to a local Playwright WebKit executable.
- The suite captures progress 0, 0.43, 0.64, 0.85 and 1 plus the feature index at eleven sizes. See `test-results/captures/<engine>/<width>x<height>/`. Other checks cover the actual rendered B0 edges, copy clearance, keyboard and touch input, orientation, scroll restoration, reduced motion, no JavaScript, drawing failure, 200% zoom and axe accessibility rules. Browser emulation still needs a physical-device pass before launch.
- After a full Chromium run, `npm run review` generates `review/comparison.png` and `review/index.html`. Open the HTML to compare each desktop image against its reference with the overlay slider. The phone renders adapt the five desktop references. If local HTML is restricted, serve the review on loopback with `npm run preview -- --outDir review --host 127.0.0.1 --port 4182`. The review folder is private QA material.

## How it works

- `index.html` contains the English copy, headings, anchors and native disclosures. `src/stills.ts` supplies the initial SVG artwork at build time. Reduced motion keeps the compositions in normal flow. Without JavaScript or a working canvas the study becomes a labelled still with its text equivalent.
- `src/geometry.ts` maps scroll progress to compatible cubic halves. The final centerlines and flare are already in 1024-unit B0 space. Apply one uniform scale and translation. The tests compare them against `reference/b0-centerlines.json`.
- `src/main.ts` enables the sticky stage only after the renderer is available. It caches layout, coalesces changes in animation frames and suspends painting offscreen. `src/light.ts` draws the cores. `src/bloom.ts` computes diffuse light at quarter resolution.
- `src/study.ts` makes one deterministic stereo example. `src/scope.ts` draws its Mid and Side coordinates. Width changes only horizontal Side. The same canvas carries the final frame into the study. There is no audio input or playback.
- Geist Latin is bundled locally with its OFL license. There are no runtime requests to GitHub or to the reference directory.

## Configure the release

Edit `src/release.ts` only with approved public information. `src/publication.ts` inserts it into the HTML at build time. Rebuild after changes.

1. Confirm the shipping version, platform formats and Linux installer note against the actual release. Update `formats` and `formatNote` and set `formatsConfirmed` to true once verified.
2. Set `action` to the exact label and approved HTTPS destination. It appears beside Features and again in the footer. Add only verified Manual, Support, Privacy and Legal destinations to `links`. Leave unconfirmed values empty.
3. Optional product images belong in `src/approved/`. Set `captures.simple` or `captures.advanced` to a local path such as `/src/approved/simple.png` and descriptive `alt` text. A single capture gets a full-size link. Two enable the Simple / Advanced switch. Use real, sharp images. Keep unapproved files out of `public/`, which Vite copies unconditionally.
4. The optional `audio` field is reserved. This preview has no player. Any future audio comparison requires approved, matched, time-aligned dry and wet renders, explicit playback and a stop control.

## GitHub Pages preview

The [shared public preview](https://skyrolly.github.io/anamorph-web/) includes the [Width study](https://skyrolly.github.io/anamorph-web/#study) and [Features](https://skyrolly.github.io/anamorph-web/#features). Keep `noindex, nofollow` until indexing is approved. Anyone with the URL can view it. Treat every branch push as public. Production hosting, custom domains, DNS and releases are separate.

[The workflow](.github/workflows/deploy-pages.yml) runs on branch pushes, including branch creation, nested names and the push resulting from a merge. It ignores tags, deletions and fork repositories. Opening a pull request adds no deployment. A push to its branch in this repository still runs normally. Deleting a branch leaves the last published site in place.

- **One-time setup** — Keep Settings → Pages → Source on **GitHub Actions**. In Settings → Environments → github-pages, set **Deployment branches and tags** to **No restriction**, with no required reviewers or wait timers. Restrict repository write access to trusted contributors.
- **Inheritance** — The owner must manually merge this workflow into `main` once. Only pushes containing the workflow can run it. New branches from the updated `main` inherit it automatically. Bring older branches up to date before relying on deployments.
- **Build** — The runner checks out the triggering SHA on Node 24, runs `npm ci`, `npm test` and `npm run build` (TypeScript and Vite) once, validates the file list and embeds a hidden commit meta tag in the built HTML. Chromium tests that exact build under the project path. Only `dist/` goes to Pages. Build failures leave the previous preview intact.
- **Ordering** — One [repository-wide queue](https://docs.github.com/en/actions/how-tos/write-workflows/choose-when-workflows-run/control-workflow-concurrency) covers build through live verification. Active runs finish. GitHub queues up to 100 waiting runs and cancels overflow. Wait order can differ from push order. If a newer publish step was interrupted, the guard checks [Pages status](https://docs.github.com/en/rest/pages/pages#get-the-status-of-a-github-pages-deployment) for that run’s commit. A successful publication, unavailable status or ambiguous history blocks older runs.
- **Verification** — After publication, unauthenticated HTTPS requests check the normal URL, commit and SHA-256 of every file. Allow about 11 minutes for cache propagation. Chromium checks fonts, SVG, canvas, scrolling, Width, anchors, disclosures and browser errors. A failed live check leaves the published build in place and fails the workflow.

### Monitor and recover

Open [Actions](https://github.com/skyRolly/anamorph-web/actions) and select the run for the push. The summary links the branch's commit and preview and separates deployment from verification. Inspect the first failing step and download any diagnostics from the run's Artifacts section. Browser failures include a screenshot and trace. Check the environment rules for a rejected branch. For a stale preview, compare the published `meta[name="anamorph-commit"]` value in page source with the run SHA. Check asset status codes and MIME types for a blank page.

Retry transient failures with **Re-run failed jobs** while the build artifact is available (one day). Otherwise re-run all jobs for the latest push. To restore a known good version, use `git revert` on a development branch or restore the previous website files in a **new commit**, keeping the workflow. Push that commit and check its live verification.

For a full live browser pass, check out the deployed commit locally, install dependencies and browsers as above, and run the following. The tests use browser emulation and write captures to `test-results/`.

```sh
export PAGES_URL=https://skyrolly.github.io/anamorph-web/
export GITHUB_SHA=$(git rev-parse HEAD)
PAGES_LIVE=true npx playwright test -c playwright.pages.config.ts
```
