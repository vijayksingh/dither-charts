# Architecture: swappable materials

Status: **draft for owner review**, 2026-11-04. The benchmark for completeness is evilcharts (`docs/research/EVILCHARTS.md`). The goal is to match it and beat it on performance, delight and size.

## The one idea

A chart is **geometry wearing a material**. What a mark *is* (its shape, value and datum) never depends on what it's *made of* (dither, pixels, solid fill, goo). Swapping `material="dither"` for `material="gooey"` changes the paint and the motion personality, and nothing else: data, layout, interaction, annotations and accessibility stay the same.

```
data ──▶ scales ──▶ geometry ──▶ material ──▶ SVG
                       │            ▲
                       ▼            │ state per mark (active, selected,
                   behaviour ───────┘  dimmed, reveal, glow)
                       │
                       ▼
                    chrome (axes, grid, tooltip, guides, annotations, legend, states)
```

## Layers

| Layer | Owns | Never does | Size target |
| --- | --- | --- | --- |
| **Scales** | band, linear, ticks, nice domains, stacking; time scale is its own entry | rendering, React | ~2 KB, no d3 |
| **Geometry** | chart type → plain `Mark[]`: `{id, kind, shape, value, datum, series, edge}` | colour, motion, DOM | pure functions |
| **Material** | paints marks from shape, state and its own per-mark memory; group effects; defs; **motion personality**; chrome feel | layout, hit testing | ≤ 2 KB gzip each |
| **Behaviour** | interaction state (active, selected, keyboard), hit testing against geometry (no per-mark DOM listeners), one animation loop per chart | paint | shared |
| **Chrome** | axes, grid, legend, tooltip, guide lines, annotations, loading/empty/error | mark paint | shared, themed by tokens |
| **Theme** | palette (5-stop dither-family ramps) → roles: shadow, body, light, highlight, signal; type; chrome style | — | tokens |

## The material contract (revised after review)

Adopted from `docs/reviews/ARCHITECTURE-REVIEW-FABLE.md` §1–2. A material is a paint function **plus** per-mark memory, group effects and chrome feel. Shared types never name one material's concepts.

```ts
interface Material<M = unknown> {
  name: string;
  shapes: ReadonlySet<ShapeKind>;      // column | area | stroke | sector | point | cell | ribbon; others fall back to solid
  defs?(key: DefsKey): ReactNode;      // keyed by (material, palette, pitch); hoisted to one page-level provider
  init?(mark: Mark): M;                // per-mark memory (dither: when each row was revealed)
  step?(mark: Mark, prev: Mark | null, memory: M, tick: number): M | null; // null = at rest
  paint(mark: Mark, state: MarkState, memory: M, ctx: PaintContext): ReactNode;
  paintGroup?(group: Mark[], nodes: ReactNode, ctx: PaintContext): ReactNode; // gooey bridges, series glow
  body?(mark: Mark): Shape;            // pixel snaps the body only; the value edge is never snapped
  motion: MotionPersonality;           // travel spring, payoffs, and the reduced variant of each
  chrome?: Partial<ChromeTokens>;      // radius, shadow, guide style: personality crosses the mark boundary
  forcedColors?(mark: Mark, state: MarkState): ReactNode;
}
```

- **Pipeline:** target `Mark[]` → behaviour interpolates geometry with `material.motion.travel` → `body` → `paint` → `paintGroup`. The library owns the spring; `motion` is not a dependency.
- **`MarkState` is meaning only:** `{active, focused, pressed, selected, disabled, dimmed, entering, exiting, ghost, loading}`. Glow and reveal are material memory.
- **Clocks:** one page-level rAF loop. Travel runs every frame; retro payoffs run on its 15fps tick.
- **SSR:** the rest frame renders with no clock, no `window` and no timers.
- **Reduced motion** comes from a reactive context (`motion="auto" | "full" | "reduced"`), and each payoff declares its reduced variant.
- **Forced colors:** one shared fallback, with `Highlight` for selected and a `CanvasText` stroke for every mark.
- **Canvas:** deferred. Before a third material is written, decide whether `paint` returns a backend-neutral `Drawing`.

### Calendar (2026-11-05)

