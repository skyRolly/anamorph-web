# Anamorph · From two horizons to one icon

Work in the existing `skyRolly/anamorph-web` repository. Implement, run, inspect, refine, test and deliver this revision. All website text must stay in English. Start by reading the checkout, its instructions, the actual rendered page, its tests and the B0 artwork in this directory. A design proposal alone does not complete this task.

## Creative direction

Two requirements govern this revision. Keep both rings perfectly circular until only open arcs remain. Remove decorative imagery from Features and give the space to the actual product. Open [the interactive study](roundness.html) locally, check “Show full circles”, scrub past contact and back, and open the first two Features rows. Then compare [the transition](transition.png) and [the preset layouts](features.png). Implement the complete page, including the icon reveal and downloads. The review slider and guides belong only in the study.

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

## 1. Keep both rings circular

A closed horizon must still look round when the user stops on any frame. The outgoing study bent a section of each ring toward the final icon before the far side disappeared. At p = 0.435 in the 1440 × 900 study, the left outline was about 11.55 px wider than it was tall. Smooth tangents can hide that error in a path test. Replace the underlying construction.

### One center and one radius per ring

Port [arc-geometry.mjs](arc-geometry.mjs) to the actual renderer and exercise it with [the transformed master centerlines](../b0-centerlines.json). The JSON already includes the artwork transform. Keep the circular part analytic. Every point, including every fading segment, shares the same radius on both axes. Only the two center x positions change during the approach. Cut the rings with light by changing opacity along the circumference.

Use CSS pixels before rounding. The default Stereo pose has center (720, 428), radius R0 = 297, and half the center separation is 110. Its ending plane is 806 px square, centered at (720, 374). On another viewport take the actual Stereo center, radius, final plane and final center from layout. Preserve 110/297 for the ratio of half-separation to radius, or measure that ratio at the preserved Stereo pose and carry it through without a jump. In this notation sign is +1 on the left circle and −1 on the right. Angle zero faces inward on both sides.

```text
s       = plane / 1024
a       = clamp((p - 0.350) / 0.150, 0, 1)
open    = smoothstep(0.500, 0.588, p)
gap     = p < 0.500 ? -2 * R0 * (1 - 110/297) * (1 - a*a)^2
                    : 71.4231 * s * open
R       = lerp(R0, 482 * s, open)
midX    = stageCenterX + 0.07245 * s * open
cy      = lerp(stereoCenterY, finalCenterY, open)
cx      = midX - sign * (R + gap/2)
point   = (cx + sign * R * cos(theta), cy + R * sin(theta))
```

- **0.350–0.500.** Move two complete circles apart. Hold their size and height. At 1440 × 900 both have diameter 594 px throughout this interval. The centers move from x = 610 and 830 to x = 423 and 1017. At contact their inward rims share (720, 428). The signed gap eases to zero with zero velocity, allowing the shrinking intersection to close gently. Avoid an extra hold at contact.
- **From about 0.399.** Reduce light on the far sides first. Follow the polar mask in `ring.light(theta)` for each half. Keep one continuous tangent through the taper. The mask changes energy only. At contact the outer returns are fully dark. Include the most oblique visible parts of each shoulder in review. A rectangular wipe, sudden clipped end or abrupt switch to a short path will break the effect.
- **0.500–0.588.** The two exposed sectors separate as the radius changes uniformly and the common center rises. Retain the analytical circle through this whole interval, including the tips. The visible span of an open sector can be taller than it is wide. Test its parent circle and the radial position of every visible point.
- **0.588–0.612.** Only now may the isolated open sectors settle onto the exact, slightly asymmetric B0 centerlines. Each final point B on a master cubic corresponds to a polar direction from V = (−5.6391, 512) on the left or V = (1029.784, 512) on the right. With u = normalize(B − V), draw C + u × (R + finish × s × (length(B − V) − 482)), where C is the current circle center. Use quintic smootherstep for finish. See `ring.facing(half, t)` for the exact mapping. Its projected arc and the analytical arc coincide before the correction. Keep all returns dark and maintain the taper during this step. At 0.612 the result is the exact approved cubic under a single square transform.
- **0.612 onward.** Only optical detail and the enclosing square remain to resolve. Follow the registered handoff below.

