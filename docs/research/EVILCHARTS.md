# EvilCharts research (completeness benchmark)

Researched 2026-11-04. "Inferred" marks my own inference; everything else is from the cited page. Nothing was installed or run.

**Identity.** Several things use similar names. The relevant one is EvilCharts by legions-developer, a React/Next.js chart set on shadcn/ui, site https://evilcharts.com, repo https://github.com/legions-developer/evilcharts. A 21st.dev listing (https://21st.dev/@LegionWebDev/library/evil-charts) is the same author's mirror. A third-party blog mentions an npm package `@evilcharts/react`; no first-party source confirms it (https://converter.brightcoding.dev/blog/evilcharts-why-developers-are-ditching-boring-charts-for-this). Treat it as unverified. The npm-looking names `@evilcharts/recharts-area-chart` are shadcn registry names, not npm packages.

## 1. What it is

| Fact | Value | Source |
|---|---|---|
| Distribution | shadcn registry, copy-paste into your repo: `npx shadcn@latest add @evilcharts/recharts-{chart}`; no GitHub releases listed | https://evilcharts.com/llms-full.txt , https://github.com/legions-developer/evilcharts |
| License | MIT | https://github.com/legions-developer/evilcharts |
| Engines | Recharts (default, SVG) and Apache ECharts (Canvas default, or `renderer="svg"`), chosen per chart; one engine per chart | https://evilcharts.com/docs |
| Versions (site repo package.json) | react 19.2.3, recharts 3.8.0, echarts ^6.1.0, motion ^12.23.26, next ^16.2.11, tailwindcss ^4 | https://raw.githubusercontent.com/legions-developer/evilcharts/main/package.json |
| Styling | Tailwind + shadcn tokens (`text-muted-foreground`, `fill-background`), CSS variables per chart `--color-{key}-{index}`; light/dark switches by class, no re-render | https://evilcharts.com/llms-full.txt |
| Extra deps | `motion` (area reveal mask) | same |
| Stars / forks / issues | 3,163 / 100 / 2 open | https://api.github.com/repos/legions-developer/evilcharts |
| Created | 2025-07-16 | same |
| Last push | 2026-10-29 ("add ECharts heatmap chart (GitHub-style calendar heatmap)") | https://api.github.com/repos/legions-developer/evilcharts/commits?per_page=1 |
| Commits | ~140 | https://github.com/legions-developer/evilcharts |
| Registry size | "49 components" (third-party claim) | web search summary, https://21st.dev/community/shadcn-directory/charts |
| Agent tooling | publishes llms.txt, llms-full.txt, skill.md, AGENTS.md/CLAUDE.md in repo | https://evilcharts.com/llms.txt |

