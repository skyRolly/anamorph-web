# Anamorph · The Space Between

## Commission

Build the English-language launch site for **Anamorph**, a stereo imaging plug-in by **RollyTech**. Work in the website repository only. Implement and run the site, look at the rendered result, refine it and report what you verified. A plan alone is insufficient. Work locally or in the assigned development environment. Leave publication, domain changes and release distribution to the owner.

The premise is simple. **Let the visitor discover the mark by moving through the sound.** One circular horizon separates into two. Both move past the edges of the composition until only their facing rims hold the light. The shape that survives is Anamorph. As the light recedes, the same axis becomes a vectorscope and the visitor discovers what the instrument actually does.

Aim for the restraint of a record sleeve and the legibility of a precision instrument. The visitor should know what the plug-in does before scrolling, recognize its mark after a few seconds, and reach the whole feature set in one click. Keep all visible copy, accessibility text, metadata, error states and social previews in English. Use the short copy below for the first pass. Never put this brief, production notes or source links on the page.

## Start with the references

Read local repository instructions and inspect existing assets first. If supplied, look at the five stills under `reference/frames/`, the motion study and `reference/b0-centerlines.json`. These are direction and comparison materials. Keep them out of the production bundle. The movie illustrates one scroll speed. Never play or scrub it as the website hero. For identity, the B0 master takes precedence over the study.

