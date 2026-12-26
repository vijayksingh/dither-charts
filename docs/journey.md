# Journey

## Forecasts

### A forecast drawn in dust (2026-12-26)

- **The itch:** the owner asked to "try again and build something cool".
- **How we found it:** the ideas notebook in dither-icons (`docs/components/DITHER-IDEAS.md`, section 13) had a chart idea nobody had built: draw the probability of a forecast as dither density.
- **The system behind it:** a forecast usually gets a dashed line or a shaded band. A band has an edge, and the edge suggests more certainty than the forecast has. Dither can thin out without an edge.
- **What we chose:** the known days are the lit dither slab from the line chart, ending at today. After today the values turn to dust, and dust past the storage limit turns orange. Dragging the day back recomputes the forecast from the days before it, and a thin line shows what happened next.
- **Media hook:** a clip of the day being dragged back while the dust swings after it. Page: `demo/prototypes/forecast.html`.

### The dust stopped being a cone (2026-12-26)

- **The itch:** "the dust falling off goes way too linear if we can have the dust thing bit more expressive".
- **The system behind it:** the first version lit each dot by its plain probability. That is always a smooth cone, so no tuning of the dots would have helped.
- **What we chose:** 30 wisps of different weight and width, curling tightly near the day and in longer sweeps far from it. On each day their centres are scaled to the forecast's middle and spread. The curls themselves are drawn, not simulated.
- **Motion:** the dust moves only when the day or the limit moves. The far end trails the near end, the cloud billows, then it settles.
- **What we dropped:** a sharper, curlier version that looked like tangled string.
- **The proof:** looked at in the browser at rest, mid-drag and settled, at desktop and phone width. A frame took about 2 ms to compute on the laptop, measured before the final tuning.

## Open gaps

- The forecast is a prototype page. It isn't in the library, and the other three materials have no version of it.
- It has only been looked at on a dark page.
- Reduced motion is written but hasn't been watched.

## Shipped · 2026-W52

- Nothing released.
