# 0002: Gooey uses the filter, with the value edge drawn crisp above it

Date: 2026-11-04. This **reverses 0001**.

0001 chose geometric goo because the blur-and-threshold filter lowers and rounds the value edge. The owner judged the result flat and undelightful, and pointed to two references: libraries.dev's Gooey (`docs/research/GOOEY.md`) and algorecall's segmented melt. Both draw a filtered liquid layer under unfiltered, crisp content. That resolves 0001's objection: the exact value edge is a crisp line drawn **above** the goo (`Mark.edge`), so the liquid can bulge, lag and overshoot while the number stays exact (M-6).

The light is built on the **merged** silhouette, after liquid-gooey's shadow stack. The goo alpha, offset and cut from itself, gives a top-left rim in the highlight and a bottom rim in the shade, and a CSS drop shadow wraps the SVG filter for lift. So the light follows every neck and bridge, where hand-placed highlights looked like stickers.

Behaviours (morph, melt, bend, merge) are options of `gooey({...})`; see `docs/materials/GOOEY.md`. The cost controls from 0001 still hold: one filter per colour layer with a tight user-space region, and no filter above 60 marks or under reduced motion.
