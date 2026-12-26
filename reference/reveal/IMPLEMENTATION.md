# Anamorph · From two horizons to one icon

Work in the existing `skyRolly/anamorph-web` repository. Implement, run, inspect, refine, test and deliver this revision. All website text must stay in English. Start by reading the checkout, its instructions, the actual rendered page, its tests and the B0 artwork in this directory. A design proposal alone does not complete this task.

## Creative direction

Give the circle-to-arc transition and the illustration under Features the closest scrutiny. [Study the transition](transition.png) in both directions, inspect [all four contour states](features.png), then read the complete specification. Deliver the whole page, including the icon reveal and downloads.

The scroll should make the visitor realize that the entire opening has been the inside of the Anamorph icon. The two circles supply the light. Their crossing narrows, the rims touch, a slit of light forms between them, and the exact icon enclosure becomes visible around that same light. Only then does the name appear. At the bottom, the edge of the first Mono horizon returns beneath the technical information.

Preserve the first Mono and Stereo scenes, their proportions, copy, optical character and native scrolling. Keep the dark blue-black ground, locally bundled Geist, quiet typography and asymmetric cyan light. Avoid a new design system, stock stars, orbiting particles, giant gradients on text, repeated glowing cards, fake meters, an autoplay loop or a sales section. Give light one job at a time. The most luminous object is the waist of the mark.

The reading order is **Mono → Stereo → unframed B0 arcs → framed Anamorph icon → name, motto and three downloads → Features → target formats → closing horizon**. There is no intermediate demo. Treat this as the new design brief wherever older design references still call for a final vectorscope.

## Work from the repository

The complete reference set is tracked under `reference/reveal/` in `skyRolly/anamorph-web`. Start from a revision containing this directory, the application and the existing Pages workflow. Check the current branch, working tree, open pull requests and deployed `anamorph-commit`. Preserve unrelated changes. Work on a fresh, appropriately named non-main branch based on the revision containing the references. No particular development branch name is required.

For this revision, the design and acceptance criteria below supersede the vectorscope ending, Width demonstration and old publication instructions in [the initial design brief](../../Anamorph.md). Keep its early Mono and Stereo direction and verified product facts. The shared Pages preview is the only publishing target. Do not publish software or modify production hosting.

1. Read [the visual guide](README.md). View [the overview](overview.png), inspect all 16 desktop frames and four phone frames in [frames](frames/), and review [the motion study](motion.mp4). If playback is unavailable, extract representative frames locally. The film starts at Stereo and illustrates one scrolling speed. Preserve the live Mono opening.
2. Inspect the existing implementation and run a baseline before editing. Compare the real page against the study. Keep the local Geist font and complete verified product copy. Never embed the movie or screenshots on the site.
3. Use the [local B0 assets](b0/) as the source of truth. The files come from `skyRolly/icon-vector-reconstruction` at `35cf982f9d2e33bde5c4a1bf84b17205ce1e6b80`, under `assets/anamorph/master/`. Verify both SHA-256 values below. No other repository, upload or external download is required for the artwork.

| Asset | Purpose | SHA-256 |
| --- | --- | --- |
| `anamorph.svg` | Optical layers, body geometry, gradients | `9d944b2b04abeb92dddc6840cf949d126162169159e937f23a384160d0db56b4` |
| `anamorph-rounded-1024.png` | Canonical final icon, including its transparent margin | `b7dd6efd377125a08360f1ce2bf5c82450bf05932d70a7c957f329b73bc29b0e` |

Keep this reference directory intact. Copy only the required approved artwork or derived assets into an appropriate source directory, such as `src/approved/`, and record provenance. Keep the editable SVG, study files and QA material out of `public/` and `dist/`. Use Vite-hashed local URLs and preserve `base: './'`. The deployed page must work without any runtime requests to GitHub or the reference directory.

Use English throughout source, filenames, comments, documentation, commit subjects and public copy. Choose descriptive filenames without language tags. Omit assistant branding, attribution banners, automated signatures and generated-by trailers from new text.

