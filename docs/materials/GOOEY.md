# Gooey material

Status: **design, before implementation** (2026-11-04). It replaces the spike in `demo/spikes/gooey.tsx`, which the owner judged not polished or delightful.

References: libraries.dev Gooey (owner's link; source notes in `docs/research/GOOEY.md`) and algorecall's segmented melt (`../algorecall/src/platform/ui/buttons/Segmented.tsx`).

## Why the spike fell flat

It was an engineering comparison (geometric vs filter), not a material. The liquid never *did* anything: there was no storyboard of chart behaviours, no lighting, a flat strip for a pool, and motion nobody watched. Both references show what was missing: the liquid acts, it's lit, and everything crisp sits above it.

## The material in one line

Bars are **lit liquid standing in a pool**. Values, selection and attention move the liquid; the value edge and labels stay sharp on top.

## Owner review, 2026-11-04

- **No value line on top:** the readout and tooltip state the value.
- **Jelly body:** a core glowing toward the light, a deeper rim and slight translucency, so goo reads as liquid in a still frame and not as solid with round corners.
- **Merge only while moving.**

The layer list below is the original design. The jelly filter replaced the rim-light-only face, and there is no crisp layer.

## Layers (bottom to top)

1. **Edge layer (goo):** the same shapes shifted down by the depth and filled one step darker. This is algorecall's front edge, which gives the liquid thickness.
2. **Face layer (goo):** bars, the pool, travelling blobs and pinching drops in the face colour. Blur and alpha-threshold make touching shapes fuse. Each colour gets its own goo group so the hues stay pure.
3. **Light (inside the face goo):** a soft top-left highlight shape that rides each bar's head and is clipped by the gooed face, so it bends with the liquid (M-4).
4. **Crisp layer (no filter):** the value edge (a short line at the exact value), gridlines, labels and markers. The liquid can wobble, but the number never does (M-6). This reverses decision 0001's objection; see 0002.

## Behaviours (each is an option; `goo={{morph, melt, bend, merge}}`, all on by default)

### Morph: values change
- **Verb and object:** the data changes, and the liquid in each bar flows to its new level.
- **Invariant:** the bar's column and baseline stay put; the crisp value edge goes straight to the new value.
- **Causal parts:**
  - The **top leads** on a stiff spring.
  - The **body follows** on a soft, delayed spring, so a growing bar stretches thin and a shrinking one bulges, then the jelly overshoots and settles.
  - Bars start **40 ms apart**, left to right.
- **Neighbour boundary:** this is not dither's fill-in, which changes density; here the shape itself changes.
- **Forbidden:** a uniform ease-in-out on height; a scale transform.

### Melt: selection moves
- **Verb and object:** selection moves from bar A to bar B, and a blob of the signal colour runs across.
- **Invariant:** both bars keep their values. Only the signal liquid travels, along the pool's surface.
- **Causal parts:**
  - The blob's **leading edge** heads for B (stiff spring) while the **trailing edge** lets go late (soft spring, 35 ms lag), so the blob stretches across the pool.
  - A **drop** stays at A and shrinks, pinching off through the goo over 340 ms.
  - At B, the signal colour fills the bar up from the pool.
- **Neighbour boundary:** this is not a colour crossfade; the colour *travels*.
- **Forbidden:** recolouring both bars in place; an arrow.

### Bend: attention
*Revised 2026-11-04 after owner review: neighbours make room instead of leaning in, and there are no feet bridges, because welding at rest looked ugly.*
- **Verb and object:** the pointer or focus is on a bar, which swells and pushes its neighbours aside.
- **Invariant:** values and edges don't move; only the body's width and the feet change.
- **Causal parts:**
  - The hovered bar widens by a few px.
  - Its two neighbours **lean** toward it at the head (a small skew).
  - Their feet bridge in the pool.
  - On leave they release on the bounce spring.
- **Neighbour boundary:** this is not dither's afterglow (light); goo answers attention with shape.
- **Forbidden:** a glow, a scale on the whole bar, dimming by opacity.

### Merge: the pool
*Revised 2026-11-04 after owner review: merge happens only in motion. At rest the bars stand apart as drops.*
- **Verb and object:** the bars stand in one liquid pool along the baseline.
- **Invariant:** the baseline is where zero sits, and the pool never rises above it by more than its fixed depth.
- **Causal parts:**
  - Feet flow into the pool with concave necks.
  - A bar falling to zero **sinks into the pool**: its head rounds off and is absorbed.
  - A bar rising from zero **draws up out of the pool**.
- **Neighbour boundary:** this is not a baseline rule; the pool is the same liquid as the bars.
- **Forbidden:** a separate floor rectangle in another colour.

## Motion

- **Bounce:** 0.5 by default, mapped to spring damping.
- **Stagger:** 40 ms.
- **Overshoot easing:** used for discrete moves. libraries.dev uses `cubic-bezier(0.34, 1.56, 0.64, 1)` over 550 ms. We use our own springs with matching character.
- **Reduced motion:** no filter, no morph, no melt, no bend. Bars jump; selection changes colour in place; the pool stays as a static shape (C-4).

## Cost controls

- One filter per colour layer, with a tight `userSpaceOnUse` region.
- The filter is off above 60 marks, under reduced motion and in forced colors. Shapes then render geometric (the spike's paths) so the chart still reads.

## Motion revision (2026-11-04, after transitions.dev)

The owner said the goo transitions didn't feel right and pointed to transitions.dev (`docs/research/TRANSITIONS.md`). Motion is now one library-wide system of roles (`src/engine/motion.ts`), and the gooey material maps onto it:

- **Data never overshoots.** Heads travel on `MOTION.grow` (400ms, smooth-out) and land exactly on the value. The jelly comes from the body letting go 70ms late and catching up so both land together, then a 180ms landing squash: a 3px dip and 2px widen, below the value only.
- **Closes are faster and plain.** A shrinking bar moves as one on `MOTION.shrink` (250ms), with no lag and no beat.
- **Stagger** is 40ms per bar, capped at 280ms in total, and applies only to bars at rest. A retarget mid-flight continues from where the bar is.
- **Melt** overlaps its stages in about 350ms: the blob crosses in 250ms with its trailing edge 40ms behind, the fill starts at 60% of the crossing and takes 200ms, and the drop pinches off in 200ms.
- **Hover:** in over 200ms with no overshoot; out over 350ms with a 4% bounce.
- **The pool is gone.** Merging happens only when the selection blob travels. The landing beat gives arrivals their weight instead (the owner's choice).
- **Budget test** (`tests/motion.test.ts`): data arrives within `MOTION.budget` (700ms); decoration fits `MOTION.tail` (200ms); melt is at most 400ms.

## Redesign: liquid level in a vessel (2026-11-04)

The owner rejected the jelly drops: the round-headed upright pills read as phallic, and the motion felt wrong. The cause: goo's vocabulary (round blobs, which suit dots and menus) had been stretched into columns, and every version was built without watching the motion. Agreed replacement:

- **Shape:** each column is a vessel and the liquid's level is the value. Square shoulders, small foot corners, a flat surface with a gentle sine meniscus (1.2 px) that meets the walls exactly at the value and only dips between them.
- **Light:** from above. A gradient runs light → body → shadow downward, with a thin glint along the surface and a faint inner wall glint.
- **Data:** the level travels on the motion roles with no overshoot. The surface sloshes in proportion to the level's speed and calms within the decoration tail.
- **Selection:** communicating vessels. The old column drains its signal colour, a goo blob runs through a pipe under the baseline, and the new column fills from below. This is the only goo merge.
- **Hover:** the liquid lifts toward the light and its glint brightens.
- **Review method:** a filmstrip page (`#film`, `demo/Filmstrip.tsx`) steps the real material at 60 fps and draws frames side by side, so motion can be inspected without a live clock. DialKit sliders tune radius, meniscus, slosh and glint live.

The earlier sections above (drops, pool, bend) are superseded.
