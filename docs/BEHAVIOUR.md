# Dither charts: material and behaviour

Status: **draft, confirmed with the owner 2026-11-04.** It replaces the first kit, which the owner rejected.

## Why the first kit failed

It was derived from a written rulebook ("four retro lineages, one layer each") instead of from the owner's existing work. It made dither the **motion engine**: flat 1-bit columns whose density stepped at 15fps, with no form, no light and no colour. It also stacked four primitives before a single real chart was reviewed, so every layer built on the wrong premise.

## The reference

The quality bar is craftingattention's pixel material (`../craftingattention/app/src/components/home/materials/PixelSurface.tsx`, `subjects/IsometricMaterial.tsx`, `docs/design/PIXEL-HOMEPAGE-SYSTEM.md`):

- Marks are **objects with form**: a lit top, a front face and a shadow side.
- Dither is the **surface** of the object: a fixed ordered texture that never animates as noise.
- There are four tones per hue (highlight, light, body, shadow). One hue is the material, and a second hue (teal) only ever marks the signal: the selected or causal thing.
- Geometry moves **smoothly**, through springs or scrubbing, and readouts are monospace with tabular figures.

Dither charts take the same craft with their own look: a **frontal** camera, not isometric.

## Material

- **C-1 Light field.** The front faces of all marks show one fixed field of light that is anchored to the plot. Light comes from above (M-4), so higher cells are lit more. A mark is a window onto that field: when it grows it reveals brighter cells, and the grid never moves (M-5).
- **C-2 Form.** Each mark has a short oblique extrusion: a highlight top cap with fine texture (this is also the solid value edge, M-6) and a shadow side.
- **C-3 Hues.** The material hue is lilac and the signal hue is teal. Neutral structure (axes, labels) comes from the page ink.

## Behaviour: smooth by default, retro at payoffs

- **C-4** Geometry moves on springs. Under reduced motion, it jumps straight to its end state.
- **C-5** Four retro moments survive, each only at its payoff:
  - **Fill-in** (from the dissolve): cells that a growing mark has just revealed start sparse and fill in over 4 clock ticks, in Bayer order. This happens only on arrival, never during idle.
  - **Afterglow trail**: a hovered or focused mark's field lifts by bands at once, and on release falls back one band per tick.
  - **Score counter**: the readout rolls its digits on the 15fps clock.
  - **Retro buttons**: a hard 1-cell shadow and a press that drops by exactly one cell.
- **C-6** Nothing moves at rest.

## Process

One complete chart is built first and reviewed side by side with craftingattention's shelf. Primitives are extracted only after the owner approves that chart. The earlier specimen stays at `#kit` for traceability.