## 1. Carry the circles into the arcs without a kink

Start by reviewing [the twelve transition frames](transition.png) and [the geometric reference](arc-geometry.mjs). Inspect `src/geometry.ts`, `src/light.ts`, `src/bloom.ts`, `src/stills.ts` and `reference/b0-centerlines.json`. The master centerlines already include the B0 artwork transform. Never apply the inner `translate(57.473 48.5) scale(0.9)` again.

The highest priority is the moving silhouette. The former interpolation attached the 90° poles of a semicircle to tips with much shallower slopes while also translating the circle centers. Its upper-left endpoint ran outward and then came back by about 36 CSS px at 1440 × 900. A visible return could form a shoulder before it disappeared. Increasing the blur or stretching that timeline would preserve the recoil.

### Match points that share a tangent

The two arcs are portions of the original rings. First make their black-and-white centerlines convincing at every intermediate scroll position with bloom disabled. Then restore the light. Use the same contact construction for both the sharp and diffuse layers.

Use the equations in [arc-geometry.mjs](arc-geometry.mjs) as a test oracle. The module is intentionally simple. Port the geometry into the existing typed renderer and cache samples at layout time. Keep the reference files outside the production bundle.

1. Order each B0 half-cubic from top to bottom. For a sample at parameter t, map the final point B into CSS pixels using the existing single square transform. Compute the normalized derivative T of that cubic.
2. Let sign be +1 for the left ring and −1 for the right. The corresponding outward unit normal on the original circle is n = sign × (T.y, −T.x). Its starting sample A equals the Stereo ring center plus its radius times n. At the Stereo hold, this describes an exact circular sector. The four tip angles are about 63.4°, 68.5°, 63.3° and 63.3° measured from the facing waist.
3. Interpolate P(t) = (1 − u) A(t) + u B(t). The two sample tangents are parallel by construction. Use the same u for center displacement, growth and curve fitting. Avoid composing this with the old independent offset, radius and fit tweens. Render a joined stroke or continuous ribbon with subpixel sampling. Never animate the SVG path string of a complete semicircle directly into an open arc.
4. Generate both outside returns from the same live endpoints. Continue the normal around the rest of each original circle. Give each return a center that eases from its tangent-matched tip center to the common rear center. See `returnPoint` for the anchored construction. Keep position and tangent continuous at each tip. Fade the light from the rear pole toward the shoulders, using angular distance and a soft feather. As the crown recedes into darkness, the surviving arc is already moving outward. Avoid shortening the path with an abruptly exposed round cap.
5. In the sampler, `pose(p, master, layout)` takes the JSON object in [b0-centerlines.json](../b0-centerlines.json) and the measured layout. Use `facing(side, half, t)`, `returnPoint(side, half, t)` and `visibility(side, half, angle)`. On both sides half 0 goes from upper tip to waist and half 1 goes from waist to lower tip. The two returns are ordered tip to rear pole. Match brightness and width on both ends of every join.

### Slow the closing lens at contact

Compute the Stereo overlap D and final B0 separation G in the same CSS coordinate space. Use positive values. At 1440 × 900 these are 374 px and about 56.22 px. Use actual dimensions for every new layout. Let c = D / (D + G), the interpolation weight at zero signed waist gap.

```text
x = clamp((p - 0.350) / 0.150, 0, 1)
y = clamp((p - 0.500) / 0.088, 0, 1)

Approach     u = c * (1 - (1 - x*x)^2)
Separation   u = c + (1 - c) * y*y * (3 - 2*y)
Signed gap   g = -D + (D + G) * u
```

Use the first expression for u before p = 0.500 and the second afterwards. Both have zero first derivative at contact. This slows the last drain of width where the two intersection points otherwise race together. There is no dwell, snap, or extra scroll delay at the touch. The shoulders and light continue evolving. Account for the different waist heights if refining the tiny optical contact region at a common y. Keep the final B0 asymmetry.

