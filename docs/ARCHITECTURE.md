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
| **Scales** | band, linear, time, ticks, nice domains, stacking | rendering, React | ~2 KB, no d3 |
| **Geometry** | chart type → plain `Mark[]`: `{id, kind, shape, value, datum, series, edge}` | colour, motion, DOM | pure functions |
| **Material** | paints a mark from its shape and state; owns its defs (patterns, filters) and its **motion personality** | layout, hit testing, chrome | one file each |
| **Behaviour** | interaction state (active, selected, keyboard), hit testing against geometry (no per-mark DOM listeners), one animation loop per chart | paint | shared |
| **Chrome** | axes, grid, legend, tooltip, guide lines, annotations, loading/empty/error | mark paint | shared, themed by tokens |
| **Theme** | palette (5-stop dither-family ramps) → roles: shadow, body, light, highlight, signal; type; chrome style | — | tokens |

## The material contract

```ts
interface Material {
  name: string;
  /** Once per chart: patterns, filters, gradients. */
  defs(ctx: PaintContext): ReactNode;
  /** One mark's body. Pure: same mark + state → same nodes. */
  paint(mark: Mark, state: MarkState, ctx: PaintContext): ReactNode;
  /** Optional: snap geometry before paint (pixel snaps to blocks). */
  snap?(mark: Mark, ctx: PaintContext): Mark;
  /** How this material moves: its personality. */
  motion: {
    travel: SpringConfig | 'stepped';    // geometry on data change
    arrive?: (progress: number) => Tone; // what freshly revealed area looks like
    emphasis: (glow: number) => Emphasis; // how hover lifts this material
  };
}
```

`MarkState` is shared vocabulary: `{active, selected, dimmed, glow 0..1, reveal 0..1}`. Each material decides what those *look* like. The meaning stays the same everywhere.

## Materials and their personalities

| Material | Paint | Personality (the delight) | Hard part |
| --- | --- | --- | --- |
| **Dither** | Bayer light field, lit cap, shadow side | revealed cells fill in, afterglow trail, stepped counter | none; this is the prototype |
| **Pixel** | geometry snapped to chunky blocks (4–8px), flat tones per block | heights step block by block like a sprite; hover pops one block up | snapping without losing value accuracy: the exact value goes in the tooltip and edge |
| **Solid** | flat fill with a crisp cap, the baseline material | plain springs; the reference for performance | none |
| **Gooey** | SVG blur-threshold metaball filter per series | viscous spring with overshoot; neighbours bridge while moving and separate at rest | filter cost: one filter per series, disabled under reduced motion and for large data |

Adding a material costs **one file plus its motion personality**, and no chart changes. That's the answer to "how complex": moderate once, cheap after that.

## Better than the benchmark

- **Size:** no Recharts or d3. Scales, geometry and a spring integrator are hand-written. Target: core under 12 KB gzip, each material 1–3 KB, tree-shaken.
- **Performance:** one rAF loop per chart (on the shared clock) instead of a spring per mark component. Hit testing is arithmetic on geometry, not DOM listeners. Marks are memoised by `(mark, state)`. A canvas backend for large data comes later and implements the same material contract.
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
| API | verbose compound children, inconsistent names | props-first with consistent names; composition only where it earns its place |

### API sketch

```tsx
<BarChart
  data={days} x="day" y="lessons"
  material="dither" palette="tide"
  compare={previousFortnight}             // delta badges + tooltip change
  annotations={[
    {type: 'reference', y: 40, label: 'Goal'},
    {type: 'band', from: 'Sat 14', to: 'Sun 15', label: 'Weekend'},
    {type: 'callout', at: 'Fri 13', text: 'Exam week'},
  ]}
  onSelect={(d) => …}
/>
```

## Plan

1. Owner confirms this split.
2. Move the bar chart prototype onto it: scales → geometry → dither material, with dither-family palettes instead of borrowed colours.
3. Add the hover set (pixel tooltip, guide lines, dimming, header readout), annotations (reference line, callout, range band, delta badge) and every state, all in shared chrome.
4. Add `solid` as the second material to prove the swap. Then `pixel` and `gooey`.
5. Expand chart types against the evilcharts inventory, one at a time.
