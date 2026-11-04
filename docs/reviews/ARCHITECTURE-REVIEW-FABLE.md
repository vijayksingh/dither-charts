# Architecture review: swappable materials

Reviewer: Fable (independent), 2026-11-04. Reviewed `docs/ARCHITECTURE.md` against `docs/BEHAVIOUR.md`, `docs/research/EVILCHARTS.md`, the prototype (`demo/prototypes/BarChart.tsx`, `src/*`) and the craftingattention reference (`PixelSurface.tsx`, `IsometricMaterial.tsx`). No files were changed.

**Verdict.** The seam is right in spirit and wrong in one detail: a material is not a *paint function*, it is a *paint function plus per-mark memory plus group effects plus chrome feel*. The sketch in ARCHITECTURE.md:32–47 encodes only the first, and encodes it in dither's own vocabulary. Fix the contract before extraction; otherwise the first "shared" chrome will be dither chrome with a `material` prop bolted on. The plan order also proves the cheap thing (chrome) before the risky thing (a second material and a second mark kind).

## 1. Is "geometry wearing a material" the right seam?

Yes as a *dependency rule* (geometry never imports material; material never computes layout). No as a *call shape* (`paint(mark, state) → nodes`). Where it leaks:

- **Per-mark memory.** The fill-in (BEHAVIOUR C-5) needs *when each row was revealed* (`revealedAt`, BarChart.tsx:67–82). `reveal: 0..1` in `MarkState` cannot express that; a pure `paint` cannot either. The dither material owns time-varying state per mark. Every material with an "arrive" payoff will.
- **Gooey merges neighbours.** A metaball bridge is a property of a *set* of marks, not one mark. `paint(mark)` has nowhere to put the filter group. Per-mark hit testing stays on geometry (the bridge is not data), but paint needs a group level.
- **Pixel snapping vs value accuracy.** ARCHITECTURE.md:57 says the exact value "goes in the tooltip and edge", but BEHAVIOUR C-2 makes the cap *the* value edge. Snapping the cap lies; not snapping it breaks the sprite look. Decide the invariant now: **the value edge is never snapped; only the body is.** `snap?` then returns a body shape, not a replacement `Mark`.
- **Mark kinds.** Dither as "a window onto a light field lit from above" (C-1) is defined for columns. It has no meaning for a 2 px line stroke, an arc with radial light, a scatter dot, a sankey ribbon or a treemap cell. Each material × each shape is a case; with 4 materials and ~6 shapes that is 24 bespoke paints. This is the real cost centre, not "one file per material".
- **Chrome.** A pixel material wants pixel-snapped guide lines and a hard-shadow tooltip (C-5 retro buttons); gooey wants soft chrome; dither wants the 1-cell edge. "Chrome themed by tokens" (ARCHITECTURE.md:27) is material-blind, so the personality stops at the mark boundary and the chart feels stitched.
- **Per-series materials.** The API puts `material` on the chart. Composed charts (bar + line) and "goo only on the highlighted series" are plausible; the contract should not forbid it, and defs must then be keyed per (material, palette, pitch), not per chart.

**Better contract (proposal).** Keep the dependency rule, change the call shape:

```ts
interface Material<M = unknown> {
  name: string;
  shapes: ReadonlySet<ShapeKind>;                   // which primitives it paints; others fall back to `solid`
  defs?(key: DefsKey): ReactNode;                   // keyed by (palette, pitch); hoisted to a page provider
  init?(mark: Mark): M;                             // per-mark memory
  step?(mark: Mark, prev: Mark | null, memory: M, tick: number): M | null; // null = at rest, release the clock
  paint(mark: Mark, state: MarkState, memory: M, ctx: PaintContext): ReactNode;
  paintGroup?(group: Mark[], nodes: ReactNode, ctx: PaintContext): ReactNode; // gooey filter, series glow
  body?(mark: Mark): Shape;                         // pixel snapping of the body; the edge is untouched
  motion: MotionPersonality;                        // see §2
  chrome?: Partial<ChromeTokens>;                   // radius, shadow, easing, guide-line style
  forcedColors?(mark: Mark, state: MarkState): ReactNode; // else the shared system-colour fallback
}
```

Shapes are a closed set of primitives (`column`, `area`, `stroke`, `sector`, `point`, `cell`, `ribbon`); a chart type composes marks from these and nothing else. A material declares which it paints; the rest render `solid`. That turns the 24-case matrix into an explicit, shippable table.

## 2. The Material interface: what is missing or wrong