### Form light only where the rims meet

The current `bridge()` translates seven fixed radial pools to the finished flare position and multiplies their brightness together. On a 1280 × 720 desktop, this puts the source roughly 14 CSS px to the right of the contact before a gap has opened. The fixed-width strokes and additive overlap also wash out the two rims. Replace that behavior with a light source driven by the live geometry.

1. **Approach.** Let the dim outer returns continue moving and recede. Concentrate light along the two approaching inner edges. As the two crossings converge, a narrow vertical region of cool light can develop inside the lens. No isolated point is visible in the open center of a wide lens.
2. **Touch.** The first concentrated light belongs at the live contact. The joined rims brighten gently without a white flash, a separate star, or an exposure jump. Use signed waist distance in CSS pixels. Time alone is unreliable across aspect ratios.
3. **Opening.** As the slit opens, broaden the low-energy cyan haze first, then grow a fine horizontal streak outwards from the opening. Build a smaller bright core, a much fainter second line and a slight reflection on the inside of each rim. Delay the rightward optical bias until there is room for it. Vary lengths, widths, positions and exposures independently. Subdue the vertical ray. Keep two readable edges through the brightest part.
4. **Resolve.** The final light is a small near-neutral glint within an asymmetric cyan field. Compare its actual rendered crest, shoulder, falloff and faint rays against the supplied PNG at matching scale. The master has a main streak near y=510.15 and a weaker offset component near y=516.56 in 1024 units. Do not center both on the same line or turn the source into a white diamond.

A good starting model for the moving source follows. Use the live inner waists, refining the contact at a common y if necessary. Calculate the values in the same space and before pixel rounding.

```text
L, R  = current left and right waist points
m     = (L + R) / 2
s     = currentPlane / 1024
g     = R.x - L.x
open  = clamp(g / max(71.4231 * s, epsilon), 0, 1)
bias  = open * smoothstep(0, 0.35, open)
light = m + s * bias * (22.35555, -3.95505)
```

This keeps the source on the live midpoint at contact and lands on B0's design anchor (534.428, 511.397) at full separation. The anchor describes the flare group. Let the actual highlight come from its layered structure. Derive pre-contact light separately from proximity. The same scroll position must reproduce the same pixels in either direction.

**Rim detail.** Match the SVG's haze, cyan mantle, variable-width bright ribbon, fine inner edge, tip masks and lens-facing band. A practical implementation samples each cubic, uses its normals to build a tapered ribbon, and keys thickness and opacity to distance along that arc. Use a consistent coordinate for the sharp and diffuse passes. Preserve the dim outer shoulder. Keep narrow highlights at display resolution. Reserve the current quarter-resolution buffer for broad bloom only. Prevent hot additive clipping at overlap. Unify the optical scaling as the geometry resolves so the old radius-based and plane-based scales cannot drift apart.

**Lock the image.** Prepare a registered optical layer once from the master, or use the verified PNG with a soft inner mask that completely excludes the perimeter. Before the enclosure is visible, match the surrounding dark field and feather only the background beyond all visible tips. No rounded ghost or square patch may be visible. Transfer from moving optics to the exact source only as their paths and brightness coincide. Start the transfer only when the live paths are registered with the B0 master to within 0.5 CSS px. Draw a full background plus the correctly masked optical artwork into a single layer, then blend it once over the current frame with a smooth weight. Dimming one layer while also fading another over a dark background can cause an exposure dip. No doubled cores, jump in thickness or photographic dissolve between different poses. Use one square transform for all subsequent movement. At rest use the unaltered approved PNG, with no second synthetic glow painted over its center.

## 2. Let the same light become the product

Keep native continuous scrolling, a sticky stage and a pure mapping from scroll position to pose. No page snapping, scroll interception, delayed playback, or time-driven completion after the user stops. Map existing early poses into the new timeline. Keep their approximate physical scroll distances. Start around 370svh total opening height on desktop and 300svh on phones, then tune on real layouts. Define p over actual sticky travel, excluding the stage height. Some intervals deliberately overlap.