Use a native circular arc, a radial distance field or a sufficiently accurate angular sampler. Do not interpolate a closed circle with an icon outline, stretch a ring, tween its control handles, give it separate x/y radii, or simulate the disappearance with two unrelated images. The incoming Stereo circle and the first moving frame must coincide. Do not infer a radius from the bounding box of a partially lit path.

### Preserve roundness on the actual screen

Carry one uniform scene scale through the canvas, SVG, CSS layout and every parent. Size the drawing buffer for the content box and pixel budget. Compensate each backing-store dimension for pixel rounding so the composite mapping to CSS pixels has equal x and y scale. Clear the transform before resetting it. Avoid `preserveAspectRatio="none"`, CSS stretching, independent width/height fits, and a non-square capture squeezed into a new viewport. Fit the whole composition uniformly on portrait screens. Preserve a safe margin for the bright tips at all sizes. A dim return may fade beyond the crop on a narrow screen. Never squash a ring to fit.

### Form light only where the rims meet

The original `bridge()` translates seven fixed radial pools to the finished flare position and multiplies their brightness together. On a 1280 × 720 desktop, this puts the source roughly 14 CSS px to the right of the contact before a gap has opened. The fixed-width strokes and additive overlap also wash out the two rims. Replace that behavior with a light source driven by the live geometry.

1. **Approach.** Let the dim outer returns continue moving and recede. Concentrate light along the two approaching inner edges. As the two crossings converge, a narrow vertical region of cool light can develop inside the lens. No isolated point is visible in the open center of a wide lens.
2. **Touch.** The first concentrated light belongs at the live contact. The joined rims brighten gently without a white flash, a separate star, or an exposure jump. Use signed waist distance in CSS pixels. Time alone is unreliable across aspect ratios.
3. **Opening.** As the slit opens, broaden the low-energy cyan haze first, then grow a fine horizontal streak outwards from the opening. Build a smaller bright core, a much fainter second line and a slight reflection on the inside of each rim. Delay the rightward optical bias until there is room for it. Vary lengths, widths, positions and exposures independently. Subdue the vertical ray. Keep two readable edges through the brightest part.
4. **Resolve.** The final light is a small near-neutral glint within an asymmetric cyan field. Compare its actual rendered crest, shoulder, falloff and faint rays against the supplied PNG at matching scale. The master has a main streak near y=510.15 and a weaker offset component near y=516.56 in 1024 units. Do not center both on the same line or turn the source into a white diamond.

A good starting model for the moving source follows. Use the shared horizontal axis while the circles are moving. Keep this anchor during the last cubic correction. Calculate the values in the same space and before pixel rounding.

```text
m     = (midX, cy) on the shared circle axis
s     = unframedPlane / 1024
g     = signed gap from the geometry above
open  = clamp(g / max(71.4231 * s, epsilon), 0, 1)
bias  = open * smoothstep(0, 0.35, open)
light = m + s * bias * (22.35555, -0.603)
```

This keeps the source on the live midpoint at contact and lands on B0's design anchor (534.428, 511.397) at full separation. The anchor describes the flare group. Let the actual highlight come from its layered structure. Derive pre-contact light separately from proximity. The same scroll position must reproduce the same pixels in either direction.

**Rim detail.** Match the SVG's haze, cyan mantle, variable-width bright ribbon, fine inner edge, tip masks and lens-facing band. Build the ribbon around the circular centerline using radial normals, then use the corrected normals as the final B0 profile settles. Taper on both sides of the centerline so thickness cannot displace the optical crest. Use a consistent coordinate for the sharp and diffuse passes. Preserve the dim outer shoulder. Keep narrow highlights at display resolution. Reserve the current quarter-resolution buffer for broad bloom only. Prevent hot additive clipping at overlap. Unify the optical scaling as the geometry resolves so the old radius-based and plane-based scales cannot drift apart.

**Lock the image.** Prepare a registered optical layer once from the master, or use the verified PNG with a soft inner mask that completely excludes the perimeter. Before the enclosure is visible, match the surrounding dark field and feather only the background beyond all visible tips. No rounded ghost or square patch may be visible. Transfer from moving optics to the exact source only as their paths and brightness coincide. Start the transfer only when the live paths are registered with the B0 master to within 0.5 CSS px. Draw a full background plus the correctly masked optical artwork into a single layer, then blend it once over the current frame with a smooth weight. Dimming one layer while also fading another over a dark background can cause an exposure dip. No doubled cores, jump in thickness or photographic dissolve between different poses. Use one square transform for all subsequent movement. At rest use the unaltered approved PNG, with no second synthetic glow painted over its center.

