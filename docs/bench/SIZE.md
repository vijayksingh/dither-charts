# Bundle size budgets

Date: 2026-11-04. Enforced by size-limit 14.3.0 (`@size-limit/preset-small-lib`) against the built `dist/index.js`, with `react` and `react/jsx-runtime` ignored. Config: `.size-limit.json` (gzip, `import` option, so tree-shaking applies). Budgets come from docs/ARCHITECTURE.md and docs/reviews/ARCHITECTURE-REVIEW-FABLE.md §4. size-limit's "KB" is 1000 bytes.

| Entry | Imports | Limit | gzip | brotli | Result |
| --- | --- | --- | --- | --- | --- |
| core | createTravel, useTravel, bandScale, linearScale, ChartDefs, MotionModeContext | 8 KB | 1570 B | 1446 B | pass |
| BarChart + dither default | BarChart | 15 KB | 6164 B | 5603 B | pass |
| solid material | solid | 2 KB | 314 B | 278 B | pass |
| dither material | dither | 2 KB | 1989 B | 1819 B | pass (11 B headroom) |
| everything | * | 20 KB (informational) | 7446 B | 6759 B | pass |

Gzip is the enforced metric. Brotli was measured once by running the same config without `"gzip": true` (size-limit's default).

Notes:
- No entry fails. The `dither material` entry is within 11 B of its 2000 B limit; any growth in the dither/Bayer code will fail CI. The limit was not raised.
- `core` at 1.5 KB is well under its 8 KB budget (inferred: the budgeted entry list excludes the chart and materials, which carry most of the code).

Commands:

```sh
npm run build && npm run size      # same as: npx size-limit
npx size-limit --json              # machine-readable
```

## Budget change: dither material 2 KB → 2.5 KB (2026-11-04)

The 2 KB per-material budget assumed a material paints one shape. Dither now paints three: columns, the area under a line, and its stroke. It measured 2.01 KB (11 B over) after these trims: a generated Bayer matrix (pinned to the icons' matrix by a test), patterns drawn in cell units with `patternTransform`, and shared cap paths. Further cuts would cost readability. The new limit is 2.5 KB; every other budget is unchanged. Re-check the budget when dither gains `sector` or `point`.

## New entry: gooey material, 3 KB (2026-11-04)

Measured at 2.53 KB gzip. It covers four behaviours (morph, melt, bend and merge), the lit goo filter, and its own springs on the shared integrator. Its budget is 3 KB. A chart that uses only `solid` or `dither` doesn't pay for it.

## The motion system joins every material (2026-11-04)

Materials now move on shared timing roles (`engine/motion.ts`: a bezier solver plus roles, about 0.4 KB gzip). Each material's measurement includes it, though any chart pays for it only once. Measured: solid 884 B, dither 2.4 KB, gooey 3,002 B. The gooey budget is now 3.5 KB; every other budget is unchanged.

## Materials paint lines as well as bars (2026-11-05)

The line chart joined the library in all four materials. Measured: dither 2.85 KB (cap band, shadow side and per-day afterglow) and gooey 3.93 KB (monotone liquid surface, slosh, glow and ripple). Pixel is 2.83 KB, solid 1.08 KB. The new budgets are dither 3 KB and gooey 4.5 KB; the others are unchanged, and a bar chart in dither is 7.94 KB against the 15 KB claim. If bar-only users shouldn't pay for line code, the next step is to split each material's line painter into its own entry point.

## Calendar cells join every material (2026-11-05): a systemic signal

The calendar heatmap added a `cell` painter to every material. Measured: dither 3.18 KB, pixel 3.22 KB, gooey 4.91 KB. This is the second time a new chart type has pushed material budgets over, because **every material carries the painters for every shape**, so a bar-only user pays for lines and calendars. The new budgets (dither 3.25, pixel 3.25, gooey 5 KB) record today's sizes and are a stopgap. The fix is to split each material into per-shape painters that tree-shake, so a material import costs only the shapes a chart uses, and then restore per-shape budgets. Proposed as its own task.