| p | Direction |
| --- | --- |
| 0–0.35 | Preserve the existing Mono opening, separation and readable Stereo pause. Map through the old 0.475 pose. |
| 0.35–0.50 | Release the Stereo sentence before the lens becomes narrow. Move the facing sectors by matched tangents. Let the complete outer rims recede from the far side toward the tips. At 0.50 the two waists meet. |
| 0.50–0.588 | Open a narrow slit. The pale horizontal filament and B0 offset gradually form. The last faint returns disappear. Introduce “Shape the space between.” below the arcs near 0.562. |
| 0.588–0.624 | Hold the exact registered geometry while resolving fine optical detail. Keep the field borderless and avoid a brightness dip. |
| 0.624–0.655 | Give the large unframed B0 a readable pause. Its tips, waist and flare must already match the icon. |
| 0.65–0.76 | Release the caption and old headline. Ease the square into unobstructed space. A faint illuminated lip emerges on the upper-left curve. The rest of the contour and dark body quietly resolve around the existing mark. |
| 0.735–0.91 | Reduce the complete square uniformly, moving toward the measured final icon slot. Ease in log scale with a soft landing and no bounce. Keep the center glint attached throughout. |
| 0.855–0.98 | Once the icon clears the text, reveal the name, then the motto, then the three actions. Small vertical offsets of 8–14 px settle to zero. Gate visibility by measured clearance as well as progress. |
| 0.98–1 | Rest. Release the stage into ordinary document flow without a jump. The complete composition scrolls away together. |

The SVG body occupies x and y 32…992 in its 1024 square. Follow the exact `product-body` path, diagonal #0b1826 to #030812 field and clipped 1.6-unit `product-edge` gradient. The initial light on the rim follows the brighter upper-left edge. Avoid a rotating tracer or a generic rounded square. The existing unframed plane may exceed phone width. Fit all four corners inside the safe area before exposing the perimeter. Shrink the same image, including its transparent inset, with its internal proportions unchanged.

Use the 1440 × 900 study as an optical target. The borderless plane is about 806 px at (720, 374). Ease toward a framed plane near 649 px at (720, 423), then land on a 176 px square centered near (720, 256). Use the final DOM slot to measure the landing at every size. Hide any duplicate rendering through a seamless handoff. When the centered name arrives, let the small masthead identity quietly yield to “RollyTech”. Keep a single accessible product heading.

## 3. Make the download composition precise

Center this exact hierarchy, with no extra headline, pitch, version badge or “Get started” link.

1. The real rounded icon.
2. **Anamorph** in title case, light Geist, optically spaced. Start near 88–94 px on desktop, with a restrained negative tracking and enough room for the descender.
3. **Precise. Essential. Unbound.** on its own line with these exact capitals and periods. Use a quieter 19–21 px cool silver.
4. **macOS** · **Windows** · **Linux**, in that order. Three equal link surfaces, each with the platform name on the left and one shared fine downward arrow into an open tray on the right. Give every active link an accessible name such as “Download Anamorph for macOS”.

At 1440 × 900, aim for name and motto optical centers near y=415 and 490. Use a 684 px action row starting near y=559, with three 220 × 64 px controls, 12 px gaps and 14 px radii. Treat each as a shallow, dark blue optical surface. Use a subtle directional fill, a thin cool rim, one short soft glint along the upper edge and quiet readable labels. The illuminated edge should echo the icon. Avoid OS emoji, filled brand logos, thick outlines and continuous shimmer.

On a 390 × 844 phone start with a 134 px icon near y=209, a 56–58 px name, a 16 px motto and three wide 56–64 px rows with 10–12 px gaps and approximately 30 px side margins. Use real text measurements. Let tablet layout switch when the labels and controls need space. Honor safe areas and browser chrome. For 320 px, short landscape or enlarged text, allow normal flow instead of clipping the stack or making buttons tiny.

