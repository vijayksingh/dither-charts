# Brief: new chart prototypes in the established taste

For agents prototyping a new chart type. Read all of this before drawing anything.

## What you are making

One standalone HTML page, `demo/prototypes/<chart>.html`, with no build step: inline `<style>` and `<script>`, plain SVG. The dev server serves it at `http://127.0.0.1:4193/prototypes/<chart>.html`; it is already running, so do not start another. The page shows **your chart type in each of the four materials** on the same realistic data:

- **Dither:** see "Materials" below.
- **Pixel:** see "Materials" below.
- **Solid:** see "Materials" below.
- **Gooey:** see "Materials" below.

Each material gets its own hover behaviour, also described below.

Copy the page skeleton (tokens, `chrome()`, layout, caption style) from `demo/prototypes/pixel.html`. It is the most recent approved page.

## The taste (owner-approved)

Approved:

- **The dither look:**
  - **Approved work:** `src/material/dither.tsx` and the bar chart in the demo at `http://127.0.0.1:4193/`.
  - **Form:** a lit cap, a shadow side, and a front face that is a window onto one fixed light field, lit from above.
  - **Grid:** an ordered Bayer 8×8 dither at a whole-pixel pitch.
- **The pixel look:**
  - **Approved work:** `demo/prototypes/pixel.html`.
  - **Pixels:** visible 8px pixels.
  - **Shading:** sprite shading, with a lighter left column, a darker right column, a lit top with softened corners and a darker foot.
  - **The remainder:** shown as a shorter pixel.
  - **Hover:** the pointer is a light. Nearby pixels glow, and slow, smooth ripples spread through the grid.
- **Gooey:**
  - **Approved work:** `src/material/gooey.tsx` and `docs/materials/GOOEY.md`.
  - **What it is:** liquid levels in vessels.
  - **Surface:** flat, with a gentle meniscus that meets the walls at the value. It is lit from above with a glint.
  - **Merging:** goo merges only while liquid travels.
- **Motion (`src/engine/motion.ts`, `docs/research/TRANSITIONS.md`):**
  - **Data:** never overshoots.
  - **Speed:** closes are faster than opens.
  - **Hover:** in is direct; out may be springier.
  - **Stagger:** 40ms per item, never more than 280ms in total.
  - **Budget:** data arrives within 700ms.
  - **Decoration:** may add 200ms at most.
- **Palette:** dither-family palettes only (`src/palettes.ts`), muted. Tide is the default. The selection colour is a contrasting palette (`src/material/ramp.ts` `SIGNAL`).
- **Chrome:** crisp monospace labels with tabular figures, quiet gridlines, one light from the top-left (rule M-4 in `../dither-icons/docs/MATERIAL.md`).

Rejected, and why. Do not repeat any of these:

1. **The flat 1-bit retro kit:** dither used as the motion engine, with no form, light or colour.
2. **Borrowed colours** from another product (craftingattention). Use our palettes.
3. **A solid "value line"** drawn on top of gooey bars: it read as a lid.
4. **Round-headed upright pill bars:** they read as phallic.
5. **Jelly that looked like solid with round corners:** a material must read in a still frame, not only in motion.
6. **Merging everything at rest:** it welded neighbours and looked ugly.
7. **The LED dot-matrix panel:** too literal and crudely crafted. Its owner verdict was "crass". The brief is an *illusion* of the medium, tasteful and crafted, never a costume.
8. **Pixel cues 2–4px wide:** invisible at reading size ("no pixelation anywhere"). The medium must be the first thing you read; restraint comes from palette, light and composition, not from hiding the effect.
9. **Global colour bands:** they made bars read as a stacked chart. Never let shading imply a second data series.
10. **Aggressive light waves:** they must be slow and soft.
11. **Busy detail:** for pixel art, the owner preferred the simpler version over the version with glint, dithered seams and bevel.

## Process (required)

1. **Decide your chart's semantics first.** What is the mark? Where is the value edge? What does selection mean? What does the material mean for this shape? For example, a gooey donut is liquid in a ring-shaped vessel, and a pixel line is a stair-stepped pixel path.
2. **Build stills for all four materials, then hover.**
3. **Look at your page in the browser** at reading size and zoomed in. Use the in-app browser tools if you have them. Critique against the rejected list above. Fix what fails. Repeat at least once.
4. **Write the critique as an HTML comment at the top of the page:** what you tried, what you rejected yourself, and what is still uncertain. Never claim the owner's approval.

## Hard rules

- **Write only your own `demo/prototypes/<chart>.html`.** Do not edit any other file. Do not commit. Do not start or stop servers.
- **Accessibility:** each chart is one keyboard stop (`tabindex="0"`); ← and → move between data points; a visually hidden live region announces the value; `prefers-reduced-motion` keeps hover feedback without travelling motion.
- **Plain SVG and CSS only**, no libraries.
- **Use realistic data** that fits the chart; values from "lessons completed" or a similar learning domain are fine.
