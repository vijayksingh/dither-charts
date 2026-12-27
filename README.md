# Dither Charts

Dithered SVG charts for React: forecast, bar, stacked bars, line, scatter, ranked bars, donut, radar, gauge and calendar, plus four for comparing models and reading agent runs. Each one comes in four materials: dither, pixel, gooey and solid.

See them all at [dithered.dev/charts](https://dithered.dev/charts).

## Install

```sh
npm install @unlocalhosted/dither-charts
```

React 18 or later is the only peer dependency.

## Use

```tsx
import { ForecastChart } from '@unlocalhosted/dither-charts';
import '@unlocalhosted/dither-charts/styles.css';

const days = [
  { date: '2026-10-12', gb: 186 },
  { date: '2026-10-13', gb: 190 },
  // one entry per day
];

<ForecastChart data={days} x="date" y="gb" unit="GB" title="Storage used" defaultLimit={500} />
```

The charts use hooks and browser events. In Next.js, import them from a file that starts with `'use client'`.

## Charts

| Component | What it draws |
| --- | --- |
| `BarChart` | One bar for each value |
| `LineChart` | One series, with the area under it. A missing value leaves a gap |
| `RankedChart` | Rows sorted by value, which move to new places when the order changes |
| `DonutChart` | Each value as a share of the total, with a list beside the ring |
| `StackedChart` | Several values for each name: `stacked`, `grouped`, or as a `share` of 100% |
| `ScatterChart` | Two numbers for each datum, over dots that swell where points crowd |
| `RadarChart` | Several values of one thing, with an optional outline to compare against |
| `GaugeChart` | One value between two ends, with an optional target |
| `MultiLineChart` | One line for each series, named at its end |
| `IntervalChart` | A score for each name and its 95% range, so close scores aren't read as a ranking |
| `MatrixChart` | Several measures of several things, such as models by benchmark, or tries that passed out of five |
| `TraceChart` | What ran, when and for how long: an agent's steps, tool calls and the agents it started |
| `CalendarChart` | One tile per day, with weeks as columns |
| `ForecastChart` | Known days, then a cloud of dust that is dense where a value is likely |

Charts take the width they are given. These props mean the same thing in all of them:

| Prop | Use |
| --- | --- |
| `data`, `x`, `y` | Your rows, and which key to read. `x` and `y` also take a function: `y={(d) => d.bytes / 1e9}` |
| `title`, `caption`, `unit` | The words around the chart |
| `format`, `locale` | How values and dates are written: `format={(v) => '£' + v}` |
| `palette`, `selectedPalette` | A palette's name, five hex colors from darkest to lightest, or `{ light, dark }` with five each |
| `appearance` | `'inherit'` works out whether the page is light or dark. Set `'light'` or `'dark'` to decide yourself |
| `material` | See Materials |
| `loading`, `empty` | What to show before there is data, and when there is none |
| `motion` | `'auto'` follows the visitor's reduced-motion setting |

`null` and `undefined` mean there is no value. They are never drawn as 0.

A chart also takes any prop a `<figure>` does, such as `className` and `aria-label`, and forwards its `ref`.

### Selection

```tsx
const [day, setDay] = useState<string | null>(null);

<BarChart data={days} x="day" y="lessons" title="Lessons" selected={day} onSelectedChange={setDay} />
```

`selected` is the `x` value as a string, or `YYYY-MM-DD` on a calendar. Leave it out and the chart keeps its own selection. `onActiveChange` reports what the pointer or the keyboard is on. Both callbacks also pass the datum.

### Change the layout

Children replace the chart's layout. Use the parts you want, in any order, with your own elements between them.

```tsx
import { BarChart, ChartPlot, ChartReference, ChartTitle, ChartValue } from '@unlocalhosted/dither-charts';

<BarChart data={days} x="day" y="lessons">
  <ChartTitle asChild><h3>Lessons</h3></ChartTitle>
  <ChartValue />
  <ChartPlot grid={false}>
    <ChartReference value={40}>Goal</ChartReference>
  </ChartPlot>
</BarChart>
```

| Part | What it is |
| --- | --- |
| `ChartHeader` | The title, caption and value in a row |
| `ChartTitle` | The heading. `asChild` uses your own element |
| `ChartCaption` | The line under the title |
| `ChartValue` | The value being read, or the total |
| `ChartPlot` | The drawing. `grid={false}` and `axes={false}` hide its lines and labels |
| `ChartReference` | A line at a value, inside the plot of a bar, line, ranked or forecast chart |
| `ChartNote` | What the drawing needs explained, such as how much one block stands for |

### Looks

Bar, line, ranked and forecast charts share four looks, set with `variant`:

| Variant | What it draws |
| --- | --- |
| `halftone` | Printed dots that swell toward the value (the default) |
| `counted` | One block for each unit, with every tenth one bright. Under a line, units are layers. When there isn't room, a block stands for more and a note says how many |
| `window` | The marks open onto one picture, and a larger value uncovers more of it |
| `shaded` | A plain mark in the chosen material |

`window` draws a sunrise unless you pass `picture`, a function that returns brightness from 0 to 1 at a point: `(u, v) => 1 - v` is light at the top and dark at the bottom.

`DonutChart` has its own four:

| Variant | Segments |
| --- | --- |
| `raised` | A palette each, on a thick edge (the default) |
| `flat` | A palette each |
| `stepped` | Raised, and a larger share reaches further out. The area grows faster than the value, so use it for emphasis |
| `textured` | Raised, in one palette with a pattern each. It doesn't rely on color |

### Forecast

The forecast is a random walk with drift. It learns the average daily change from the last 28 known days, with weekdays and weekends apart. The dust follows the forecast's middle and spread on every day. Its curls are drawn, not simulated.

- Give it one value per day, in order, with no gaps. It works best with at least two weeks.
- Drag the day back, or pass `from="2026-12-01"`, to forecast from an earlier day. A thin line shows what happened next.
- Drag the limit, or pass `limit` and `onLimitChange`, to see when the value may reach it. The limit is one that values rise towards. Leave it out for a forecast without one.
- `horizon` sets how many days to forecast. The default is 75.

## Materials

Dither is the default. Import a material for one kind of chart, so the others stay out of your bundle.

```tsx
import { BarChart, pixelBars } from '@unlocalhosted/dither-charts';

<BarChart data={weeks} x="week" y="lessons" title="Lessons" material={pixelBars} palette="ember" />
```

The four newer charts take the whole material (`pixel`, `gooey`, `solid`). They draw dither without one.

```tsx
<StackedChart data={days} x="day" y={['reading', 'video']} names={{ reading: 'Reading' }} title="Screen time" />
<ScatterChart data={walks} x="minutes" y="km" name="walk" group="kind" title="Walks" />
<RadarChart data={notes} x="note" y="mine" against="house" againstName="House blend" title="Tasting" />
<GaugeChart value={353} max={500} target={400} unit="GB" title="Storage used" />
```

## Models and agents

Which scores are really apart, and what does a better one cost? `low` and `high` are the ends of a 95% range. With `better`, a scatter joins the points nothing beats on both axes.

```tsx
<IntervalChart data={scores} x="model" y="score" low="low" high="high" title="Tasks solved" />
<ScatterChart data={models} x="cost" y="score" name="model" better={{x: 'lower', y: 'higher'}} xScale="log" title="Score by cost" />
```

A matrix compares models on several benchmarks. Press a column's name to rank by it. `variant="counted"` shows how many tries out of `of` passed.

```tsx
<MatrixChart data={benchmarks} x="model" y={['coding', 'maths']} title="By benchmark" />
<MatrixChart data={tasks} x="task" y={['opus', 'gpt']} variant="counted" of={6} title="Six runs at each task" />
```

A trace takes one row of data for each step. `variant="waterfall"` gives each step a line of its own, and `idle` names the kind that is waiting. `playable` adds a play button and a slider, `autoPlay` plays the run once when it is first seen, and `playFor` sets how many seconds that takes.

```tsx
<TraceChart data={steps} x="step" start="start" end="end" kind="kind" lane="agent" idle="Waiting" failed="failed" playable autoPlay title="Four agents, one chart each" />
```

Pressing a series in a stacked chart's legend moves it down to the axis, where it can be compared from bar to bar. `series`, `defaultSeries` and `onSeriesChange` control it.

| Material | Bars | Line and forecast | Ranked bars | Donut | Calendar |
| --- | --- | --- | --- | --- | --- |
| Dither | `ditherBars` | `ditherLine` | `ditherRanked` | `ditherDonut` | `ditherCalendar` |
| Pixel | `pixelBars` | `pixelLine` | `pixelRanked` | `pixelDonut` | `pixelCalendar` |
| Gooey | `gooeyBars` | `gooeyLine` | `gooeyRanked` | `gooeyDonut` | `gooeyCalendar` |
| Solid | `solidBars` | `solidLine` | `solidRanked` | `solidDonut` | `solidCalendar` |

`dither`, `pixel`, `gooey` and `solid` work with every chart and carry all five shapes.

Palettes: `tide` (the default), `ember`, `moss`, `iris`, `ash`, `mission`, `arcana`, `midnight`, `noir`, `pocket`, `riso`, `phosphor` and `websafe`. Each has colors for light pages and for dark ones.

On a page with many charts, wrap them in `<ChartDefs materials={[dither]} palettes={['iris']}>` and they share one set of patterns.

## Styling

Charts take their text color from the page. Set these on any element around a chart:

| Property | Use |
| --- | --- |
| `--page-ground` | The background behind the chart, used around markers and labels |
| `--page-ink` | The text color, used for the forecast's day tab |
| `--dc-font-display` | A typeface for the large number |

Class names start with `dc-`. The root has `data-chart`, `data-variant`, `data-material`, `data-loading` and `data-empty`, and marks have `data-active` and `data-selected`.

## Keyboard and motion

Each plot is one tab stop. Arrow keys move between values, Home and End jump to the first and last, and Enter selects. In a forecast, Enter moves the forecast to that day, and the day and limit are sliders with their own arrow keys.

Charts follow the visitor's reduced-motion setting. Pass `motion="reduced"` or `motion="full"` to override it.

## Develop

```sh
npm ci
npm run dev
```

MIT licensed.
