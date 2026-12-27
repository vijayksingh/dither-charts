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

## Per-shape painters: budgets per slice (2026-11-05)

Each material is now composed of per-shape painters (`compose`, ARCHITECTURE.md "Per-shape painters"), so a chart pays only for the shapes it draws. Each chart defaults to its own dither slice and falls back to its own solid slice; `usePaint` no longer imports the full `solid`. Rendering is unchanged: every chart × material renders byte-identical markup, and stepped frames through hover, selection and data change match the old materials exactly.

What a bar-only dither user pays (gzip, size-limit 14.3.0, react ignored):

| Import | Before | After |
| --- | --- | --- |
| `BarChart` (dither default, solid fallback) | 8,522 B | 7,690 B |
| the dither material (`dither` → `ditherBars`) | 3,177 B | 2,748 B |
| the solid material (`solid` → `solidBars`) | 1,385 B | 1,183 B |

The other charts: `LineChart` 8,828 → 8,097 B; `CalendarChart` 8,743 → 7,574 B. Core is unchanged at 2,148 B. Whole materials still exist and cost a little more than before (the composition layer): dither 3,579 B, pixel 3,755 B, solid 1,773 B, gooey 5,416 B; everything is 18,937 B.

Budgets are now per slice; each limit is the measured size rounded up to the next 0.25 KB, so any growth fails CI:

| Entry | gzip | Limit |
| --- | --- | --- |
| core | 2,148 B | 2.25 KB |
| BarChart + default | 7,690 B | 7.75 KB |
| LineChart + default | 8,097 B | 8.25 KB |
| CalendarChart + default | 7,574 B | 7.75 KB |
| dither · bars / line / calendar | 2,748 / 2,749 / 2,237 B | 2.75 / 2.75 / 2.25 KB |
| pixel · bars / line / calendar | 2,770 / 2,355 / 2,168 B | 3 / 2.5 / 2.25 KB |
| solid · bars / line / calendar | 1,183 / 1,349 / 1,415 B | 1.25 / 1.5 / 1.5 KB |
| gooey · bars / line / calendar | 3,281 / 2,970 / 3,434 B | 3.5 / 3 / 3.5 KB |
| everything | 18,937 B | 19 KB |

Module-level property reads defeat tree-shaking (esbuild keeps `const P = PIXEL.size` and everything it reaches), so painters read plain constants (`SIZE`) or build timings in functions. The same leak already exists outside this change: `GOOEY` (via `DURATION.fast`), `GLOW` and `GLIDE` are retained by every import, core included. Removing it is the next size win.

## Cross-module constants no longer leak (2026-11-05)

`GOOEY`, `GLOW` and `GLIDE` read another module's tokens (`DURATION.fast`, `1 - 1 / BANDS`, `EASE.smooth`). Bundlers treat a top-level property read as possibly side-effectful, so all three stayed in every bundle, core included. Each is now built in a `/* @__PURE__ */` call, and a bundle of core no longer contains them. Measured gain: about 10 B gzip per bundle (core 2,148 → 2,140 B). The objects were small, so the saving is far below the 0.4 KB first estimated. The rule stands for new code: **a top-level constant that reads another module's tokens must be built in a pure call, or it ships everywhere.**

## The limits are back (2026-12-27)

The rewrite to one API (a054133, that morning) replaced the rows of this table and left the limit off every one, so the size check could not fail for most of a day. It wasn't noticed until the table was used as an example. The limits below follow the rule above: the size measured in the 16:00 build, rounded up to the next 0.25 KB.

They stop further growth. They don't say that the growth so far is right. `BarChart` was 7,690 B in November and is 13,495 B now, and `LineChart` went from 8,097 B to 14,198 B. The new API, variants and colors came in between, and nobody has looked at which of them costs what.

| Entry | gzip | Limit |
| --- | --- | --- |
| BarChart | 13,495 B | 13.5 KB |
| LineChart | 14,198 B | 14.25 KB |
| RankedChart | 13,881 B | 14 KB |
| DonutChart | 11,608 B | 11.75 KB |
| CalendarChart | 10,527 B | 10.75 KB |
| ForecastChart | 17,901 B | 18 KB |
| StackedChart | 9,385 B | 9.5 KB |
| ScatterChart | 11,610 B | 11.75 KB |
| RadarChart | 9,473 B | 9.5 KB |
| GaugeChart | 8,044 B | 8.25 KB |
| MultiLineChart | 10,983 B | 11 KB |
| IntervalChart | 10,042 B | 10.25 KB |
| MatrixChart | 9,919 B | 10 KB |
| one material, one chart | 2,903 B | 3 KB |
| palettes only | 1,115 B | 1.25 KB |
| everything | 53,258 B | 53.5 KB |
