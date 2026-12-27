# API rules

Written before the first release (2026-12-27), after reading Radix Primitives (slider, composition) and EvilCharts' ECharts line chart. A change to a public prop has to pass these.

1. **One line works, and every part can be replaced.** `<BarChart data x y title />` is a finished chart. Children replace its layout: `ChartHeader`, `ChartTitle`, `ChartCaption`, `ChartValue`, `ChartPlot`, `ChartNote`. Parts read the chart's context and take no data of their own.
2. **Flat names, one way to do each thing.** `ChartTitle` and not `Chart.Title`, because a dotted part of a client module can't be read in a React Server Component.
3. **The root is a DOM element.** Every chart forwards its `ref` to its `<figure>` and passes `className`, `style`, `id`, `data-*`, `aria-*` and events through. Every part does the same for its own element.
4. **State is controlled or not, with one set of names.** `selected`, `defaultSelected`, `onSelectedChange(key, datum)`, and `onActiveChange(key, datum)` for the pointer and the keyboard. A key is the datum's name as a string, or `YYYY-MM-DD` on a date axis. Where a datum holds several marks, the key joins what tells them apart: `row/column` in a matrix, `series/name` in several lines, `lane/name/start` in a trace. Other state follows the same pattern: `sort` and `onSortChange` in a matrix, `time` and `onTimeChange` in a trace. Never an index: an index points at something else once the data is sorted or filtered.
5. **The same prop means the same thing in every chart.** `data`, `x`, `y`, `title`, `caption`, `unit`, `format`, `locale`, `palette`, `selectedPalette`, `material`, `motion`, `loading`, `empty`.
6. **`x` and `y` are a key or a function.** Keys are checked against the data: `y` accepts only keys that hold numbers.
7. **Missing is not zero.** `null`, `undefined` and `NaN` draw nothing and read as "no data".
8. **A chart takes the width it is given.** `height` sets the plot's height where the chart doesn't work it out from its rows.
9. **Values are values.** Every material is a constant, never a function to call in render. Options have a `create` function.
10. **The public surface is small.** Hooks, scales, springs and painters stay private until they are documented. Everything exported is a promise.
11. **State is visible to CSS.** `data-chart`, `data-variant`, `data-material`, `data-loading` and `data-empty` on the root, `data-active` and `data-selected` on marks. All class names start with `dc-`.

## Known gaps

- `y` is a list of keys in `StackedChart`, `MultiLineChart` and `MatrixChart`, and one key everywhere else. `LineChart` stays one series, because its area is the drawing.
- A trace has no zoom, so a run with hundreds of short steps is hard to read.
- `GaugeChart` takes a `value` and no `data`: it has one number.
- The outline in a radar (`against`) is one extra profile, not a list.
- Sentences in the forecast's headline are in English. `ChartCaption` replaces them.
- No data table for screen readers yet. Values are read one at a time with the arrow keys.