Key point: it is a styled, composable wrapper over Recharts, not an engine. Docs cover Recharts and ECharts; the ECharts docs I saw only covered the area chart installation (https://evilcharts.com/docs). ECharts coverage beyond area and heatmap: not verified.

## 2. Chart inventory (Recharts set; docs index https://evilcharts.com/llms.txt)

| Chart | Variants / modes | Notable visual or motion treatment | Source |
|---|---|---|---|
| Area | fill: gradient, gradient-reverse, solid, dotted, lines, hatched; stroke: solid, dashed, animated-dashed; stack: default, stacked, expanded (100%); curves incl. linear, bump, step, monotoneY | motion.dev SVG mask wipe intro (left-to-right, right-to-left, center-out, edges-in); dots revealed by mask | https://evilcharts.com/llms-full.txt |
| Bar | variants: default, hatched, duotone, duotone-reverse, gradient, stripped; stack: default/stacked/percent; layout vertical/horizontal; per-bar radius | grow-in from baseline, 0.5s per bar, 0.05s stagger, 5 order modes; `glowing`; `bufferBar` (last point hatched); hover highlight dims others to 30% | https://evilcharts.com/docs/recharts/bar-chart/static.md |
| Bar blocks | Monospace (thin bars expand when active, animated labels), Hover Trace (dashed reference line follows hover), Grid (bars as 10x10 squares), Isometric (3D faces, hatched, peak highlighted) | | https://evilcharts.com/docs/recharts/bar-chart/blocks.md |
| Line | stroke solid/dashed/animated-dashed; 12 curve types; dots default/border/colored-border | same 5 reveal modes; `glowing`; `enableBufferLine` (dashed last segment for projected data); `connectNulls` | https://evilcharts.com/docs/recharts/line-chart/static.md |
| Composed | Bar + Line together (bar variants, line strokes, glow) | shared intro, selection | https://evilcharts.com/docs/recharts/composed-chart/static.md |
| Pie / Donut | `innerRadius` for donut, `paddingAngle`, `cornerRadius`, start/end angle (partial pie), negative padding "petals"; Label child | gradient sectors; `glowingSectors`; select dims others to 0.15; loading = 5 pulsing sectors | https://evilcharts.com/docs/recharts/pie-chart/static.md |
| Radar | filled / lines; polygon or circle grid; dots | `isGlowing`; fillOpacity 0.3 default | https://evilcharts.com/docs/recharts/radar-chart/static.md |
| Radial | full (360) / semi (180) gauge; `max` for gauge use | rounded bars with background track, `barSize` 14 | https://evilcharts.com/docs/recharts/radial-chart/static.md |
| Sankey | link variants gradient/solid/source/target; align left/justify; node labels inside/outside with values | selection dims non-selected nodes/links; layout iterations 32 | https://evilcharts.com/docs/recharts/sankey-chart/static.md |
| Heatmap | GitHub-style calendar only (no generic matrix); range year/month/span; weekStart; quantile/linear scale or explicit thresholds | column-by-column intro; "Less/More" legend | https://evilcharts.com/docs/recharts/heatmap-chart/static.md |
| Heatmap blocks | Contributions, Store Sales, Workout Tracker (with stats panels) | | https://evilcharts.com/docs/recharts/heatmap-chart/blocks.md |

**Absent from the docs index** (inferred from https://evilcharts.com/llms.txt): scatter/bubble, candlestick/OHLC, treemap, funnel, sunburst, gauge as standalone, sparkline, waterfall, histogram/box plot, geo maps, step/stream/bump/slope charts, matrix heatmap.

## 3. Features

| Area | What exists | Source |
|---|---|---|
| Tooltip | `default` and `frosted-glass` (blur); roundness sm-xl; `defaultIndex` (pinned tooltip at rest); vertical cursor toggle; indicator line/dot/dashed; `hideLabel`/`hideIndicator`; icon per series; unselected series dimmed. No documented formatter prop for content | https://evilcharts.com/docs/recharts/ui/tooltip.md |
| Legend | 7 indicator variants (square, circle, circle-outline, rounded-square, rounded-square-outline, vertical-bar, horizontal-bar); align/verticalAlign; clickable (toggles selection, not hide) | https://evilcharts.com/docs/recharts/bar-chart/static.md |
| Axes | Recharts axes passthrough; defaults: no tick/axis lines, tickMargin 8, minTickGap 8, YAxis `width="auto"`; auto % ticks in expanded stacks | same |
| Grid | dashed "3 3", horizontal only by default | same |
| Background patterns | dots, grid, cross-hatch, diagonal-lines, plus, falling-triangles, 4-pointed-star, tiny-checkers, overlapping-circles, wiggle-lines, bubbles, custom | https://evilcharts.com/docs/recharts/ui/background.md |
| Brush/zoom | Mini-preview strip with draggable handles and pan; works on Area, Line, Bar, Composed; `height` 56, `formatLabel`, `onChange(indices)`; pointer-only (no documented keyboard/ARIA) | https://evilcharts.com/docs/recharts/ui/brush.md |
| Selection | Click series (bar/line/area/legend/pie sector/node/heatmap day) to select, click again to clear; unselected dim (0.15 opacity, striped pattern in area); `defaultSelectedDataKey`, `onSelectionChange` | https://evilcharts.com/llms-full.txt |
| Click handlers | Only selection callbacks; no per-datum click or drill-down documented | inferred from API tables |
| Loading | `isLoading` shimmer skeleton per chart type, hides axes/tooltip, "Loading" indicator, `loadingPoints`/`loadingBars` | https://evilcharts.com/llms-full.txt |
| Empty / error states | Not documented (inferred absent) | |
| Annotations | Only the Hover Trace bar block has a hover-following dashed reference line. No reference lines, areas, or annotations in the API | https://evilcharts.com/docs/recharts/bar-chart/blocks.md ; inferred |
| Effects | Gradients (multi-stop from config), hatched/dotted patterns, glow (blur filter), frosted tooltips, buffer segment/bar | per-chart pages above |
| Animation | Entrance only: 5 reveal directions; heatmap column intro; loading pulse. Update/data-change animation not documented; Recharts' own animation disabled on area | https://evilcharts.com/llms-full.txt |
| Theming | `chartConfig`: per key `label`, `icon`, `colors: {light: [], dark: []}`; 1 color solid, N colors gradient distributed across slots | same |
| Responsive | Container-based (Recharts ResponsiveContainer inferred); heatmap refits cell size on resize | https://evilcharts.com/docs/recharts/heatmap-chart/static.md |
| Dark mode | Class-based CSS variables | https://evilcharts.com/docs |
| Accessibility | Recharts `accessibilityLayer` (area); reduced motion disables reveals via `useReducedMotion` / `animationType="none"` (area, bar, line, composed, heatmap); heatmap cells support Enter/Space and arrow/Home/End keys when clickable. No documented ARIA labels, data tables, or screen-reader summaries elsewhere | https://evilcharts.com/llms-full.txt , heatmap page |
| Escape hatches | `chartProps`, `barProps`, `lineProps`, `pieProps`, etc. pass raw Recharts props | per-chart pages |

## 4. API shape

Compound components, data as an array of rows, series styled via a `config` object keyed by data key. Source: https://evilcharts.com/llms-full.txt (Area Chart usage, verbatim):

```tsx
<EvilAreaChart data={data} config={chartConfig} stackType="stacked">
  <EvilAreaChart.Grid />
  <EvilAreaChart.XAxis dataKey="month" />
  <EvilAreaChart.YAxis />
  <EvilAreaChart.Legend isClickable />
  <EvilAreaChart.Tooltip />
  <EvilAreaChart.Area dataKey="desktop" variant="gradient" strokeVariant="dashed" isClickable>
    <EvilAreaChart.Dot variant="border" />
    <EvilAreaChart.ActiveDot variant="colored-border" />
  </EvilAreaChart.Area>
</EvilAreaChart>
```

Colours: `config = { desktop: { label, icon?, colors: { light: ["#..."], dark: ["#...","#..."] } } } satisfies ChartConfig`. Invalid/empty `colors` throws `[EvilCharts] Invalid chart config`. Notes (inferred): the API is verbose (one child per part, per-series props), variant names are inconsistent (`glowing` vs `glow` vs `isGlowing` vs `glowingSectors`; `stackType` values differ: `expanded` for area vs `percent` for bar), and tooltip docs use two prop naming styles (`tooltipVariant` vs `variant`) per https://evilcharts.com/docs/recharts/ui/tooltip.md.

## 5. Performance and size

| Item | Number | Source |
|---|---|---|
| recharts 3.8.0 (bundlephobia API) | 515,321 B minified, 137,373 B gzip, 11 deps | https://bundlephobia.com/api/size?package=recharts@3.8.0 |
| echarts 6.1.0 (bundlephobia API; full build, tree-shaking reduces) | 1,114,829 B minified, 367,958 B gzip, 2 deps | https://bundlephobia.com/api/size?package=echarts@6.1.0 |
| motion | extra dependency for area reveal; size not measured | https://evilcharts.com/llms-full.txt |

- Rendering: Recharts = SVG via React; ECharts = Canvas (default) or SVG. Source: https://evilcharts.com/docs.
- The docs state ECharts is for "dense or live data", implying Recharts SVG does not scale to large series (inferred acknowledgement).
- The area reveal uses an animated SVG mask which the source calls heavier than a static chart (https://evilcharts.com/llms-full.txt).
- No benchmarks or large-data claims found.
- Realistic floor for an EvilCharts chart is roughly the Recharts gzip figure plus motion plus the copied components (inferred, not measured). Bundlephobia shows whole-package size; tree-shaking will lower it, so treat 137 KB gzip as an upper bound.

## 6. Weaknesses and gaps to beat (all inferred unless cited)

| Gap | Opportunity |
|---|---|
| Wrapper over a ~137 KB gzip engine (cited above) | Own tiny SVG engine; target a fraction of that per chart |
| Missing chart types: scatter, bubble, treemap, funnel, candlestick, waterfall, sparkline, histogram, sunburst, matrix heatmap, geo | Ship these to exceed completeness |
| No reference lines/bands, annotations, threshold fills, event markers | First-class annotation primitives |
| No empty/error states documented | Built-in empty, error, partial-data states |
| Entrance-only animation; no documented data-update morphing or hover physics | Spring-based update transitions, hover motion, interruptible |
| Brush is pointer-only (https://evilcharts.com/docs/recharts/ui/brush.md); no zoom/pan on the main plot, no crosshair sync across charts | Keyboard-operable brush, wheel/pinch zoom, linked charts |
| A11y: `accessibilityLayer` on area and keyboard on heatmap only; no documented ARIA labels, descriptions, data-table fallback | Per-chart keyboard traversal, live-region tooltip, `<title>/<desc>`, table fallback |
| Selection is the only interaction callback | Datum click/hover/focus events, controlled selection |
| Legend clicks select/dim, not show/hide | Toggle visibility with animated rescale |
| API: verbose compound children, inconsistent prop names, requires shadcn + Tailwind + Next-style setup; copy-paste means no upgrades | Consistent props, one package, semver updates, framework-agnostic styling via CSS variables |
| Large data: SVG via Recharts; ECharts canvas path is a separate engine with a separate API | One API with decimation (LTTB), virtualized marks, optional canvas layer |
| Config requires per-theme colour arrays, gradient distribution can surprise (e.g. 3 colours over 4 slots repeats the last) | Token-based palettes with automatic accessible dark/light derivation |
| Only 12 Recharts-curve names and 5 reveal directions | Expand motion vocabulary while keeping reduced-motion parity |
| Delight bar to match: glow, frosted tooltips, hatched/duotone fills, buffer segments, isometric/monospace bar blocks, calendar heatmap with stats panels | Treat these as the minimum visual parity list |