## 2. Let the same light become the product

Keep native continuous scrolling, a sticky stage and a pure mapping from scroll position to pose. No page snapping, scroll interception, delayed playback, or time-driven completion after the user stops. Map existing early poses into the new timeline. Keep their approximate physical scroll distances. Start around 370svh total opening height on desktop and 300svh on phones, then tune on real layouts. Define p over actual sticky travel, excluding the stage height. Some intervals deliberately overlap.

| p | Direction |
| --- | --- |
| 0–0.35 | Preserve the existing Mono opening, separation and readable Stereo pause. Map through the old 0.475 pose. |
| 0.35–0.50 | Release the Stereo sentence. Separate the centers at fixed radius and height. Fade the outer returns by angle. The inner edges touch once at 0.50. |
| 0.50–0.588 | Open the slit, grow the two parent circles uniformly, lift the arcs and form the filament. Introduce “Shape the space between.” below the arcs near 0.562. |
| 0.588–0.612 | Settle only the open edges onto B0. Check both tips and the glint. |
| 0.612–0.642 | Blend the registered optical detail at the same scale and location. The field stays borderless. |
| 0.642–0.655 | Hold the large unframed B0 briefly. Its tips, waist and flare already match the icon. |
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

### Use the width for the product

Remove the illustration column, its reserved space, the four contour studies and every piece of decorative motion tied to a feature row. No replacement artwork. Do not add abstract waves, ribbons, orbit lines, particles, animated scopes, synthetic meters, a drawing of the plug-in, mock controls or AI-generated imagery. The closing Mono horizon belongs below the format information, well away from these rows.

Study [the closed index](frames/desktop-12.png), [the first open row](frames/desktop-14.png) and [the second open row](frames/desktop-16.png). Give the heading, summaries, explanations and parameter values a common typographic grid. The closed view should be as quiet as the index of an instrument manual.

- At 1440 px, use a centered 1168 px column with outer edges near x = 136 and 1304. Set “Features” at about 64 px in light Geist with restrained tracking. Align “Expand all” at the right. Start the first rule near y = 177 relative to the section in the study.
- Use four full-width native summaries. Begin with 86 px minimum height. Align the index at x = 136, title at 226, one-sentence summary at 705 and the small plus at 1293. Try 13, 29 and 18 px respectively for the number, title and summary. Use cool gray text against the blue-black page. A hairline separates the rows. Leave the background continuous.
- Pair the four headings in order with “Turn a single source into stereo.”, “Keep the lows centered. Open the highs.”, “See the image. Listen to its parts.” and “Match loudness before you decide.” Keep the copy scannable. Avoid duplicated sentences inside an expanded row.
- When a row opens, align its explanation with the title. For rows 01 and 02, align the small label “Factory preset” and the real preset name under the summary. Put a semantic description list of selected settings to their right, starting near x = 966. Right-align the values at the end of the grid, use tabular figures, and separate pairs with fine rules about 40 px apart. No container, shadows, glowing numbers or clickable treatment. The reference uses about 214 px of additional height with abbreviated copy. Let the actual content determine the height.
- Rows 03 and 04 use concise product text. Let the existing monitoring, audition, A/B and level matching details fill the available measure naturally. Keep nested Settings accessible. Never reserve space for a missing example or invent a meter reading.
- At narrower widths, put the summary below its title and stack the example after the explanation. Keep the number and plus aligned, a minimum 44 px activation area, comfortable line lengths, and values paired with their labels. On phones let the preset name and settings use the full text column. No offscreen details, horizontal scrolling or hover dependency.

### Two real examples

Use [these exact layouts and settings](features.png). They are selected values from the factory definitions in `skyRolly/Anamorph`, `src/PresetManager.cpp` (file blob `7caad09ca22d7f367c633c11d45485ab6826abf5`), with the algorithm label resolved from the product parameter list. Keep the following text and units. Present them only as examples. Avoid implying default values, live readings or a complete preset editor. All necessary values are included here.

| 01 · Mono To Stereo | Value | 02 · Wide Master | Value |
| --- | ---: | --- | ---: |
| Algorithm | Velvet Noise | Global Width | 112% |
| Amount | 80% | Low band | 90% |
| Density | 60% | High band | 125% |
| Width | 115% | Mono Maker | 90 Hz |

