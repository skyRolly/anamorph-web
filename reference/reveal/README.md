# Anamorph · From two horizons to one icon

[Full implementation brief](IMPLEMENTATION.md) · [Motion study](motion.mp4) · [Transition geometry](arc-geometry.mjs) · [Feature artwork](features/) · [B0 master](b0/)

The visitor follows two circles until only their luminous inner edges remain. A dark enclosure settles around the light. As it recedes, the visitor recognizes the Anamorph icon. The first Mono horizon returns under the technical information.

[![Upper lens, first contact, final two arcs, icon enclosure, product and Features](overview.png)](overview.png)

Start with [IMPLEMENTATION.md](IMPLEMENTATION.md). This directory supersedes the earlier ring transition, infinity-shaped feature graphic and vectorscope ending. Preserve the Mono opening and the Stereo resting pose from the [original study](../frames/). The website runs on native scroll. All study sheets and film frames are for review only.

## 01 · The moving silhouette

[![Twelve successive poses from two circles through contact to two illuminated arcs](transition.png)](transition.png)

Read the sheet left to right, top to bottom. The normalized progress values are 0.350, 0.385, 0.410, 0.435, 0.455, 0.471, 0.488, 0.500, 0.521, 0.541, 0.560 and 0.588. The last panel marks geometric registration. See [desktop-05](frames/desktop-05.png) for the final fine light.

The visible tips come from the circular sectors with matching tangent directions. The far side of each ring continues beyond the tips as its light recedes. Track one point through the transition in each direction. Its position should never recoil when the outer edge disappears.

[arc-geometry.mjs](arc-geometry.mjs) is a small independent reference for the paths. Supply the parsed [B0 centerlines](../b0-centerlines.json). The default dimensions match the desktop study. Pass the measured layout when testing another screen. The sampler focuses on geometry and angular attenuation. Brightness, bloom, text and enclosure are separate.

## 02 · Four feature states

[![The same two groups of 24 curves forming width, bands, inspection and comparison](features.png)](features.png)

The drawing lives below the Features heading on wide screens. The sheet labels the four targets for comparison. Show only one changing drawing at a time. The subdued cyan profiles are designed for a dark background.

| Feature | Geometry | Layout |
| --- | --- | --- |
| Create width. | [01 · Spread](features/01-create-width.svg) | [Rest](frames/desktop-12.png) |
| Shape each band. | [02 · Four groups per side](features/02-shape-each-band.svg) | [Focus](frames/desktop-13.png) · [Expanded](frames/desktop-14.png) |
| Inspect the signal. | [03 · Focused contours](features/03-inspect-the-signal.svg) | [Inspection](frames/desktop-15.png) |
| Compare by ear. | [04 · Two paired sets](features/04-compare-by-ear.svg) | [Comparison](frames/desktop-16.png) |

The four files have the same 296 × 264 canvas and matching path identifiers. Each curve has a narrow core and a wider faint stroke. Keep the column alignment fixed when changing shapes. The diagrams are decorative and contain no live data.

## 03 · Motion and still frames

[The 24-second film](motion.mp4) starts at Stereo and plays at 60 fps in 1440 × 900. It models a sample scroll followed by focus and disclosure interactions. It does not prescribe playback speed. Scrub around 4.25 seconds to inspect contact. Review the new feature states from 17 seconds onward.

| Film time | Check |
| --- | --- |
| 0–4.25 s | [Stereo](frames/desktop-01.png) → [narrow lens](frames/desktop-02.png) → [contact](frames/desktop-03.png) |
| 4.25–7.85 s | [Slit opening](frames/desktop-04.png) → [unframed B0](frames/desktop-05.png) |
| 7.85–12.9 s | [Emerging enclosure](frames/desktop-06.png) → [shrinking icon](frames/desktop-07.png) → [name clearing the icon](frames/desktop-08.png) |
| 12.9–15 s | [Available downloads](frames/desktop-09.png) and [Windows hover](frames/desktop-10.png) |
| 15–17 s | Release to normal flow and reveal the closing Mono horizon |
| 17–24 s | Spread, four bands, expanded disclosure, inspection, comparison and return to rest |

The film shows an illustrative release with enabled links. Use [desktop-11](frames/desktop-11.png) when the three URLs are unavailable. No installer URLs or approval to ship software are supplied. The film shortens one disclosure for illustration. Retain the verified product detail in the site. The studies use system typography. Fit the actual copy with the site's locally bundled Geist.

The phone studies use a 390 × 844 viewport at 2×. See [the mark](frames/phone-01.png), [active downloads](frames/phone-02.png), [unavailable downloads](frames/phone-03.png) and [the compact index](frames/phone-04.png).

## 04 · Source and integrity

Use the original [SVG](b0/anamorph.svg) to inspect the optical structure and [rounded PNG](b0/anamorph-rounded-1024.png) for the final appearance. Keep the transparent margin. Both originate from the [pinned master artwork](https://github.com/skyRolly/icon-vector-reconstruction/tree/35cf982f9d2e33bde5c4a1bf84b17205ce1e6b80/assets/anamorph/master). If a study disagrees with the master, the master governs.

From this directory run `shasum -a 256 -c SHA256SUMS` to check all 30 visual files and the geometric sampler. Keep review media, code samples and editable sources outside the published build.