**Release integrity.** Inspect `src/release.ts` and `src/publication.ts`. Their current single nullable action cannot describe three installers. Introduce typed, independently optional, owner-approved HTTPS platform destinations and render them into build-time HTML. Test empty, partial and complete configurations. Keep working approved metadata, links and optional captures. Avoid duplicating the action row in the masthead and footer.

- A confirmed platform gets a genuine link. Use ordinary navigation for cross-origin assets. Do not auto-download, redirect by user agent or conceal other platforms.
- With no confirmed URLs, keep all three controls visible as accessible disabled controls with no href, no active animation and a shared visible line, “Downloads are unavailable in this preview.” Associate the state programmatically. For partial data identify unavailable platforms individually. Use local test fixtures to demonstrate active interactions without shipping their URLs.
- Do not infer links from drafts, release naming conventions, a build matrix, CI artifacts or source archives. Keep “Target formats” while formats are unconfirmed. Preserve the existing macOS, Windows and Linux format strings and “The Linux installer handles VST3 only.” under Linux.

## 4. Finish the lower page and its interactions

Keep the four useful native disclosures with their full product information, nested Settings, and Expand all / Collapse all. Preserve the exact headings “Create width.”, “Shape each band.”, “Inspect the signal.” and “Compare by ear.” Retain the distinction between generating Side with an algorithm and Amount, and scaling existing Side with Width. Put this distinction in the first disclosure. Keep the plug-in's real vectorscope and metering description in the third.

On wide screens, compose a shared grid roughly 1168 px wide at 1440. A generous left column holds a light “Features” heading and one small optical illustration. The right side has four 88–96 px summary rows with aligned quiet numerals, titles, captions and precise plus/minus marks. Keep the open text in a readable measure. Use thin rules and space. Align the formats heading below the left column and three platform columns below the right. Keep the Linux note with Linux. No enclosing containers around every row.

### A single drawing with four states

Replace the infinity-shaped wave and floating dashes completely. Use [the four states](features.png) and the editable SVGs below. The default is a pair of translucent volumes built from the B0 arcs. The strongest light is on two inward-facing edges. Fine contours open away from the center and fade toward the ends. There is a thread of light across the waist, quiet enough for the feature titles to remain primary.

| Active row | Reference | What changes |
| --- | --- | --- |
| 01 · Create width. | [Spread](features/01-create-width.svg) | One pair of inward rims opens into two fine fans. Use this as the resting pose. |
| 02 · Shape each band. | [Bands](features/02-shape-each-band.svg) | The 24 lines on each side gather into four bundles of six, with distinct separation and curvature. |
| 03 · Inspect the signal. | [Inspection](features/03-inspect-the-signal.svg) | The curves turn around the central axis and become a focused field with a thin horizontal line. No grid, data trace or labels. |
| 04 · Compare by ear. | [Comparison](features/04-compare-by-ear.svg) | The lines collect into two related sets of 12 per side, aligned at the same height and balanced in brightness. |

Each file uses a transparent 296 × 264 viewBox. At the desktop reference size, center the drawing close to (260, 342) under the left heading. Leave the same deep ground behind it. No tile, glass container, captions or surrounding ring. The four captions in the study sheet identify the examples only. On phones omit the decorative drawing, as in [phone-04](frames/phone-04.png).

All four states share **48 logical curves** keyed L00…L23 and R00…R23. Each has one broad, dim SVG path with `data-rib` and an identical fine path with `data-core`. Each path has one move and two cubic segments. Read and validate those assets at build time or precompute a compact typed table. Render a single inline drawing or a tiny high-density canvas. Preserve the vertical gradient, line weights, glint, taper and relative brightness. The original SVG files remain in the reference directory. Avoid four overlapping SVG images.