In the first example explain how Amount generates Side from Mid through the selected algorithm. Width scales the Side already present. With no Side, turning Width up alone does nothing. In the second explain how Advanced can split the signal into up to four bands, how Band Solo helps audition one range, and how Mono Maker centers the low end below its cutoff. Keep the examples next to the concepts they clarify. The reference page shortens the prose. Preserve the existing verified detail.

### Layout and interaction

Give the footer a deliberate ending. Let a single enormous, barely lit curve rise from the lower edge, echoing the first Mono circle. At 1440 × 900 its crown may sit about 105 px above the bottom. Let it fall below the viewport near both sides. Place “RollyTech” and “Back to top” in the dark clear space on opposite sides, with only verified links if any. Keep the light away from text. Fade the crest in once as it enters view or derive its exposure from visible position. No perpetual motion.

- For enabled actions, move the upper-edge glint a short distance, increase rim contrast and lower the arrow about 2 px over 160–220 ms. On press compress to about 0.985 for 90 ms and release smoothly. Give focus a distinct visible outline. Use hover effects only on hover-capable pointers. Touch must respond on first tap.
- On a summary, light the first 43 px of its rule on hover, focus or open, resolve plus to minus and animate measured content height and opacity over 220–300 ms. Reverse or cancel cleanly on rapid input, remeasure after wrapping and restore intrinsic height. Keep keyboard semantics, multiple open items, nested Settings and bulk controls reliable. Avoid layout jumps and trapped focus.
- Let the Features and Back to top arrows move 2–3 px on hover/focus. Preserve native hash navigation, history and keyboard focus. Respect reduced motion for every interaction and programmatic scroll.

## 5. Migrate the existing implementation completely

- In `index.html` move the shared canvas out of `.moment.field .plot` into the stage **before** removing that section. Remove “See the stereo field.”, the axes, final trace, separate `#study` block, Width slider, Reset and their public copy and old layout space. Remove stale interactive-vectorscope promises in metadata and skip links. Keep the isolated study math and tests available for later reuse if practical. No hidden running demo.
- In `src/main.ts` remove the old `drawScope`, `bindStudy`, field measurement, observers, post-release interpolation and control-dependent failure paths. In `src/geometry.ts` retire the old trace/spread/grid and late light fade. Revise `poseAt()` and the draw cache. The previous 0.83–0.91 hold would freeze the shrinking icon. Keep event-driven animation frames, cached measurements, the pixel budget and offscreen suspension. Recalculate on resize, font load, restored scroll and motion-preference changes. Decode local art before first use. Avoid per-frame SVG filters, repeated texture decoding and layout reads in the hot path.
- Update `src/site.css` and `src/stills.ts`. Replace the old static scope and simplified star. Provide a clean normal-flow sequence with real artwork, content, links and native details for reduced motion, no JavaScript, lost canvas and constrained layouts. Do not leave invisible focusable controls under the sticky stage. Restore interactivity as soon as the final composition is usable.
- Provide `#download` as a real arrival point at the settled composition. A deep link must work on fresh load, refresh, browser history and without JS. A target at the top of a hidden pinned child will land on Mono. Use a measured end-of-travel target or a normal-flow handoff with identical geometry. Provide a skip link, keep `#features` and `#top`, and optionally map old `#study` bookmarks to Features. Keep only one operable set of download controls.

## 6. Prove the result and deliver it

Run the following checks against the implementation itself. The standalone study is a reference for discussion and a way to reproduce the intended geometry. Passing its tests alone cannot validate the site.

### Geometry and browser checks