- **Dither vocabulary in the shared type.** `arrive?: (progress) => Tone` (ARCHITECTURE.md:44) uses `Tone` from dither.tsx:29. Gooey's arrival is viscosity, not a tone. Shared types must not name any one material's concepts. `Emphasis` is undefined.
- **State vocabulary** (`{active, selected, dimmed, glow, reveal}`, line 50) lacks: `focused` (distinct from `active`; the focus ring is an a11y contract, hover is not), `pressed` (C-5: drop one cell), `disabled`, `entering`/`exiting` (the demo swaps all 14 days at once, BarChart.tsx:192; marks that leave need a frame), `ghost`/`projection` (the `compare` prop and EvilCharts' buffer bar), `loading`. Reduce `glow` and `reveal` to material memory; keep `MarkState` as *meaning* only.
- **Motion ownership is split without a seam.** The material declares `travel`, behaviour runs the loop (line 26), but nothing says who interpolates geometry. The pipeline (line 10) has no interpolation stage. Make it explicit: `target Mark[] → behaviour interpolates with material.motion.travel → material.body/paint`. Two clocks exist today: the 15 fps step clock (clock.ts) and motion's 60 fps `useSpring` (BarChart.tsx:65). The contract must say which payoffs run on which, and the library must own the spring (see §4).
- **Defs lifecycle.** "Once per chart" is wrong at dashboard scale: one dither scale is 60 `<pattern>` elements (dither.tsx:77, 4 segments × 15 bands); the prototype mounts two scales = 120 patterns per chart. Twenty charts = 2,400 pattern nodes and 2,400 pattern rasterisation caches. Hoist to a page-level provider keyed by (palette, pitch, material) with ref counting; `url(#id)` resolves across SVGs in one document. Caveats to document: shadow DOM breaks it; SSR ids must be deterministic (`useId` is fine; the `replace` at BarChart.tsx:170 is fine).
- **SSR.** `paint` pure is good, but the prototype calls `performance.now()` during render (BarChart.tsx:86) and `document.activeElement` (afterglow.ts:99). The contract should require: the rest frame renders with no clock, no `window`, no timers.
- **Reduced motion.** `prefersReducedMotion()` (clock.ts:67) is a synchronous `matchMedia` read on every call, non-reactive, and unoverridable. Replace with a context (`motion="auto" | "full" | "reduced"` on the chart, listener on the media query). Put the reduced variant *in the contract*: `motion.reduced: 'cut' | 'fade'` per payoff; today each hook decides ad hoc.
- **Forced colors.** tokens.css:46–51 sets `fill: Canvas` on every mark, which erases selection (signal hue) and the value edge. Use `Highlight` for selected, `CanvasText` stroke for all, and route it through one shared fallback rather than CSS overriding four materials.
- **Canvas backend.** `paint → ReactNode` is SVG-only. Either drop canvas from the scorecard, or have `paint` return a `Drawing` (list of `{path, fill: Paint}` where `Paint` is solid | pattern | filter) that an SVG and a canvas backend both consume. Gooey (filter) and dither (pattern) port differently; declare `backends` per material. Decide this before `paint` is written for four materials, or canvas never happens.

## 3. Performance plan

- **"One rAF loop per chart" is already better than stated:** clock.ts is one loop for the *page*. Keep that. But the prototype's travel is one `useSpring` plus one `setState` **per bar per frame** (BarChart.tsx:75–82). React reconciles 14 subtrees per frame now; at 300 marks it will not hold 60 fps. "Memoised by (mark, state)" (line 66) does not help during travel because every mark changes every frame. Mitigation: one store per chart, one commit per frame (`useSyncExternalStore` or a single `setState` of a frame object), marks painted from the store; or write attributes imperatively during travel and reconcile at rest.
- **Patterns at scale.** The front face is 1–16 strips per bar plus fill-in splits (BarChart.tsx:123–132), each a pattern-filled `<rect>`. Pattern fills are rasterised per element; Safari is markedly slower than Chrome. Risk is moderate up to ~500 strips, unknown beyond. The reference material gets its quality from *form* with two fixed patterns (PixelSurface.tsx:8–33), not from 16 tone bands; fewer bands is a legitimate lever.
- **Filters are the real risk.** `feGaussianBlur` + `feColorMatrix` per series re-rasterises the filter region every frame on the CPU; with four series that is four offscreen surfaces, and Safari's filter region defaults are generous. Mitigations, in order: prototype *geometric* goo (JS metaballs → one path, canvas-portable) before filter goo; if filters stay, set `filterUnits="userSpaceOnUse"` with a tight region, cap marks per gooey series, disable under reduced motion and on large data (already planned, line 59).
- **Geometry hit testing** is right. It also removes per-mark focusables, so the "one tab stop + live region" model (BarChart.tsx:230–281) becomes the only a11y path; it must ship with `<title>/<desc>` and the table fallback or screen readers get nothing. Touch needs the column-wide hit area the prototype already uses (BarChart.tsx:152–157).
- **Canvas later** is realistic only if §2's `Drawing` decision is made now.

## 4. Size target

Core under 12 KB gzip is reachable only with a strict definition of "core". Honest estimates: band/linear scales + ticks + nice ≈ 2 KB; **time scale with calendar tick intervals ≈ 3 KB alone**; stacking ≈ 1 KB; spring integrator ≈ 0.5 KB; behaviour (hit test, keyboard, selection, live region) ≈ 2–3 KB; chrome (axes, grid, legend, tooltip placement, guides, annotations, states) ≈ 5–7 KB; React glue ≈ 1 KB. That is 12–17 KB before any chart type. What blows it: time ticks, **curve interpolators** (EvilCharts offers 12; d3-shape's curves are ~6 KB gzip), arc with `cornerRadius`/`padAngle`, sankey layout (~3 KB), tooltip collision logic, annotation label layout, LTTB, number/date formatting wrappers, and **`motion`** if it ships (`useSpring` in the prototype; `motion/react` is tens of KB gzip and would end the argument).

Recommendation: budget per entry point and enforce it with `size-limit` in CI from the first extraction commit: `core` ≤ 8 KB, each chart ≤ 3 KB, each material ≤ 2 KB, each curve ≤ 0.5 KB, time scale as its own entry. Claim "a bar chart in dither under 15 KB gzip" (still ~9× smaller than the benchmark) rather than "core under 12".

Also: `package.json` has `sideEffects: false` and a `tokens.css`; mark the CSS as a side effect or bundlers will drop it.

## 5. API: props-first vs composition

Props-first wins for this library, for the reason the owner states: material, motion, states and a11y must be *coherent*, and composition hands that coherence to the consumer (the EvilCharts verbosity, EVILCHARTS.md:72–82). Keep one exception: **annotations as children**, because they carry content (labels, JSX, formatters) and conditional rendering, which an array of discriminated unions handles badly (`{type:'callout', text}` cannot hold a React node). `<BarChart …><Reference y={40} label="Goal"/><Band from to/><Callout at/></BarChart>`. Offer one way, not both.

Naming traps to settle before the first public prop: `x`/`y` as accessor strings do not scale to multi-series (`series={['a','b']}` or a `series` object); horizontal bars must not swap `x`/`y` meaning (use `orientation`); controlled pairs (`selected`/`defaultSelected`/`onSelectedChange`, not `onSelect`); `compare` is a special case of a `baseline` series; `active` (pointer) vs `focused` (keyboard) must stay distinct in events; booleans without `is`; every enum a lowercase string literal; every length a px number. The prototype's hard-coded `max: 60` and ticks (BarChart.tsx:33–34) must become `domain`/`nice`.

## 6. Sequencing

The plan (ARCHITECTURE.md:106–110) builds the full hover set, annotations and every state (step 3) on **one material and one mark kind**, then adds the second material (step 4). By then the chrome will have absorbed dither assumptions (Tone, rows, pitch) and the second material will be a port, not a proof. Proposed order:

1. Replace `motion`'s `useSpring` with the library's integrator and one-commit-per-frame store (perf foundation; everything else sits on it).
2. Extract scales → geometry → **dither and solid together** on the bare bar chart. Two materials is the minimum to prove a seam.
3. Spike gooey for one day: geometric vs filter, and whether `paintGroup` is enough. Throw the code away; keep the decision.
4. Add the **line chart** (second mark kind: `stroke` + `area`) before chrome. Mark-kind variety stresses the material contract more than chrome does.
5. Then chrome: hover set, annotations, states, a11y, forced colors. Large but architecturally ordinary.
6. Pixel, then gooey, then the chart inventory.

One process note: BEHAVIOUR.md:38 says primitives are extracted only after the owner approves one complete chart side by side with the craftingattention shelf. ARCHITECTURE step 2 extracts now. Either record that approval of `fbdd368` happened, or do the side-by-side first.

## 7. Top 5 risks, ranked

1. **Contract shaped by dither alone.** Shared types already name `Tone`; `reveal` is a scalar. Mitigation: two materials and two mark kinds before any chrome; a closed shape set; material vocabulary never in shared types.
2. **Per-mark React re-render during travel** (and the `motion` dependency). Mitigation: own integrator, one store per chart, one commit per frame; benchmark 500 bars at 60 fps before step 5.
3. **Gooey via SVG filters.** Perf, Safari, and the group-paint seam. Mitigation: the one-day spike, geometric goo first, `paintGroup`, hard caps.
4. **Defs and DOM volume at dashboard scale.** 120 patterns and up to ~30 nodes per bar per chart. Mitigation: page-level defs provider; reconsider 16 bands against the reference's two patterns; measure 20 charts on one page.
5. **Size over-promise.** Time scale, curves, layouts and chrome will not fit 12 KB with the chart types. Mitigation: per-entry budgets enforced in CI; reframe the public claim.

Also worth a line each: SSR hygiene (`performance.now`, `document` in render paths), the non-reactive reduced-motion read, and the forced-colors rule erasing selection.
