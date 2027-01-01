# Changelog

What changed in each version of `@unlocalhosted/dither-charts`. Changes to the icons and the website are at [dithered.dev/changelog](https://dithered.dev/changelog).

## Not on npm yet

- Gooey charts are jelly. Each bar, line and area is one soft body that sways when you touch it and settles in under a second. The end that shows the value stays where the value is.
- This works in every kind of chart, and gooey no longer draws the halftone dots.
- The README imports from `dither-charts`. The install command sets that name up, and imports with the full name go on working.

## 0.1.0 (2026-12-27)

The first version has 13 SVG charts for React 18 and later.

- Nine everyday charts: `BarChart`, `LineChart`, `RankedChart`, `DonutChart`, `StackedChart`, `ScatterChart`, `RadarChart`, `GaugeChart` and `CalendarChart`.
- Three for comparing models: `MultiLineChart`, `IntervalChart` for scores with a 95% range, and `MatrixChart` for several measures at once.
- `ForecastChart` draws the days ahead as dust that is dense where a value is likely. Drag the day back to compare an old forecast with what happened, or drag the limit to see when the value may reach it.
- Every chart comes in dither, pixel, gooey and solid. You import only the material you use.
- Bar, line, ranked and forecast charts have four looks: halftone, counted, window and shaded. The donut has its own four: raised, flat, stepped and textured.
- Use a named palette or five colors of your own. The named ones have separate inks for light and dark pages.
- Children replace a chart's layout, with parts such as `ChartTitle`, `ChartValue`, `ChartPlot` and `ChartReference`.
- Arrow keys read the values, and the charts follow the visitor's reduced-motion setting.

### Known problems

- Stacked bars, radar and several lines start in the `iris` palette. The README says every chart starts in `tide`.
- Give each chart a `title` or an `aria-label`. Without either, a screen reader finds no name for it.
- `ForecastChart` has no `onActiveChange`, though the README lists it for every chart.
- A bar chart accepts a material made for lines without a type error.
- The next version will rename `--page-ground` and `--page-ink`, so that every CSS variable starts with `--dc-`.