When repository access is available, cross-check the [icon provenance](https://github.com/skyRolly/Anamorph/blob/main/resources/icons/PROVENANCE.json), [accepted design](https://github.com/skyRolly/icon-vector-reconstruction/blob/main/docs/PRODUCT_ICON_DESIGN.md) and [master](https://github.com/skyRolly/icon-vector-reconstruction/blob/35cf982f9d2e33bde5c4a1bf84b17205ce1e6b80/assets/anamorph/master/anamorph.svg). Ignore the historical reconstruction and other candidates. Review the [manual](https://github.com/skyRolly/Anamorph/blob/main/docs/user/USER_MANUAL.md), [controls](https://github.com/skyRolly/Anamorph/blob/main/src/PluginParameters.cpp), [display](https://github.com/skyRolly/Anamorph/blob/main/src/gui/Vectorscope.cpp), [palette](https://github.com/skyRolly/Anamorph/blob/main/src/gui/LookAndFeel.h) and [factory presets](https://github.com/skyRolly/Anamorph/blob/main/src/PresetManager.cpp) read-only. The exact launch build and approved public materials govern claims. If access is absent, the facts and coordinates below are enough for a complete preview. Never depend on a remote repository at runtime or copy plug-in source into the site.

## One continuous opening

Use one sticky stage in native document flow. Start around 300svh of total section height on desktop and 250svh on a phone, including the stage itself. Tune by feel. No scroll snapping, wheel interception, locked sections, automatic chapter changes or custom inertia. Allow reversal, direct jumps, fast flings, touch, keyboard and restored scroll positions. The same progress value must always give the same composition.

Keep a small, widely tracked **ANAMORPH** with **STEREO TOOLS** at top left. At top right, **Features ↓** is a real anchor to the visible feature index. The header stays quiet. No icon spoiler at the beginning. Include one semantic H1 naming Anamorph and its category. In the lower safe area show this single, stable descriptor from the first frame.

> Turn mono into stereo. Shape width across up to four bands.

Let p be clamped progress through the sticky travel, from the section top reaching the viewport top to the section bottom meeting the stage bottom. Use local smoothstep easing. The following are landmarks on a continuum.

| p | Image and words |
|---|---|
| 0–0.065 | **MONO** over **One source.** Dead center in one complete, immense, perfectly circular dark planet. Use a grazing highlight on the upper right and a weaker return on the lower left. The rest of the rim is just visible. Hold completely still until the visitor moves. |
| 0.065–0.38 | Separate two initially coincident equal circles horizontally. Start with a single optical intensity. The lens between the circles gains definition. Fade the first words out around 0.17–0.24. Bring the second in around 0.25–0.34. |
| 0.38–0.475 | **STEREO** over **Two horizons.** Both circles are whole and visibly intersect. The words sit inside the overlap. Keep the two crossings quiet. Let this image be easy to find in either direction. |
| 0.475–0.81 | Keep moving outward and let the total span grow. Lose the outer rims in darkness. Fade the second words by 0.545 or earlier if the lens gets narrow. Keep a short interval of light alone. The inner edges pass through tangency, open a narrow gap and resolve into the exact facing arcs. Let the light gather across the gap once. |
| 0.81–0.91 | The B0 motif stands alone above **Shape the space between.** Introduce that line below the mark around 0.74–0.83. Preserve clear space around the optical center. No square, icon tile or additional symbol. |
| 0.91–1 | Let the little bridge dim. A fine vertical trace rises from the center, then opens sideways into a quiet field of points. Introduce **See the stereo field.** and **Vertical is Mid. Horizontal is Side.** Release into normal flow on that composition. |

Never render two competing sentences at once. Keep actual DOM text sharp. Avoid splitting letters or animating tracking. No bright contour may run through type. Animate the visual layer separately from one stable, readable semantic introduction. Use no scroll-driven live announcements.

## Geometry and light

Use a single coordinate system with uniform scale. At 1440 × 900 a useful start is center (720, 428), Mono radius 335, Stereo radius 297 and centers offset by ±110. At the mark, move the visual center to (720, 374) and fit an approximately 806 px square design plane. These are optical references, never fixed screen dimensions. In portrait, size from both available width and safe height. Let Mono occupy about 86–92% of phone width, keep Stereo fully visible, and break its phrase into two centered lines if needed. Give the mark a separate text area below it. Recompose for short landscape screens and enlarged text.

For each circle track the facing and outside halves independently. On the left circle keep the right edge, on the right keep the left edge. Use the same ordered samples or compatible cubic segments from top through waist to bottom. Continue the circle motion as you fade its outer half. Progressively fit the retained edges to these two cubic paths. Preserve a vertical tangent at each waist. Never swap drawings mid-scroll or cut to a logo.

The following **final** B0 centerlines already include the original scale and translation. Use a 1024 × 1024 viewBox, origin at top left. Apply no second B0 transform.

```svg
<path d="M265.3109 126.1664 C400.5206 193.7492 476.3609 356.5547 476.3609 516.3137 C476.3609 677.9204 386.7344 849.5765 252.6866 902.4551"/>
<path d="M758.429 126.251 C616.6097 197.5139 547.784 366.8984 547.784 514.3904 C547.784 692.6228 640.9925 836.6291 750.6908 891.8693"/>
```

The narrowest horizontal separation is about 71.42 units. Keep the light source at **(534.428, 511.397)**, just right of the geometric center. Preserve the slight asymmetry of the two curves. Taper both ends to darkness. Leave a fine cool core around #C7E6FF, a close cyan bloom and a much fainter blue falloff. A short, thin horizontal streak with a neutral white source is the brightest event. Keep the field in the #030812 to #0B1826 range. Introduce the plug-in’s #0E1014, #D7DDE6, #5AA6FF and #35D0C0 as the instrument appears. Reserve strong teal for Side energy or interaction.

Convey scale with uneven rim light, interior shadow and negative space. Omit planet textures, stars, galaxies, decorative particles, orbit lines, gradient headlines, faux hardware, glass cards, bright buttons and stock imagery. Favor one quiet sans-serif, a light but readable display cut, normal spacing in prose and tracked small labels. A fine edge may catch light on focus or hover. Keep the pointer native. No perpetual motion.

## From the mark to the instrument

Build one contiguous instrument section. Carry the final graphic into this section without a duplicate scope or a jump. Label the diagram **Width study · Illustrative**. Use a single accessible **Width** slider and a reset to 100%. The study opens on an already stereo example. Plot a deterministic set of stereo samples using horizontal (R − L)/√2 and screen-vertical −(L + R)/√2 with three faint reference rings, L/R diagonals and a blue-to-teal phosphor trace. The slider scales only the horizontal component. At 0% it folds to a line, at 100% it retains the example, at 200% it doubles Side. Keep the vertical distribution fixed. Give a text equivalent and keyboard value feedback. This is a silent illustration. Never imply a live measurement.

The opening is a metaphor. In actual use, an algorithm can generate Side from mono. **Amount** sets the widening effect. **Width** scales the existing Side. A width knob alone cannot turn a true mono source into stereo. Make this distinction clear in two short sentences near the diagram.

If approved captures exist, show one large, flat, sharp view of Anamorph, with an accessible **Simple / Advanced** switch only when both captures exist. Fit the real image, allow inspection at readable size, and avoid device frames. Otherwise let the scope and type carry the page. Never draw fictitious plugin controls or leave an empty media slot. Audio is optional only with approved, matched dry/wet renders of the same source, explicit play, stop and time-aligned switching. Omit audio controls completely otherwise.

## A short path to every tool

Combine an open, scannable index with native disclosures for depth. Let the rhythm come from precise type, whitespace and hairlines. Keep the following four headlines and one-line descriptions visible together where space permits. Reveal the details below each line on demand. No grid of marketing cards, carousel, sign-up wall, testimonials, pricing tiers or generic FAQ.

1. **Create width.** “Turn a single source into stereo.” Simple view brings together the scope and Widen. Show Drive, Algorithm, Amount and Width. Make all four algorithm names visible at a glance. Give each a distinct sound and control in plain English.
   - **Haas** delays one side by 1–35 ms. Focus chooses the leading side. Check the result in mono.
   - **Velvet Noise** builds diffuse Side from Mid while retaining Mid at this stage. Density shapes the diffusion.
   - **Chorus** adds moving width with Rate and Depth.
   - **Dimensional** pairs opposing modulation for a steadier spread. Styles are Subtle, Classic, Wide and Lush.
2. **Shape each band.** “Keep the lows centered. Open the highs.” Advanced enables Input, Multiband and Output. Cover global and per-band Width from 0–200%, one to four phase-coherent bands, movable splits in the spectrum and Band Solo. Mono Maker folds lows below a chosen 20–500 Hz cutoff into mono. One useful example is the **Wide Master** factory preset with Advanced enabled. Low band 90%, high band 125%, Mono Maker 90 Hz. Present it as an example, never as a universal setting.
3. **Inspect the signal.** “See the image. Listen to its parts.” Include vectorscope persistence, correlation, balance, L/R input and output peak and RMS meters. Include Stereo, Left Only and Right Only input, Mono, M/S decoding, Mid or Side solo, swap, polarity and balance. Distinguish the input Mono control from a final-output mono check.
4. **Compare by ear.** “Match loudness before you decide.” Include Mix, output gain and balance, BS.1770 Level Match and Apply Gain, bypass, A/B, Copy, independent Undo/Redo per slot, ten factory presets and user presets. Tuck optional 1×/2×/4×/8× oversampling, UI scale, tooltips and UI animations into settings details. Avoid universal claims about mono compatibility, latency or host support.

Close with a compact format line and a quiet RollyTech credit. The earlier site’s “Precise. Essential. Unbound.” may appear once as the closing signature. No “Coming Soon” or sales monologue.

## Release and build

Keep approved release data in one typed module. Start with action, version, public links, captures and audio unset where unconfirmed. Never infer a release from a tag, an internal build or a repository URL. When an approved public action is supplied, show its exact label and verified destination beside Features and once at the end. Otherwise retain the working Features anchor and omit acquisition controls. Never invent a price, a free trial, support address or download. Only show confirmed manual, support and legal links. Verify the shipped formats before publication. Current targets are macOS VST3 / AU / Standalone, Windows VST3 / Standalone, Linux VST3 / portable Standalone. Linux’s installer handles VST3 only. Phone and tablet support describes this website.

Use the existing stack when suitable. For an empty repo choose Vite, vanilla TypeScript, semantic HTML and CSS with SVG or Canvas 2D. Use WebGL only for a demonstrated visual need and retain a static fallback. Separate copy and release data, pure progress-to-geometry math, rendering, and the width study. Ship the HTML and first still immediately. Use passive scroll observation, cached measurements, one requestAnimationFrame update per change and a sensible pixel-density cap. Stop drawing offscreen and at rest. Limit blur to small layers. Avoid per-frame layout reads, full-resolution master filters, remote font dependencies and video downloads.

Honor reduced motion with a short, unpinned sequence of static compositions and the same complete information. Ensure meaningful content, disclosures and anchors survive disabled JavaScript or renderer failure. Provide visible focus, strong contrast, 44 px touch targets, a skip link, safe-area insets, a descriptive title and metadata. Do not index a preview. Keep unapproved media and reference files out of dist.

Run the production build and available checks. In a browser inspect 360 × 800, 390 × 844, 768 × 1024, 1024 × 768, 1440 × 900 and a short phone landscape viewport. Capture p = 0, 0.43, 0.64, 0.85 and 1, and the feature index. Check reverse scrolling, the narrow lens, fast scroll, deep links, orientation changes, keyboard, touch, reduced motion, no-JS, 200% zoom, and the Width endpoints. Compare the final arc silhouettes against B0. Correct clipping, double exposure, illegible copy, stuck sticky layers, dead links and idle render loops. Distinguish browser emulation from physical-device testing.

Deliver working code with a lockfile, useful tests for the geometry and Width mapping, npm run dev, npm run build and a README explaining preview, release configuration and static deployment of dist. Return a concise summary, screenshots, the exact checks run and any remaining owner-supplied assets. Do not publish.
