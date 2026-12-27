# Dither Charts

Dithered SVG charts for React: forecast, bar, line, ranked bars, donut and calendar. Each one comes in four materials: dither, pixel, gooey and solid.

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

| Component | Data | What it draws |
| --- | --- | --- |
| `ForecastChart` | One value per day, in order, with no gaps | Known days, then a cloud of dust that is dense where a value is likely |
| `BarChart` | One value per label | One bar for each value |
| `LineChart` | One value per label | One series, with the area under it filled |
| `RankedChart` | One value per unique name | Rows sorted by value, which move to their new places when the data changes |
| `DonutChart` | One value per name, sorted largest first | Each value's share of the total, with a list beside the ring |
| `CalendarChart` | One value per date | One tile per day, with weeks as columns |

Every chart takes `data`, `x` and `y` (the keys to read), `title`, `unit`, `material`, `palette` and `motion`. The type declarations describe the rest.

Bar and line charts print every label. Pass `tickLabel` to shorten long ones, such as `tickLabel={(day) => day.label[0]}`. The full label still shows when you read a value.

### Looks

`BarChart`, `LineChart` and `RankedChart` share four looks, set with `variant`:

| Variant | What it draws |
| --- | --- |
| `halftone` | Printed dots that swell toward the value (the default) |
| `counted` | One block for each unit, with every tenth one bright. Under a line, units are layers. When there isn't room, a block stands for more and a note says how many |
| `window` | The bars or the area open onto one picture, and a larger value uncovers more of it |
| `shaded` | A plain mark in the chosen material |

`window` draws a sunrise unless you pass `picture`, a function that returns brightness from 0 to 1 at a point: `(u, v) => 1 - v` is light at the top and dark at the bottom.

### Ranked bars and donut

When the order changes, bars first change length in place, then rows move to their new lanes.

`RankedChart` identifies rows by name, so a selected row keeps its colour when it moves. Its `selected` and `onSelectedChange` use the name. The other charts use the index.

`DonutChart` has four variants, set with `variant`:

| Variant | Segments |
| --- | --- |
| `flat` | A palette each |
| `raised` | A palette each, on a thick edge (the default) |
| `stepped` | Raised, and a larger share reaches further out. The area grows faster than the value, so use it for emphasis |
| `textured` | Raised, in one palette with a pattern each. It doesn't rely on color |

`palette` picks the first segment's palette and the rest follow. Pass `palettes` to choose every one. Patterns repeat after six segments.

Both charts take the width they are given, up to 560px. In a narrow space, the donut's list moves below the ring.

### Forecast

The forecast is a random walk with drift. It learns the average daily change from the last 28 known days, with weekdays and weekends apart. The dust follows the forecast's middle and spread on every day. Its curls are drawn, not simulated.

- Drag the day back, or pass `from`, to forecast from an earlier day. A thin line shows what happened next.
- Drag the limit, or pass `limit` and `onLimitChange`, to see when the value may reach it. Leave the limit out for a forecast without one.
- `horizon` sets how many days to forecast. The default is 75.

The limit is one that values rise towards. It works best with at least two weeks of days.

## Materials

Dither is the default. Import a material for one kind of chart, so the others stay out of your bundle.

```tsx
import { BarChart, pixelBars } from '@unlocalhosted/dither-charts';

const material = pixelBars(); // outside the component

<BarChart data={weeks} x="label" y="lessons" title="Lessons" material={material} palette="ember" />
```

| Material | Bars | Line and forecast | Ranked bars | Donut | Calendar |
| --- | --- | --- | --- | --- | --- |
| Dither | `ditherBars` | `ditherLine` | `ditherRanked` | `ditherDonut` | `ditherCalendar` |
| Pixel | `pixelBars()` | `pixelLine()` | `pixelRanked()` | `pixelDonut()` | `pixelCalendar()` |
| Gooey | `gooeyBars()` | `gooeyLine()` | `gooeyRanked()` | `gooeyDonut()` | `gooeyCalendar()` |
| Solid | `solidBars` | `solidLine` | `solidRanked` | `solidDonut` | `solidCalendar` |

Palettes: `tide` (the default), `ember`, `moss`, `iris`, `ash`, `mission`, `arcana`, `midnight`, `noir`, `pocket`, `riso`, `phosphor` and `websafe`.

## Styling

Charts take their text colour from the page. Set these on any element around a chart:

| Property | Use |
| --- | --- |
| `--page-ground` | The background behind the chart, used around markers and labels |
| `--page-ink` | The text colour, used for the forecast's day tab |
| `--dc-font-display` | A typeface for the large number |

## Keyboard and motion

Each plot is one tab stop. Arrow keys move between values, Home and End jump to the first and last, and Enter selects. In a forecast, Enter moves the forecast to that day, and the day and limit are sliders with their own arrow keys.

Charts follow the visitor's reduced-motion setting. Pass `motion="reduced"` or `motion="full"` to override it.

## Develop

```sh
npm ci
npm run dev
```

MIT licensed.
