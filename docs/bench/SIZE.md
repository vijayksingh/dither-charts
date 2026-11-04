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
