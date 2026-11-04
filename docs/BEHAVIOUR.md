# Dither behaviour kit

Status: **draft for owner review.** Gooey components have liquid and metallic ones have light. Dithered charts have **cells**. Every moment of personality comes from the cell grid changing state, and never from a decoration laid on top of it. Each chart uses this kit; a chart never invents its own moment.

Material rules M-1 to M-8 from `../dither-icons/docs/MATERIAL.md` still apply. B-rules extend them for interaction.

## The one physics: Bayer dissolve

**B-1 Values change by dissolve.** When a mark's value changes, its edge travels in whole-cell steps, and cells switch on (or off) in Bayer threshold order, so the material *fills in* instead of sliding. Tone changes do the same: density rises one threshold band per tick. Nothing interpolates sub-cell.

**B-2 Only on cause.** Motion happens on entrance, data change, hover, focus, selection and loading, and on nothing else. A chart at rest is still. No idle animation.

**B-3 Grid never moves (M-5).** Cells switch state in place; the grid is anchored to the chart origin. Dissolve order is fixed by the matrix, so the same change always looks the same. No per-frame randomness.

## Four lineages, four jobs

Each lineage owns exactly one layer. A lineage never appears outside its layer; that keeps four references from becoming a costume.

| Layer | Lineage | Owns | Primitives |
| --- | --- | --- | --- |
| **Time** | Handheld (Game Boy) | the clock every motion runs on | `stepClock` at 15fps; number tick-up like a score counter, one digit column at a time |
| **Change** | Demoscene (Pico-8) | transitions between states | dissolve (B-1); dissolve wipe between datasets; palette cycle **only while loading** |
| **Attention** | CRT phosphor | hover and focus light | cells under the pointer light at once and fade over 4 ticks (afterglow); active mark gains one tone band (bloom); one scanline sweep across a mark on focus |
| **Pointer** | 1-bit Mac / HyperCard | selection, cursor, readout | inverted fill on selection; marching-ants outline on a brushed range; 1-cell crosshair snapped to the grid; tooltip as a tiny window with a hard 1-cell shadow |

## Primitive inventory

Each is built once, specified across every state, and demoed on the specimen page before any chart uses it.

1. **`stepClock`**: a shared 15fps tick (66.7ms). All kit motion advances on it, so nothing on a page runs out of phase. It pauses off-screen and in hidden tabs (M-7).
2. **`dissolve(from, to)`**: per-cell on/off schedule from Bayer order; the edge moves at most N cells per tick (default 2), so travel time scales with distance, like mass.
3. **`afterglow`**: per-cell intensity that decays 1 → 0 over 4 ticks (1, .6, .3, .1), drawn as an extra tone band, never as opacity on the mark.
4. **`tickNumber`**: value readouts roll digit columns from right to left, one step per tick, in tabular numerals.
5. **`marchingAnts`**: a 1-cell dashed outline whose dash offset advances one cell per tick.
6. **`crosshair` + `pixelTip`**: grid-snapped crosshair and a window-style tooltip (1px rule, 1-cell hard shadow, no blur, no radius).
7. **`paletteCycle`**: rotates palette stops one per 2 ticks; allowed only in the loading state.

## States every chart must cover

Rest, hover, focus (keyboard: arrow keys step between marks), pressed, selected, brushed range, loading, empty, error, and data change. The specimen page shows each one with the kit.

## Reduced motion and access

- **B-4** Under `prefers-reduced-motion`, a dissolve becomes a single cut to the final frame, afterglow is a static one-band highlight, ants are a solid dotted outline, and the palette cycle becomes a static "loading" label (M-7).
- **B-5** Each change has a non-motion signal too: the solid value edge (M-6), the text readout, or an ARIA live update for keyboard focus.
- **B-6** `forced-colors`: the dither drops out and marks keep system-color outlines (M-8).