1. From this folder, run `node verify-circles.mjs`. Add equivalent tests to the project against its real pose and draw paths. For each test viewport, sample at least 501 positions from 0.350 to 0.588 in both directions, with 360 angles per ring and samples along both facing halves. Explicitly probe the boundaries and p = 0.410, 0.435, 0.455, 0.471, 0.488 and 0.500. Until contact, assert constant radius and y. Through 0.588, require |distance(point, center) − radius| and |horizontal diameter − vertical diameter| below 0.01 CSS px for the analytical geometry. Require a single zero of the signed gap at 0.500, monotone separation, no illuminated returns at contact and exact agreement with the B0 centerlines at 0.612.
2. Inspect the complete rendering chain at 1× and 2× device scales. Project the actual paths through all transforms to CSS pixels. Check equal axis scale and orthogonality. In a test-only pass draw the full undimmed parent circles through the same rendering chain, inspect the composited screenshots, and compare measured horizontal and vertical diameters to within 1 CSS px. Confirm the test catches a deliberate 2% stretch, then remove that stretch. Never ship the test overlay.
3. Check ordinary screenshots with all fades and light enabled. Sample the bright ridge along predicted normals away from intersections and near-black tails. Require at least 95% of these samples to be within 1.5 CSS px of the reference at matching scale and inspect outliers. Overlay the predicted circles on 0.435 and 0.455 captures for review. Reject a systematic oval, a flat shoulder, a kink, doubled arc or sudden cutoff even if a mean error is low. A bounding box measured from a glow or an incomplete arc cannot certify roundness.
4. Inspect the central crop at p = 0.488, 0.500, 0.521, 0.551, 0.588, 0.606, 0.612 and 0.642. A glint floating before contact, abrupt pinch, dark intermediate exposure or two offset cores fails. Watch normal speed, slow reverse and interrupted scrubbing. Compare frames on either side of the point where the last exterior light disappears and the instant the master takes over.
5. Check the closed Features index, each disclosure alone, several open, nested Settings, expand/collapse all, keyboard focus, touch, resize, text enlargement and interrupted transitions. Verify the two names and eight settings above, units included, in build-time HTML and in the no-JS view. Ensure no residual illustration column, decorative drawing or idle repaint remains in Features.

### Delivery checklist

1. Update the relevant unit tests, browser suites, `tests/pages.spec.ts`, `scripts/review.ts`, `scripts/pages.ts`, README and any obsolete Pages step names and summary links in `.github/workflows/deploy-pages.yml`. Today the build asserts four inline still SVGs, checks the old axes and exercises a slider at `#study`. Replace those expectations with meaningful checks of the actual new fallback art, visible B0 pixels, verified icon, name, motto, three platform states, `#download` and Features. Update selectors after grid changes. Keep the old reference frames as historical evidence. Do not compare this ending to the old field screenshot, silently regenerate goldens from the implementation, skip failing tests or weaken the deployment checks.
2. Run `npm ci`, `npm test`, `npm run build`, `npm run test:browsers` and `npm run review` with the required Playwright engines installed. Exercise the project's Pages preparation and subpath checks. Keep noindex, nofollow, the relative local asset allowlist, font license, commit marker, manifest verification, pinned actions, existing permissions and branch-agnostic push workflow intact.
3. Inspect actual browser captures at 1440 × 900, 1280 × 720, iPad portrait and landscape, 390 × 844, 320 px width and short landscape. Cover Chromium, Firefox and WebKit, 200% zoom, keyboard, touch emulation, no JS, reduced motion, canvas failure, fast reversal, direct hashes, partial release data and repeated disclosure clicks. Label simulations honestly.
4. Sample actual geometry just before, at and after contact on desktop and phone, then at partial separation, unframed B0, first rim, half scale, final icon, downloads, expanded Features and footer. Inspect center crops and both tips at 1× and 2×. At contact the source must coincide with the moving midpoint to within one CSS pixel. At the resolved pose compare the two centerlines, highlight profile and apparent edge widths with the master on the same dark ground. Preserve the existing silhouette regression where applicable. Test that reversing to the same p reproduces the same source, scale and opacity. Check the frame before and after every handoff for double edges, ghost corners, exposure spikes, frozen frames, text collisions and a blank scroll gap. Fix issues found and repeat the checks.
5. Commit only relevant implementation, documentation, tests and approved runtime assets. Keep QA captures, the reference directory, archives and studies out of the published site. Push the new non-main branch to the intended repository for the existing shared GitHub Pages preview. That push can update the single public preview for all branches. Do not merge, push to main, force-push, delete branches, create a release, publish installers, change Pages settings or touch any custom domain, CNAME, DNS or production hosting.
6. Follow the matching Actions run. Verify the served commit, hashes, live navigation, artwork and controls on the public site. Give me clickable verified links to the root, `#download`, `#features` and the workflow run, with the branch and commit. If a newer push supersedes it, say which commit is live. If a push, deployment or check is blocked, state the precise blocker and provide the locally verified result and a patch. Never claim a live result from a local build.

Finish with the measured roundness errors and two overlay captures, a concise before/after comparison of the central light, desktop and phone captures of the final composition and lower page, test results, and any platform URLs still awaiting approval.
