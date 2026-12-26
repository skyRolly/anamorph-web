# Anamorph · The circles behind the mark

[Full implementation brief](IMPLEMENTATION.md) · [Interactive study](roundness.html) · [24-second film](motion.mp4) · [Geometry](arc-geometry.mjs) · [B0 master](b0/)

Two circles move apart. As their outer edges darken, the remaining light reveals the Anamorph mark. The enclosing edge appears and the whole image recedes into the product icon. A single horizon returns at the foot of the page.

[![The narrowing lens, contact, open arcs, enclosure, product and feature index](overview.png)](overview.png)

Read [IMPLEMENTATION.md](IMPLEMENTATION.md) for the complete implementation task. Keep the early Mono and Stereo direction in the [original study](../frames/). This directory replaces earlier proposals for the ring transition, decorative Features graphics and vectorscope ending. Keep all review controls, films and reference sheets outside the website build.

## 01 · Check the circles

Download [roundness.html](roundness.html) and open it in a browser. It works offline. Select **Show full circles** and drag the slider back and forth. Try **Stereo**, **Contact** and **Open arcs**. The dashed rings reveal the full paths behind the dimming edges. The two numbers show horizontal and vertical diameters in CSS pixels. Scroll down to open the sample Features rows.

The study isolates p = 0.350–0.588 with simplified lighting. Use the film for the final optical correction, glint, enclosure and landing. The website itself follows native scroll.

[![Twelve successive poses from two true circles through contact to two exposed circular arcs](transition.png)](transition.png)

Read left to right, top to bottom. The twelve positions are 0.350, 0.390, 0.414, 0.435, 0.455, 0.471, 0.488, 0.500, 0.521, 0.541, 0.560 and 0.588. Compare panels four and five against the guide circles. In the desktop composition each ring remains 594 px across and 594 px high through contact. Only the light and horizontal position change. The radius then changes equally in every direction. Once the outer paths have gone completely dark, the open arcs can take on the precise B0 profile between 0.588 and 0.612. See [the resolved light](frames/desktop-05.png).

[arc-geometry.mjs](arc-geometry.mjs) uses the [B0 centerlines](../b0-centerlines.json). Run `node verify-circles.mjs` from this directory for 501 positions and 360 angles per ring across six nominal layouts. The check also samples both projected arc halves and verifies contact and final alignment. Check the implemented site's transforms and screen pixels separately.

## 02 · Give the product the space

[![Create width and Shape each band, each expanded with a real factory preset and four selected settings](features.png)](features.png)

The Features section uses the full text grid. A thin rule, a number, a title, one sentence and a plus identify each row. All four rows open independently. The first two include selected settings from the Anamorph factory presets “Mono To Stereo” and “Wide Master”. The last two cover monitoring and comparison. The film and stills abbreviate the prose for layout. Preserve the full product information, including nested Settings, when implementing.

| Index | Interaction | Open content |
| --- | --- | --- |
| [All closed](frames/desktop-12.png) | [Create width](frames/desktop-13.png) | [Mono To Stereo](frames/desktop-14.png) |
| [All closed](frames/desktop-12.png) | [Shape each band](frames/desktop-15.png) | [Wide Master](frames/desktop-16.png) |

## 03 · Review the timing

[The film](motion.mp4) is 1440 × 900 at 60 fps. It demonstrates one possible scrolling speed. Inspect the approach in reverse too.

| Film time | What to watch |
| --- | --- |
| 0–4.25 s | [Stereo](frames/desktop-01.png) → [narrow lens](frames/desktop-02.png) → [contact](frames/desktop-03.png) |
| 4.25–6.45 s | [Opening](frames/desktop-04.png), uniformly growing parent circles and a glint tied to the slit |
| 6.45–7.88 s | Fine adjustment of the isolated arcs, exact centerlines at 7.05 s and [unframed B0](frames/desktop-05.png) |
| 7.88–13.14 s | [Enclosure](frames/desktop-06.png) → [shrinking icon](frames/desktop-07.png) → [name](frames/desktop-08.png) |
| 13.14–15 s | [Available downloads](frames/desktop-09.png) and [Windows hover](frames/desktop-10.png) |
| 15–17 s | Release to normal flow and the closing Mono horizon |
| 17–20.4 s | Open the first row, read the preset and close it |
| 20.4–24 s | Open the second row, read the band values and return to rest |

Use [the unavailable state](frames/desktop-11.png) until approved installer URLs exist. The film illustrates enabled links. It supplies no release authorization or URLs. The studies use system typography. Fit the actual layout with the site's locally bundled Geist.

The phone studies show a 390 × 844 viewport at 2×. See [the mark](frames/phone-01.png), [active downloads](frames/phone-02.png), [unavailable downloads](frames/phone-03.png) and [the compact index](frames/phone-04.png). Stack expanded content below its summary. Use the interactive study to review the two examples on a narrow screen.

## 04 · Source and integrity

Inspect the [SVG](b0/anamorph.svg) for optical structure and the [rounded PNG](b0/anamorph-rounded-1024.png) for final appearance. Preserve the transparent margin. Both come from the [pinned master artwork](https://github.com/skyRolly/icon-vector-reconstruction/tree/35cf982f9d2e33bde5c4a1bf84b17205ce1e6b80/assets/anamorph/master). The master governs where the studies differ.

Run `shasum -a 256 -c SHA256SUMS` here to verify the 29 media, study and artwork files.
