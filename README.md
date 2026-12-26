# Anamorph

An English preview of RollyTech’s stereo imaging plug-in. Native scrolling moves from Mono and Stereo to two open arcs, the approved B0 icon and three platform controls. The Features index uses text, factory settings and native disclosures.

[Shared preview](https://skyrolly.github.io/anamorph-web/) · [Downloads](https://skyrolly.github.io/anamorph-web/#download) · [Features](https://skyrolly.github.io/anamorph-web/#features) · [Reveal brief](reference/reveal/IMPLEMENTATION.md)

## Run locally

Use Node.js 24 or Node.js 22.18+ on the 22.x line.

```sh
npm ci
npm run dev
```

Open the address printed by Vite. For the static build, run `npm run build` followed by `npm run preview`. The usual ports are 5173 and 4173. Try the `#download`, `#features` and `#top` fragments directly, on refresh and through browser history. Vite’s `base: './'` keeps all assets relative to the project directory. Geist Latin and its OFL license are included locally.

## Test and inspect

```sh
(cd reference/reveal && shasum -a 256 -c SHA256SUMS && node verify-circles.mjs)
npm test
npm run build
npx playwright install chromium firefox webkit
npm run test:browsers
npm run review
```

- The reference check covers the supplied study. The Node suite exercises the production geometry in both directions at over 500 positions per layout, including the mask boundaries, single contact, 360 directions per circle, both facing halves and exact B0 registration. It also checks build-time content and the isolated stereo math.
- `npm run test:browser` builds and tests Chromium only. `npm run test:browsers` builds and tests Chromium, Firefox and WebKit. Each uses a fresh preview of this checkout’s `dist/` on port 4173. An occupied port stops the run. Linux may need `npx playwright install --with-deps`. The suite prefers `CHROMIUM_PATH`, then `/usr/bin/chromium` if available, then Playwright Chromium. Set `WEBKIT_PATH` to use a local Playwright WebKit.
- Browser checks include direct links, two-way scrolling, orientation, touch, keyboard, disclosure interruption and resize, 200% Chromium zoom, enlarged text, motion preferences, no scripts, unavailable or lost canvas, accessibility and local installer fixtures. Phone and tablet sizes are simulations. Check physical devices before launch.
- See `test-results/captures/<engine>/<width>x<height>/` for 14 layouts. The 1× and 2× optical checks observe the live canvas paths and transforms, project them through CSS, then measure undimmed circles in composited screenshots. Offscreen extrema are translated into view at the same scale. A negative control applies and removes a 2% stretch. Normal screenshots are sampled radially against the independent reference, omitting overlaps and near-black tails. Both the brightest point and center at half height must be within 1.5 CSS px on at least 95% of samples in each frame. The diameter difference limit is 1 CSS px on screen and 0.01 CSS px analytically.
- Inspect `roundness-*.json` for per-pose measurements and outliers, `overlay-*.png` for predicted circles at 0.435 and 0.455, and `profile-*.json` for the silhouette and light comparison against the approved image. These guides exist only in the tests.
- After the complete Chromium pass, open `review/index.html` or `review/comparison.png` from `npm run review`. Use the overlay controls to compare against the original Mono still, all 16 reveal desktop frames and the four phone studies. Enabled controls appear only in labeled local fixtures. If needed, serve the review locally with `npm run preview -- --outDir review --host 127.0.0.1 --port 4182`. Keep captures and review files out of the website and Git.

## Rendering and sources

- `src/geometry.ts` maps measured sticky travel to the pose. Each polar mask changes light along one circle per side. The circles separate horizontally through contact at 0.500. Their radii then change uniformly. Only the isolated sectors receive the master’s radial correction, from 0.588 to 0.612. The transformed cubics and flare anchor are tested against [the centerlines](reference/b0-centerlines.json).
- `src/light.ts` draws the display-resolution cores, ribbons and gap-driven filament. `src/bloom.ts` accumulates broad haze at quarter resolution. `src/artwork.ts` uses the master body path and edge gradients. A masked copy of the decoded PNG supplies registered detail over an opaque background in one blend. The original unmodified image lands in its measured HTML slot.
- `src/main.ts` caches measurements, compensates for backing-store rounding, coalesces changes in animation frames and suspends drawing offscreen. The `#download` target marks the end of sticky travel. With reduced motion, limited space, no JavaScript or a failed canvas, `index.html` and `src/stills.ts` present the artwork in normal flow. `src/disclosures.ts` enhances native summaries. The isolated math in `src/study.ts` has no runtime imports from the site.
- The [approved B0 master](https://github.com/skyRolly/icon-vector-reconstruction/tree/35cf982f9d2e33bde5c4a1bf84b17205ce1e6b80/assets/anamorph/master) is preserved in [reference/reveal/b0](reference/reveal/b0/). The SVG used for geometry has SHA-256 `9d944b2b04abeb92dddc6840cf949d126162169159e937f23a384160d0db56b4`. The only shipped artwork file, `src/approved/anamorph-rounded-1024.png`, is a byte-for-byte copy with SHA-256 `b7dd6efd377125a08360f1ce2bf5c82450bf05932d70a7c957f329b73bc29b0e`. Vite fingerprints it. The editable SVG, film, studies, references and QA material stay out of the build.
- The selected Mono To Stereo and Wide Master values come from the verified definitions recorded in the [brief](reference/reveal/IMPLEMENTATION.md), `skyRolly/Anamorph` file `src/PresetManager.cpp`, blob `7caad09ca22d7f367c633c11d45485ab6826abf5`. They are examples. No plug-in, telemetry or remote artwork is loaded.

## Configure the release

Edit `src/release.ts` only with approved public information. `src/publication.ts` inserts it into the HTML at build time. Rebuild after changes.

1. Confirm the shipping version, platform formats and Linux installer note against the actual release. Update `formats` and `formatNote` and set `formatsConfirmed` to true once verified.
2. Set `downloads` independently for `macOS`, `Windows` and `Linux`. Each approved HTTPS URL becomes an ordinary link. An absent key leaves that platform visibly disabled. With `downloads: {}` the three buttons share one availability notice. Add only verified Manual, Support, Privacy and Legal destinations to `links`. Leave unconfirmed values empty.
3. Optional product images belong in `src/approved/`. Set `captures.simple` or `captures.advanced` to a local path such as `/src/approved/simple.png` and descriptive `alt` text. A single capture gets a full-size link. Two enable the Simple / Advanced switch. Use real, sharp images. Keep unapproved files out of `public/`, which Vite copies unconditionally.
4. The optional `audio` field is reserved. This preview has no player. Any future audio comparison requires approved, matched, time-aligned dry and wet renders, explicit playback and a stop control.

## GitHub Pages preview

The [shared public preview](https://skyrolly.github.io/anamorph-web/) includes the [download composition](https://skyrolly.github.io/anamorph-web/#download) and [Features](https://skyrolly.github.io/anamorph-web/#features). Keep `noindex, nofollow` until indexing is approved. Anyone with the URL can view it. Treat every branch push as public. Production hosting, custom domains, DNS and releases are separate.

[The workflow](.github/workflows/deploy-pages.yml) runs on branch pushes, including branch creation, nested names and the push resulting from a merge. It ignores tags, deletions and fork repositories. Opening a pull request adds no deployment. A push to its branch in this repository still runs normally. Deleting a branch leaves the last published site in place.

- **One-time setup** — Keep Settings → Pages → Source on **GitHub Actions**. In Settings → Environments → github-pages, set **Deployment branches and tags** to **No restriction**, with no required reviewers or wait timers. Restrict repository write access to trusted contributors.
- **Inheritance** — Only pushes containing the workflow can run it. New branches from `main` inherit it automatically. Bring older branches up to date before relying on deployments.
- **Build** — The runner checks out the triggering SHA on Node 24, runs `npm ci`, `npm test` and `npm run build` (TypeScript and Vite) once, validates the file list and embeds a hidden commit meta tag in the built HTML. Chromium tests that exact build under the project path. Only `dist/` goes to Pages. Build failures leave the previous preview intact.
- **Ordering** — One [repository-wide queue](https://docs.github.com/en/actions/how-tos/write-workflows/choose-when-workflows-run/control-workflow-concurrency) covers build through live verification. Active runs finish. GitHub queues up to 100 waiting runs and cancels overflow. Wait order can differ from push order. If a newer publish step was interrupted, the guard checks [Pages status](https://docs.github.com/en/rest/pages/pages#get-the-status-of-a-github-pages-deployment) for that run’s commit. A successful publication, unavailable status or ambiguous history blocks older runs.
- **Verification** — After publication, unauthenticated HTTPS requests check the normal URL, commit and SHA-256 of every file. Allow about 11 minutes for cache propagation. Chromium checks the local font, fallback SVGs, icon checksum, B0 pixels, forward and reverse scrolling, platform states, anchors, disclosures, presets, the no-script view and browser errors. A failed live check leaves the published build in place and fails the workflow.

### Monitor and recover

Open [Actions](https://github.com/skyRolly/anamorph-web/actions) and select the run for the push. The summary links the branch's commit and preview and separates deployment from verification. Inspect the first failing step and download any diagnostics from the run's Artifacts section. Browser failures include a screenshot and trace. Check the environment rules for a rejected branch. For a stale preview, compare the published `meta[name="anamorph-commit"]` value in page source with the run SHA. Check asset status codes and MIME types for a blank page.

Retry transient failures with **Re-run failed jobs** while the build artifact is available (one day). Otherwise re-run all jobs for the latest push. To restore a known good version, use `git revert` on a development branch or restore the previous website files in a **new commit**, keeping the workflow. Push that commit and check its live verification.

To exercise the Pages artifact locally, start from a fresh build. Preparation stamps only `dist/index.html` and prints the manifest. The second command serves the stamped directory at the project path and runs all three engines.

```sh
export PAGES_URL=https://skyrolly.github.io/anamorph-web/
export GITHUB_SHA=$(git rev-parse HEAD)
npm run build
node scripts/pages.ts prepare
npx playwright test -c playwright.pages.config.ts tests/pages.spec.ts --output test-results/subpath
```

For a full live browser pass, check out the deployed commit locally, install dependencies and browsers as above, and run the following. The tests use browser emulation and write captures to `test-results/`.

```sh
export PAGES_URL=https://skyrolly.github.io/anamorph-web/
export GITHUB_SHA=$(git rev-parse HEAD)
PAGES_LIVE=true npx playwright test -c playwright.pages.config.ts tests/pages.spec.ts --output test-results/live
```
