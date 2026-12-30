# Anamorph

The website for RollyTech’s stereo imaging plug-in. Native scrolling moves from Mono and Stereo to two open arcs, the approved B0 icon and three platform controls. Four native disclosures cover the algorithms, interactive Multiband editor, live vectorscope and factory preset audition.

[Shared preview](https://skyrolly.github.io/anamorph-web/) · [Downloads](https://skyrolly.github.io/anamorph-web/#download) · [Features](https://skyrolly.github.io/anamorph-web/#features) · [Reveal brief](reference/reveal/IMPLEMENTATION.md)

## Run locally

Use Node.js 24 or Node.js 22.18+ on the 22.x line.

```sh
npm ci
npm run dev
```

Open the address printed by Vite. For the static build, run `npm run build` followed by `npm run preview`. The usual ports are 5173 and 4173. Try the `#download`, `#features` and `#top` fragments directly, on refresh and through browser history. **Features** leads to the four disclosures. The footer’s **Download** link returns to the three system buttons.

Vite’s `base: './'` keeps local asset requests relative to the project directory. The page serves Geist and Space Grotesk locally. The RollyTech wordmark uses two weights of Space Grotesk. The three OS icons use inline paths from [Font Awesome Free](https://fontawesome.com/license/free). See the [icon credits](public/FontAwesome-NOTICE.txt) and the [Geist](public/Geist-LICENSE.txt) and [Space Grotesk](public/SpaceGrotesk-LICENSE.txt) licenses.

## Test and inspect

```sh
(cd reference/reveal && shasum -a 256 -c SHA256SUMS && node verify-circles.mjs)
npm test
npm run build
npx playwright install chromium firefox webkit
npm run test:browsers
npm run review
```

- The reference check covers the supplied study. The Node suite exercises the production geometry in both directions at over 500 positions per layout, including the mask boundaries, single contact, 360 directions per circle, both facing halves and exact B0 registration. It also checks the platform links, crossover projection, solo remapping, spectrum, meters and audio bank layout.
- On Linux, `sh tests/webkitgtk-wheel.sh` builds the site and sends native vertical and horizontal Shift+wheel input to Width and a split on an isolated display. It checks a classic scrollbar at 100% and 125% zoom, including a width that exposes rounding errors. This optional check needs Python 3 with PyGObject, GTK 4 and WebKit 6.0 introspection data, Xvfb, xauth and xdotool.
- `npm run test:browser` builds and tests Chromium only. `npm run test:browsers` builds and tests Chromium, Firefox and WebKit. Each uses a fresh preview of this checkout’s `dist/` on port 4173. An occupied port stops the run. Linux may need `npx playwright install --with-deps`. The suite prefers `CHROMIUM_PATH`, then `/usr/bin/chromium` if available, then Playwright Chromium. Set `WEBKIT_PATH` to use a local Playwright WebKit. The real-time playback tests require a working audio output. On headless Linux, a PulseAudio null sink works. Firefox can otherwise accept Play with a stalled audio clock.
- Browser checks include direct links, two-way scrolling, orientation, touch, keyboard, disclosure interruption and resize, 200% Chromium zoom, enlarged text, motion preferences, no scripts, unavailable or lost canvas, accessibility and local installer fixtures. The demo tests check mouse, wheel, keyboard and touch gestures, decode every source in each browser, tap the audio output, verify loop alignment across preset changes and test channel isolation with an impulse. Phone and tablet sizes are simulations. Check physical devices before launch.
- See `test-results/captures/<engine>/<width>x<height>/` for 14 layouts. The 1× and 2× optical checks observe the live canvas paths and transforms, project them through CSS, then measure undimmed circles in composited screenshots. Offscreen extrema are translated into view at the same scale. A negative control applies and removes a 2% stretch. Normal screenshots are sampled radially against the independent reference, omitting overlaps and near-black tails. Both the brightest point and center at half height must be within 1.5 CSS px on at least 95% of samples in each frame. The diameter difference limit is 1 CSS px on screen and 0.01 CSS px analytically.
- Inspect `roundness-*.json` for per-pose measurements and outliers, `overlay-*.png` for predicted circles at 0.435 and 0.455, and `profile-*.json` for the silhouette and light comparison against the approved image. These guides exist only in the tests.
- After the complete Chromium pass, open `review/index.html` or `review/comparison.png` from `npm run review`. Use the overlay controls to compare against the original Mono still, all 16 reveal desktop frames and the four phone studies. The older reference frames predate the platform icons and interactive Features. Installer URL fixtures stay local. If needed, serve the review locally with `npm run preview -- --outDir review --host 127.0.0.1 --port 4182`. Keep captures and review files out of the website and Git.

## Rendering and sources

- `src/geometry.ts` maps measured sticky travel to the pose. Each polar mask changes light along one circle per side. The circles separate horizontally through contact at 0.500. Their radii then change uniformly. Only the isolated sectors receive the master’s radial correction, from 0.588 to 0.612. The transformed cubics and flare anchor are tested against [the centerlines](reference/b0-centerlines.json).
- `src/light.ts` draws the display-resolution cores, ribbons and gap-driven filament. `src/bloom.ts` accumulates broad haze at quarter resolution. `src/artwork.ts` uses the master body path and edge gradients. A masked copy of the decoded PNG supplies registered detail over an opaque background in one blend. The original unmodified image lands in its measured HTML slot.
- At Mono, the two semicircles share the light at the top and bottom of the ring. They regain independent highlights as they separate. The platform reflections follow the same reversible progress as the buttons. All three links accept pointer and keyboard input from 58% opacity. In the static layout they are available immediately.
- `src/main.ts` caches measurements, compensates for backing-store rounding, coalesces changes in animation frames and suspends drawing offscreen. The `#download` target marks the end of sticky travel. With reduced motion, limited space, no JavaScript or a failed canvas, `index.html` and `src/stills.ts` present the artwork in normal flow. `src/disclosures.ts` enhances native summaries. The isolated math in `src/study.ts` has no runtime imports from the site.
- The [approved B0 master](https://github.com/skyRolly/icon-vector-reconstruction/tree/35cf982f9d2e33bde5c4a1bf84b17205ce1e6b80/assets/anamorph/master) is preserved in [reference/reveal/b0](reference/reveal/b0/). The SVG used for geometry has SHA-256 `9d944b2b04abeb92dddc6840cf949d126162169159e937f23a384160d0db56b4`. The shipped product image, `src/approved/anamorph-rounded-1024.png`, is a byte-for-byte copy with SHA-256 `b7dd6efd377125a08360f1ce2bf5c82450bf05932d70a7c957f329b73bc29b0e`. Vite fingerprints it. The editable SVG, film, studies, references and QA material stay out of the build.

## Interactive Features

Long presses, double-clicks and drags on page text and controls do not start a text selection. This also prevents selecting a passage of product copy to translate it. Links and images keep their native menus but cannot be dragged away. Tab and Shift+Tab move between controls. The split frequency field supports normal text selection, copying, pasting and editing.

After page load the browser preloads the demo module and eight stereo MP3 banks (19.9 MB total). Full Mix gets the connection first. A second low-priority slot opens when Full Mix finishes or after eight seconds, whichever comes first. Explicit selections share a request already in progress or skip the queue. If Full Mix is still downloading after 400 ms, a new source selected ahead of the queue can fetch its requested loop first. Its complete bank follows when the excerpt finishes or after four seconds at most. Data-saving browsers skip automatic preloading.

The current page keeps compressed audio in memory. Once preloaded, all sources work offline. If a demo import fails, Retry or reopening a disclosure requests it again. Failed background audio downloads retry on selection. Play resumes a decoded loop immediately while retrying its failed bank, provided the source and preset still match.

Rows 02–04 share a player, source and loop position. Opening any of these rows starts decoding. Only a user gesture starts playback. During a wait, the controls identify the requested source and any previous loop still playing. The dashed Cancel button appears only while waiting for sound to start. Playback continues across panel changes while any of rows 02–04 remains open. Closing the last one or leaving the page pauses playback and cancels a pending start.

Pausing freezes the processed output in the spectrum and vectorscope. For source changes, the player prepares one 8,192-sample stereo window per downloaded source at the current preset and position (512 KiB for all eight). Rows 02 and 03 draw the same samples on the next frame when ready. If a window is missing, the selected source takes priority and the previous display stays visible until real samples arrive. These windows use the same processing as playback, rendered offline from cached MP3s. They require no extra downloads or audio device.

Row 04 draws the selected source’s dry waveform immediately, including when the source changes in row 02 or 03. The demo module includes [peak data](src/demo/waveforms.json) for all eight sources. Drawing and resizing use those peaks independently of downloads and decoding. Preset changes and Bypass keep the same waveform and playhead.

Changing presets in row 03 or 04 recalls the factory Multiband settings in row 02 and keeps the loop position. Returning from Bypass to the same preset in row 03 preserves edits. Clicking a preset in row 04 always recalls it, even when it is already selected. All ten presets enable four bands at 180, 800 and 3000 Hz with Solo cleared. Wide Master sets the widths to 90%, 100%, 100% and 125%. The other nine use 100% in every band. These values follow the plug-in’s [parameter defaults](https://github.com/skyRolly/Anamorph/blob/0e581b0a4c9c72d894a8c1963a97dff083e74537/src/PluginParameters.cpp#L280-L296) and [factory overrides](https://github.com/skyRolly/Anamorph/blob/0e581b0a4c9c72d894a8c1963a97dff083e74537/src/PresetManager.cpp#L29-L51).

Edits in row 02 leave the shared preset selected. Its power switch disables only the Multiband stage. Changing sources, pausing, seeking and toggling Bypass preserve the edits. Bypass plays the original dry loop and can be released directly in row 02. Rows 03 and 04 show a single Band Solo button when any bands are soloed. Clearing Solo there retains the other edits. Space for the controls and notices is reserved before the module loads. Opening or cancelling a frequency edit leaves the audio running unchanged.

The behavior reference was the Anamorph 0.11.0 editor at commit `a42270f249415c25ccf51697a1b8c25fa999602e`. The relevant files are `SpectrumImager.cpp`, `Vectorscope.cpp`, `CorrelationMeter.cpp`, `PluginParameters.cpp`, `MultibandWidth.cpp`, `SoloMonitor.cpp` and `PresetManager.cpp`. The split handles follow the rounded glow and flat line junction in `SpectrumImager.cpp`. The active Bypass button uses a red label and border over a dark tint. The website needs no plug-in checkout, binary, external audio service or microphone access.

### Multiband

The [band model](src/demo/bands.ts) and [gestures](src/demo/editor.ts) follow the native 904 × 144 plot. The editor opens on Wide Master and uses the plug-in’s warped log ruler and 46 px split spacing. The first qualifying width movement grabs the line without a jump. Where a frequency label overlaps the enlarged touch target for ×, the label takes priority.

[Typed entries](https://github.com/skyRolly/Anamorph/blob/84199ea6c66459395cb51a5bf4ad4019e4445fc3/src/gui/SpectrumImager.cpp#L2075-L2117) can place the outer splits at 20 Hz and 20 kHz. Each split reserves 46 px for each neighbor on either side. Crossing another split pushes it along without swapping bands. The edited split takes its constrained value even for a subpixel change. Neighbors move only when the correction exceeds 0.5 px. [Dragging](https://github.com/skyRolly/Anamorph/blob/84199ea6c66459395cb51a5bf4ad4019e4445fc3/src/gui/SpectrumImager.cpp#L709-L743) and scrolling also reserve 46 px at both ends. Resizing keeps the current frequencies, as does confirming the same numeric value.

| Control | Behavior |
| --- | --- |
| Empty band area | Click or tap to insert a split, then drag in the same gesture. The limit is four bands. |
| Split | Drag horizontally. Neighbors return on reversal. Hold to show both filter responses. Drag well outside to delete on release. |
| Frequency label | Double-click or double-tap to edit Hz or kHz. Enter or blur commits. Escape cancels. Only keyboard-initiated edits return focus to the split handle on Enter or Escape. |
| Width | Drag vertically over the line for 0–200%. Double-click or Alt/Option-click a line or split to reset it. |
| Headphones | Click to toggle. Alt/Option-click an inactive band to isolate it or an active band to clear all solos. Hold for temporary solo or drag to move the band. Release restores the previous solos after a hold or drag. |
| × | Remove a band. Touch layouts keep these targets visible without hover. The marks stay separate even when a split is typed at 20 Hz or 20 kHz. |
| Wheel | The dominant axis adjusts the split or width. A wheel burst follows its original target and a drag retains control outside the plot. |
| Keyboard | Tab reaches the controls. Arrow keys adjust values or move a band, Shift gives larger steps, Home and End reach limits, 0 resets, Enter edits a split and Delete removes it. |

Wheel direction follows the [plug-in’s dominant-axis rule](https://github.com/skyRolly/Anamorph/blob/0e581b0a4c9c72d894a8c1963a97dff083e74537/src/gui/LookAndFeel.h#L299-L303). Vertical motion wins ties.

On Linux, [WebKitGTK swaps axes on Shift+wheel](https://github.com/WebKit/WebKit/blob/main/Source/WebKit/UIProcess/API/gtk/WebKitWebViewBase.cpp#L1478-L1495), while [WPE preserves them](https://github.com/WebKit/WebKit/blob/main/Source/WebKit/Shared/wpe/WebEventFactoryWPE.cpp#L182-L219). The demo restores the original axis only when the pixels per notch uniquely match [WebKit’s step for the opposite host view dimension](https://github.com/WebKit/WebKit/blob/main/Source/WebCore/platform/Scrollbar.cpp#L69-L78). At 100% zoom, [innerWidth and innerHeight](https://github.com/WebKit/WebKit/blob/main/Source/WebCore/page/LocalDOMWindow.cpp#L1322-L1358) include scrollbars. At other zoom levels, the demo recovers page zoom by dividing [the device pixel ratio](https://github.com/WebKit/WebKit/blob/main/Source/WebCore/page/LocalDOMWindow.cpp#L1779-L1782) by [the display scale](https://github.com/WebKit/WebKit/blob/main/Source/WebCore/css/query/MediaQueryFeatures.cpp#L180-L186). It multiplies the fractional CSS dimensions by this factor, measuring `100vw` and `100vh` when classic scrollbars reduce the visual viewport. Smooth input, pinch zoom and ambiguous measurements keep the browser’s axes.

On macOS, the demo reads [WebKit’s direction flag](https://github.com/WebKit/WebKit/blob/main/Source/WebCore/dom/WheelEvent.h#L61) on each event. If a Mac browser omits the flag, the demo assumes natural scrolling is on. Turning it off in macOS can then reverse the controls relative to the plug-in. An iPad reporting a Mac platform keeps its tablet behavior.

The audition follows the plug-in’s [Advanced signal path](https://github.com/skyRolly/Anamorph/blob/0e581b0a4c9c72d894a8c1963a97dff083e74537/src/dsp/AnamorphEngine.cpp#L2290-L2412). The wet recordings stop after global Width. [Web Audio](src/demo/filters.ts) applies editable per-band Width once through fourth-order Linkwitz–Riley crossovers. Vocal Air mixes 90% wet with 10% phase-aligned dry. The other presets are fully wet. Mono Maker follows Mix and stays active when Multiband is switched off. The cutoffs are 120 Hz for Mono To Stereo, 150 Hz for Drum Spread, 200 Hz for Bass Guard, 90 Hz for Wide Master and 130 Hz for Super Wide. The remaining presets leave Mono Maker off.

Solo monitors the final signal. [Fixed audition trims](src/demo/advanced.ts) match each factory setting to the corresponding Bypass loop. The gain stays fixed during edits so the effect of changing individual bands remains audible. Large jumps and topology changes crossfade. Two deliberate corrections to the native reference keep the solo sum phase-aligned at each crossover and reserve high-frequency spacing only for active splits. Browser smoothing and device resampling can also differ from the native processor.

Continuous split drags follow [Anamorph ADR-0015](https://github.com/skyRolly/Anamorph/blob/0e581b0a4c9c72d894a8c1963a97dff083e74537/docs/architecture/design-decisions/ADR-0015-split-drag-zero-latency-follower.md). The 20 ms smoother limits motion to four octaves per second below 300 Hz and increases that limit in proportion to frequency above 300 Hz. Web Audio schedules matching exponential ramps for all filters in a split. This reduces pitch shifts without buffering playback. The handle follows the pointer immediately, so the audible cutoff can trail a fast drag through the bass. [Browser tests](tests/demo.spec.ts) measure pitch during a six-octave sweep and check Solo response after an ordinary drag.

The [spectrum](src/demo/analysis.ts) uses an 8192-sample Hann window. The [vectorscope](src/demo/scope.ts) plots the shared output with correlation and balance meters. The [monitor](src/demo/player.ts) derives Mid and Side in the audio graph, so a render boundary between reads cannot turn mono samples into false stereo. Before playback the displays use a stationary window of the selected loop. After the meter taps, a fixed 0.5 playback gain leaves 6 dB of headroom for crossover peaks and 200% Width. This applies equally to every preset and Bypass.

### Replacing the audition material

The eight source banks in [src/demo/audio](src/demo/audio/) are original synthesized loops for this demo. The Full Mix combines the other seven parts. Each bank contains the dry source and ten pre-Multiband renders from Anamorph. Only the selected bank needs a full decode (about 42 MB). The player serializes full decodes and discards superseded selections.

The player queues the [selected loop](src/demo/mp3.ts) from the cached MP3 before decoding the full bank, even when paused. If a Play request is still waiting on a download after 400 ms, the player can request just the selected MP3 frames at high priority. Vocal Air also needs the dry frames. Each response must have status 206, the exact byte range and size, and the expected stereo sample count. If the host ignores Range or a fragment cannot be decoded, the full bank still works. Temporary compressed fragments are reused for A/B while the complete file downloads. A late bank never restarts a playing loop.

Source and preset changes use the same audio clock and 16 ms crossfade. If the user seeks while a source is pending, the previous loop jumps to the requested position with its own processing intact. The new source joins at the position the clock has reached. The browser tests take the page offline before opening a demo and compare both channels of the playing loop with the full decode.

1. Use a 48 kHz stereo source, four bars at 100 BPM (460,800 samples per channel). Load each preset by ID in [catalog order](src/demo/catalog.ts), then enable Advanced. Render twice from identical initial states. Keep the unchanged factory output as a reference. For the **bank**, set Multiband and Mono Maker off and Mix to 100% so those stages run only in the browser. In each render process two cycles and use the second, blending its final 55 ms toward the corresponding tail of the first with a raised cosine.
2. Measure integrated BS.1770 loudness before normalizing. For each source update `levels` in `src/demo/advanced.ts`. Use `10 ** ((bankLUFS - referenceLUFS) / 20)` for each factory trim and `10 ** ((dryLUFS - vocalAirBankLUFS) / 20)` for Vocal Air’s dry scale. Match the eleven bank slots to −16.5 LUFS and apply a common trim if a sample peak would exceed 0.72. Verify peaks and loudness again through the browser after encoding.
3. Wrap 5,760 samples from the opposite end around each side of every loop. Concatenate dry, Default and the remaining nine presets into a single 108.24 s stereo file. Encode once using LAME VBR quality 2 with gapless metadata. Keep each source filename and the order in `catalog.ts`. The player accounts for decoders that retain MP3 encoder delay.
4. With FFmpeg installed, run `node scripts/waveforms.ts` and commit the regenerated peaks, hashes and byte ranges in `src/demo/waveforms.json` alongside any replaced MP3s. Ordinary builds use the checked-in data and require no FFmpeg installation.
5. Run the browser tests and audition the transitions, especially the loop seam, Bypass and the mono source. Keep intermediate WAVs, raw processor output and the native harness outside the published files.

## Configure the release

Edit `src/release.ts` only with approved public information. `src/publication.ts` inserts it into the HTML at build time. Rebuild after changes.

1. Confirm the shipping version and platform formats against the actual release. Update `version` and `formats` and set `formatsConfirmed` to true once verified.
2. Set `downloads` independently for `macOS`, `Windows` and `Linux`. Each button links to its own highlighted format row until an approved HTTPS URL replaces the local fragment. For example, setting only `downloads.Windows` leaves the macOS and Linux targets unchanged. Add only verified Manual, Support, Privacy and Legal destinations to `links`. Leave unconfirmed values empty.
3. Optional product images belong in `src/approved/`. Each entry in `captures.simple` or `captures.advanced` needs a local `src` such as `/src/approved/simple.png`, descriptive `alt` text and its actual pixel `width` and `height`. This reserves the right space before the image arrives. A single capture gets a full-size link. Two enable the Simple / Advanced switch. Use real, sharp images. Keep unapproved files out of `public/`, which Vite copies unconditionally.
4. Leave `canonical` unset until the permanent HTTPS address is approved. Pages preparation sets `og:url` and the absolute `og:image` from the validated preview project URL. It never promotes that address to a canonical URL or changes the indexing policy.

The [32 px B0 favicon](https://github.com/skyRolly/icon-vector-reconstruction/blob/35cf982f9d2e33bde5c4a1bf84b17205ce1e6b80/assets/anamorph/portable/png/anamorph-32.png) matches the plug-in’s small icon. The 1200 × 630 link preview uses the approved rounded icon and both local fonts. Run `node scripts/share.ts` with Chromium installed to regenerate `src/approved/anamorph-share.png` after a branding change. Inspect it in wide and center-cropped layouts before committing. Normal builds use the checked-in image.

## GitHub Pages preview

The [shared public preview](https://skyrolly.github.io/anamorph-web/) includes the [download composition](https://skyrolly.github.io/anamorph-web/#download) and [Features](https://skyrolly.github.io/anamorph-web/#features). Keep `noindex, nofollow` until indexing is approved. Anyone with the URL can view it. Treat every branch push as public. Production hosting, custom domains, DNS and releases are separate.

[The workflow](.github/workflows/deploy-pages.yml) runs on branch pushes, including branch creation, nested names and the push resulting from a merge. It ignores tags, deletions and fork repositories. Opening a pull request adds no deployment. A push to its branch in this repository still runs normally. Deleting a branch leaves the last published site in place.

- **One-time setup** — Keep Settings → Pages → Source on **GitHub Actions**. In Settings → Environments → github-pages, set **Deployment branches and tags** to **No restriction**, with no required reviewers or wait timers. Restrict repository write access to trusted contributors.
- **Inheritance** — Only pushes containing the workflow can run it. New branches from `main` inherit it automatically. Bring older branches up to date before relying on deployments.
- **Build** — The runner checks out the triggering SHA on Node 24, runs `npm ci`, `npm test` and `npm run build` (TypeScript and Vite) once, validates the file list and embeds a hidden commit meta tag in the built HTML. Chromium tests that exact build under the project path. Only `dist/` goes to Pages. Build failures leave the previous preview intact.
- **Ordering** — One [repository-wide queue](https://docs.github.com/en/actions/how-tos/write-workflows/choose-when-workflows-run/control-workflow-concurrency) covers build through live verification. Active runs finish. GitHub queues up to 100 waiting runs and cancels overflow. Wait order can differ from push order. If a newer publish step was interrupted, the guard checks [Pages status](https://docs.github.com/en/rest/pages/pages#get-the-status-of-a-github-pages-deployment) for that run’s commit. A successful publication, unavailable status or ambiguous history blocks older runs.
- **Verification** — The build validates the eight specific audio banks and license notices. After publication, unauthenticated HTTPS requests check the normal URL, commit and SHA-256 of every file. Allow about 11 minutes for cache propagation. Chromium checks the local font, fallback SVGs, icon checksum, B0 pixels, forward and reverse scrolling, platform states, anchors, disclosures, presets, the no-script view and browser errors. A failed live check leaves the published build in place and fails the workflow.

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