`CalendarChart` (from `demo/prototypes/heatmap.html`) extends the contract in three small ways: a `cell` mark carries `level` (its value as a share of the scale's top, 0..1, travelled; 0 is an empty day); a material may draw its own key with `legend?(levels, ctx)`, one `SWATCH` slot per level, falling back to solid's swatches; and `useCursor` takes an optional `grid: {rows}` so ↑ ↓ move by a column while ← → stay ±1.

## Better than the benchmark

- **Size:** no Recharts, d3 or motion. Per-entry budgets enforced by `size-limit` in CI from the first extraction: core ≤ 8 KB, chart ≤ 3 KB, material ≤ 2 KB (dither 2.5 KB for three shapes, docs/bench/SIZE.md), curve ≤ 0.5 KB, time scale separate. Public claim: *a bar chart in dither under 15 KB gzip*.
- **Performance:** one page-level rAF loop and one store per chart with **one React commit per frame**, never a spring per mark component; proven at 500 bars before chrome. Hit testing is arithmetic on geometry, not DOM listeners. Marks are memoised by `(mark, state)`. A canvas backend for large data comes later and implements the same material contract.
- **Delight:** every material has a personality, not just a colour.
- **Accessibility:** one keyboard stop per chart with arrow/Home/End/Enter, live announcements, a data table fallback, reduced-motion variants defined by each material, and forced-colors outlines.

## Scorecard against evilcharts

From `docs/research/EVILCHARTS.md`.

| Axis | evilcharts | dither-charts target |
| --- | --- | --- |
| Engine and size | Recharts wrapper, ~137 KB gzip for the engine alone | own engine, core under 12 KB gzip |
| Distribution | shadcn copy-paste, Tailwind required, no upgrades | one npm package, semver, CSS variables, no Tailwind |
| Look | colours, gradients, hatch, glow, frosted tooltips | **materials** with personalities (dither, pixel, solid, gooey) plus palettes |
| Motion | entrance only (5 reveal directions) | entrance, interruptible data-update travel, hover physics, all per material |
| Annotations | none (one hover-trace block) | reference line, range band, point callout, delta badge, threshold |
| States | loading shimmer only | rest, hover, focus, pressed, selected, disabled, loading, empty, error |
| Interaction | selection by click | hover, focus, keyboard traversal, selection, datum events, legend toggle with rescale, keyboard brush |
| Accessibility | partial (area layer, heatmap keys) | every chart: one tab stop, arrows, live region, `<title>`/`<desc>`, table fallback |
| Chart types | area, bar, line, composed, pie, radar, radial, sankey, calendar heatmap | the same set first, then scatter, sparkline, funnel, treemap, waterfall, matrix heatmap |
| Large data | separate ECharts engine | the same API with decimation (LTTB) and a canvas backend behind the material contract |
| API | verbose compound children, inconsistent names | props-first for data, material, states; annotations as children (they carry content); one way only |

### API sketch

```tsx
<BarChart
  data={days} x="day" y="lessons"
  material="dither" palette="tide"
  compare={previousFortnight}             // delta badges + tooltip change
  selected={day} onSelectedChange={setDay}
>
  <Reference y={40} label="Goal" />
  <Band from="Sat 14" to="Sun 15" label="Weekend" />
  <Callout at="Fri 13">Exam week</Callout>
</BarChart>
```

## Plan (revised order)

1. The library's own spring and one-commit-per-frame store; benchmark 500 bars.
2. Extract scales → geometry → **dither and solid together** on the bare bar chart, with dither-family palettes and page-level defs.
3. One-day gooey spike: geometric vs filter goo, and whether `paintGroup` is enough. Keep the decision, not the code.
4. Line chart (`stroke` + `area`) before any chrome.
5. Chrome: hover set, annotations, every state, a11y, forced colors.
6. Pixel, then gooey, then the chart inventory.

Approval record: the owner approved the bar chart's form and motion (`fbdd368`, "noice"), with one change: use the dither family's own palettes, not borrowed colours. On 2026-11-04 they adopted this revised plan.

## Per-shape painters (2026-11-05)

Each chart type has added a painter to every material, so a material import has grown to carry every shape's code: a bar-only chart paid for lines and calendars, and the material budgets were raised twice (`docs/bench/SIZE.md`). The fix is structural:

- **Painter:** owns one family of shapes (`column`; `area` + `stroke`; `cell`) with its own per-mark memory, group memory, step, paint, group paint and, for cells, a legend. A painter never reaches into another painter's memory.
- **`compose(name, base, painters)`** builds an ordinary `Material`. The base holds what every painter of that material shares: defs, motion, clock, and helpers such as dither's light field and afterglow, pixel's pointer light and gooey's goo filter. The composed material dispatches each mark to its painter by `kind`. Each painter's `stepGroup` and `paintGroup` run over only its own marks, states, memories and nodes. Group memory is one slot per painter. The `Material` contract the charts use is unchanged.
- **Exports per chart:** `ditherBars`, `ditherLine` and `ditherCalendar` (likewise `pixelBars()`, `solidLine`, `gooeyCalendar(options)` and so on). `dither`, `pixel()`, `solid` and `gooey()` remain everything-materials. Every chart defaults to its own slice and passes its own solid slice to `usePaint` as the fallback for unsupported shapes.
- **Budgets per slice:** for example "dither · bars", "gooey · line", and each chart with its default slice.
