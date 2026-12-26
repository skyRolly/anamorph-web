# Anamorph · The icon reveal

[Implementation brief](IMPLEMENTATION.md) · [Motion study](motion.mp4) · [Desktop and phone frames](frames/) · [B0 master artwork](b0/)

The visitor starts with a single horizon. Two overlapping circles separate, light forms at their point of contact and the same two arcs settle inside the product icon. The first horizon returns along the bottom of the page.

[![Contact, separation, enclosure, download layout and closing horizon](overview.png)](overview.png)

The material in this directory covers the new ending. Keep the opening from the [first study](../frames/). Follow the [implementation brief](IMPLEMENTATION.md) where older notes call for the standalone vectorscope or Width slider. These files are design references and must stay out of the published site.

## What to compare

[The motion study](motion.mp4) is an 18-second, silent 1440 × 900 concept film beginning at Stereo. The existing Mono opening precedes it on the site. It is a simulated scroll, a hover, then a disclosure interaction. Scrub in both directions. Treat the times as viewing cues. The real website runs on native scroll position.

| Approximate film time | What to look for |
| --- | --- |
| 0–3.3 s | Two crossing rims converge, without a detached star at the center. |
| 3.3–5.5 s | The slit widens. A narrow streak, the brighter right shoulder and the exact tapered arcs resolve. |
| 5.5–8.4 s | The square becomes visible around the existing light and recedes with it. |
| 8.4–12.2 s | Product name, motto and platform actions settle. The Windows action demonstrates a hover. |
| 12.2–18 s | Normal page scroll, the responsive illustration, a disclosure transition and the final horizon. |

The diagram in [the overview](overview.png) crops four poses for comparison above two full desktop frames. The individual frames below are full compositions.

| File in `frames/` | Intent |
| --- | --- |
| [desktop-01](frames/desktop-01.png) | Stereo reference pose for this segment |
| [desktop-02](frames/desktop-02.png), [desktop-03](frames/desktop-03.png) | Narrow lens and near contact |
| [desktop-04](frames/desktop-04.png), [desktop-05](frames/desktop-05.png) | Opening and resolved unframed optics |
| [desktop-06](frames/desktop-06.png), [desktop-07](frames/desktop-07.png) | Enclosure emerging, then the same icon reducing in size |
| [desktop-08](frames/desktop-08.png) | Text appearing only after the name has clearance |
| [desktop-09](frames/desktop-09.png), [desktop-10](frames/desktop-10.png) | Approved-link layout in the resting and Windows hover states |
| [desktop-11](frames/desktop-11.png) | Preview state while all three download links are unavailable |
| [desktop-12](frames/desktop-12.png), [desktop-13](frames/desktop-13.png), [desktop-14](frames/desktop-14.png) | Closed Features, band focus and an example of expansion |
| [phone-01](frames/phone-01.png) | Large unframed B0 on a 390 × 844 layout |
| [phone-02](frames/phone-02.png), [phone-03](frames/phone-03.png) | Active and unavailable phone states |
| [phone-04](frames/phone-04.png) | Compact Features, target formats and closing horizon |

All frame names end in `.png`. Phone frames are rendered at 2×. These are design studies drawn with system typography. Use the website's own local Geist font and measure the actual rendered copy. The film shows an illustrative active-download state. It supplies no installer URLs or approval to publish software. The example disclosure is shortened for the film. Preserve the full verified product details on the site. For surfaces too small to hold the composition, adapt the layout.

## Source of truth for the mark

The two unmodified files under `b0/` come from the [Anamorph master artwork](https://github.com/skyRolly/icon-vector-reconstruction/tree/35cf982f9d2e33bde5c4a1bf84b17205ce1e6b80/assets/anamorph/master). The implementation brief records their SHA-256 digests. Inspect [anamorph.svg](b0/anamorph.svg) for layer names and geometry. Use [anamorph-rounded-1024.png](b0/anamorph-rounded-1024.png) for final optical appearance. Preserve the full square, including transparent insets. Follow the real artwork if the movie encoding or a sampled design frame differs.

Use [the B0 centerlines](../b0-centerlines.json) to check geometry against the original paths. The former vectorscope ending and its test positions are superseded. To verify the 22 visual assets locally, run `shasum -a 256 -c SHA256SUMS` from this directory.