- Interpolate corresponding control points, opacity, stroke color and width, plus the center filament length. Target a quiet 320–380 ms ease. On rapid changes start from the current interpolated values. Going directly from 01 to 04 must skip the intervening states. No jumps, crossfades between unrelated shapes, periodic pulse or continuous animation.
- Keyboard focus on a summary takes priority, followed by intentional fine-pointer hover, then the most recently opened row still expanded, then 01. When the user switches to the pointer, an old mouse-click focus must not lock the diagram. Use focus-visible or modality-aware handling. Keep hover transient, preserve the selection on touch and retain independent open states. When using Expand all, keep the current pose stable. Collapse all returns to 01 when focus leaves the rows.
- Keep the graphic decorative and hidden from assistive technology. No new control or tab stop. Reduced motion shows the correct static state immediately. Use the resting state or omit the art if enhancement fails. The reading and interaction order must remain identical.

### Layout and interaction

Give the footer a deliberate ending. Let a single enormous, barely lit curve rise from the lower edge, echoing the first Mono circle. At 1440 × 900 its crown may sit about 105 px above the bottom. Let it fall below the viewport near both sides. Place “RollyTech” and “Back to top” in the dark clear space on opposite sides, with only verified links if any. Keep the light away from text. Fade the crest in once as it enters view or derive its exposure from visible position. No perpetual motion.

- For enabled actions, move the upper-edge glint a short distance, increase rim contrast and lower the arrow about 2 px over 160–220 ms. On press compress to about 0.985 for 90 ms and release smoothly. Give focus a distinct visible outline. Use hover effects only on hover-capable pointers. Touch must respond on first tap.
- On a summary, light a small segment of its rule, resolve plus to minus and animate measured content height and opacity over 220–300 ms. Reverse or cancel cleanly on rapid input, remeasure after wrapping and restore intrinsic height. Keep keyboard semantics, multiple open items, nested Settings and bulk controls reliable. Avoid layout jumps and trapped focus.
- Let the Features and Back to top arrows move 2–3 px on hover/focus. Preserve native hash navigation, history and keyboard focus. Respect reduced motion for every interaction and programmatic scroll.

## 5. Migrate the existing implementation completely

- In `index.html` move the shared canvas out of `.moment.field .plot` into the stage **before** removing that section. Remove “See the stereo field.”, the axes, final trace, separate `#study` block, Width slider, Reset and their public copy and old layout space. Remove stale interactive-vectorscope promises in metadata and skip links. Keep the isolated study math and tests available for later reuse if practical. No hidden running demo.
- In `src/main.ts` remove the old `drawScope`, `bindStudy`, field measurement, observers, post-release interpolation and control-dependent failure paths. In `src/geometry.ts` retire the old trace/spread/grid and late light fade. Revise `poseAt()` and the draw cache. The previous 0.83–0.91 hold would freeze the shrinking icon. Keep event-driven animation frames, cached measurements, the pixel budget and offscreen suspension. Recalculate on resize, font load, restored scroll and motion-preference changes. Decode local art before first use. Avoid per-frame SVG filters, repeated texture decoding and layout reads in the hot path.
- Update `src/site.css` and `src/stills.ts`. Replace the old static scope and simplified star. Provide a clean normal-flow sequence with real artwork, content, links and native details for reduced motion, no JavaScript, lost canvas and constrained layouts. Do not leave invisible focusable controls under the sticky stage. Restore interactivity as soon as the final composition is usable.
- Provide `#download` as a real arrival point at the settled composition. A deep link must work on fresh load, refresh, browser history and without JS. A target at the top of a hidden pinned child will land on Mono. Use a measured end-of-travel target or a normal-flow handoff with identical geometry. Provide a skip link, keep `#features` and `#top`, and optionally map old `#study` bookmarks to Features. Keep only one operable set of download controls.

## 6. Prove the result and deliver it

Complete these checks before pushing any implementation. Keep the geometric reference and the four SVGs available for reproducible comparisons.

