# 0001: Gooey is geometric, and paintGroup is enough

Date: 2026-11-04. This was the spike from ARCHITECTURE.md plan step 3; the code is at `demo/spikes/gooey.tsx` and the demo switch offers both variants.

## Question

Should goo be drawn as geometry (computed paths) or with an SVG blur-and-threshold filter? And can the material contract's `paintGroup` carry the neighbour effects?

## What the spike showed

- **Geometric:** each bar is one path with a round head and concave fillets into a shared liquid pool, plus a specular glint lit from the top left (M-4). The apex sits exactly at the value, so the value edge stays truthful. It's crisp, it costs about the same as solid, and it ports to canvas.
- **Filter:** plain rects and a pool inside `feGaussianBlur` and an alpha threshold. It's softer, and neighbours would bridge on their own while moving. But the blur rounds and lowers the tops, which breaks the value-edge invariant (M-6). Every frame costs a CPU raster of the filter region per series. It doesn't port to canvas.
- **`paintGroup`** was enough for both: the pool and the filter wrapper are group-level, and nothing needed per-mark knowledge of neighbours.

## Decision

The gooey material is **geometric**. Its personality comes from the viscous travel spring (stiffness 120, damping 9), round heads, the pool, and the glint. Bridging while moving, if we want it, will be geometry: a neck between adjacent heads whose width follows their velocities, painted in `paintGroup`. It won't be a filter.

## Not verified

The motion was not watched at full frame rate, because the browser pane was hidden. The filter's raster cost was not measured. Neither changes the decision, which rests on the value-edge invariant and canvas portability.