- At each test layout, sample at least 240 progress values from 0.35 to 0.624 in both directions. Track each fixed facing sample's outward coordinate relative to its ring side. A stationary frame is valid. A material point moving back toward the center by more than 0.25 CSS px fails. Check all four visible tip joins for gaps below 0.25 CSS px and tangent error below 1°. Check that the signed gap crosses zero only once, near 0.50, and the final silhouette agrees with the original centerlines. Test the sampled shapes and rendered pixels, including the outer returns. Do not rely solely on the waist positions.
- Compare the central crop at p = 0.488, 0.500, 0.521, 0.551, 0.588, 0.606 and 0.624. A glint floating before contact, a lens that pinches abruptly, a dark intermediate exposure or two offset cores fails. Inspect normal-speed playback and a slow reverse scrub.
- Exercise every direct Features transition, including 01 → 04, 04 → 02 and interruption halfway through a move. Confirm 48 matched curves in each state, no detached strokes, input priority, keyboard behavior, static reduced-motion states and zero idle repainting.

### Delivery checklist

1. Update the relevant unit tests, browser suites, `tests/pages.spec.ts`, `scripts/review.ts`, `scripts/pages.ts`, README and any obsolete Pages step names and summary links in `.github/workflows/deploy-pages.yml`. Today the build asserts four inline still SVGs, checks the old axes and exercises a slider at `#study`. Replace those expectations with meaningful checks of the actual new fallback art, visible B0 pixels, verified icon, name, motto, three platform states, `#download` and Features. Update selectors after grid changes. Keep the old reference frames as historical evidence. Do not compare this ending to the old field screenshot, silently regenerate goldens from the implementation, skip failing tests or weaken the deployment checks.
2. Run `npm ci`, `npm test`, `npm run build`, `npm run test:browsers` and `npm run review` with the required Playwright engines installed. Exercise the project's Pages preparation and subpath checks. Keep noindex, nofollow, the relative local asset allowlist, font license, commit marker, manifest verification, pinned actions, existing permissions and branch-agnostic push workflow intact.
3. Inspect actual browser captures at 1440 × 900, 1280 × 720, iPad portrait and landscape, 390 × 844, 320 px width and short landscape. Cover Chromium, Firefox and WebKit, 200% zoom, keyboard, touch emulation, no JS, reduced motion, canvas failure, fast reversal, direct hashes, partial release data and repeated disclosure clicks. Label simulations honestly.
4. Sample actual geometry just before, at and after contact on desktop and phone, then at partial separation, unframed B0, first rim, half scale, final icon, downloads, expanded Features and footer. Inspect center crops and both tips at 1× and 2×. At contact the source must coincide with the moving midpoint to within one CSS pixel. At the resolved pose compare the two centerlines, highlight profile and apparent edge widths with the master on the same dark ground. Preserve the existing silhouette regression where applicable. Test that reversing to the same p reproduces the same source, scale and opacity. Check the frame before and after every handoff for double edges, ghost corners, exposure spikes, frozen frames, text collisions and a blank scroll gap. Fix issues found and repeat the checks.
5. Commit only relevant implementation, documentation, tests and approved runtime assets. Keep QA captures, the reference directory, archives and studies out of the published site. Push the new non-main branch to the intended repository for the existing shared GitHub Pages preview. That push can update the single public preview for all branches. Do not merge, push to main, force-push, delete branches, create a release, publish installers, change Pages settings or touch any custom domain, CNAME, DNS or production hosting.
6. Follow the matching Actions run. Verify the served commit, hashes, live navigation, artwork and controls on the public site. Give me clickable verified links to the root, `#download`, `#features` and the workflow run, with the branch and commit. If a newer push supersedes it, say which commit is live. If a push, deployment or check is blocked, state the precise blocker and provide the locally verified result and a patch. Never claim a live result from a local build.

Finish with a concise before/after comparison of the central light, desktop and phone captures of the final composition and lower page, test results, and any platform URLs still awaiting approval.
