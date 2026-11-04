# Gooey (liquid-gooey) - technique research

Purpose: learn the techniques for a gooey *material* in an SVG chart library. Do not copy code.
Line numbers refer to the TypeScript sources embedded in the published npm sourcemap
(`liquid-gooey@0.2.2`, `dist/index.js.map` -> `sourcesContent`); they match the repo files by name
(`packages/liquid-gooey/src/<file>`), but repo `main` may have drifted (last push 2026-11-03).
Items marked (inferred) are my reading, not stated by the source.

## 1. Identity

- Repo: https://github.com/Jakubantalik/Libraries.dev (monorepo; package at `packages/liquid-gooey`,
  site at `sites/gooey`, marketing/Studio page at `sites/home/src/studio/gooey.tsx`). ~4,591 stars (GitHub API).
- npm: `liquid-gooey` v0.2.2, repository field -> the repo above, directory `packages/liquid-gooey`.
  https://registry.npmjs.org/liquid-gooey/-/liquid-gooey-0.2.2.tgz
- License: **MIT**, "Copyright (c) 2026 Jakub" (`packages/liquid-gooey/LICENSE`; package.json `"license": "MIT"`;
  GitHub API reports spdx `MIT` for the repo). Attribution plus license notice required if code is copied; we are not copying.
- Size: tarball 26 KB; unpacked 746 KB (mostly sourcemaps); `dist/index.js` 95.8 KB raw, ~26 KB gz-order
  (tarball). Peer deps: react/react-dom >=18. `sideEffects:false`.
- Source files (src/): `Gooey.tsx` (group, 254 lines), `filter.tsx` (167), `shadow.ts` (53), `spring.ts` (166),
  `GooeyItem.tsx` (483), `LiquidItem.tsx` (270, public API mapping), `observer.ts` (2223, the engine),
  `imageMelt.tsx` (456), `geometry.ts`, `context.ts`, `hooks.ts`.
- The public name is `Liquid` (`Liquid.Item`); internally "Gooey". The README's own words: "filter architecture
  distilled from the PRO7 'Gooey plus menu' prototype".

## 2. Rendering technique: two layers, SVG filter on SVG content only

Core design (README "How it works", `Gooey.tsx:45-50`): **do not filter the real UI**. The group renders
1. a **silhouette layer** (an absolutely positioned `<svg>`, `z-index:-1`, `aria-hidden`, `pointer-events:none`)
   containing one plain `<rect>`/`<path>` ("blob") per item, mirroring each item's box + border radius; the goo filter
   is applied to the `<g>` that holds the blobs (`Gooey.tsx:153-205`);
2. the **content layer**: the real DOM children, unfiltered, painted above (group has `isolation:isolate`, svg at
   `z-index:-1`). Item backgrounds must be transparent; the blob is the surface. This is how text stays crisp.

Why SVG-content filter: `Gooey.tsx:49-50` "Filters run on SVG content - not CSS url() filters on HTML -
because that is the one variant WebKit renders correctly and promotes properly."

Filter graph (`filter.tsx:103-114`, defaults blur=6, contrast=18), `color-interpolation-filters="sRGB"`:
```
feGaussianBlur   in=SourceGraphic stdDeviation=blur            -> blur
feColorMatrix    in=blur matrix  1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 <contrast> <intercept>  -> goo
feComposite      in=SourceGraphic in2=goo operator=atop        -> shape
```
- `stdDeviation = blur` directly (not blur/2). Only alpha is re-mapped: alpha' = contrast*alpha + intercept.
- Intercept formula (`filter.tsx:100`): `round((0.5 - contrast*5/12)*100)/100`. For 18 this is -7.00, i.e. the classic
  18/-7 goo pair; the comment says the intercept "tracks the slope so the alpha threshold stays near the same crossing".
  (Threshold alpha ~ (1-... ) with 5/12 -> crossing at alpha = 7/18 ~ 0.39 for 18; generally (contrast*5/12-0.5)/contrast
  -> approaches 0.4167 as contrast grows. inferred maths.)
- The final `atop` step keeps the crisp source blob where it exists and uses the thresholded blur only to add the
  bridges/neck; so edges of un-merged blobs are the original rounded-rect geometry, not blurred (inferred from
  operator semantics).
- Filter region: `filterUnits="userSpaceOnUse"`, x/y = `-pad`, width/height = group size + 2*pad, where
  `pad = ceil(blur*3 + shadowExtent + filterPadding(24))` (`Gooey.tsx:142-143, 185-192`). Group size comes from a
  ResizeObserver. Padding is deliberately tight: filter raster area is "the whole performance story on WebKit".
- Escape hatch: `filter` prop replaces the whole chain with raw primitives (input `SourceGraphic`, keep result name
  `shape` if you want shadows) (`Gooey.tsx:37-42`).

Safari/perf workarounds (all documented in comments):
- WebKit runs SVG filters on the CPU at device scale; measured 9 fps drag on a 3x phone (`Gooey.tsx:112-114`).
  Therefore: blurred outer shadows are NOT SVG passes; they are CSS `drop-shadow()` on the `<svg>` element
  (compositor/GPU), while only inset and spread layers stay in SVG (`Gooey.tsx:130-141, 166`).
- `willChange: 'filter, transform'` on the svg: "WebKit otherwise repaints the goo a frame or two behind the plain-DOM
  content" (`Gooey.tsx:167-169`).
- Binarised silhouette `bin` is computed once and shared by all inset/spread passes (`filter.tsx:139-145`).
- Item motion is driven from the same rAF as the blob writes (not a CSS transition) so a Safari main-thread stall
  freezes both and cannot tear content from liquid (`GooeyItem.tsx:210-218`, `spring.ts:79-87`).
- Dirty-checked DOM writes (skip identical attribute writes so WebKit does not re-rasterise the filter) and per-group
  rAF loop that sleeps after ~0.5 s of stillness, waking on MutationObserver / `transitionrun` / `animationstart` /
  `pointerdown` (`observer.ts:511-514, 2193-2218`; README).
- Turbulence filters used by Melt are sized in user space to the small contact zone, not the whole group, because
  feTurbulence runs on CPU across the full region (`observer.ts:760-770`: a ~110 ms stall was the motivation).

## 3. Fill models (Surface / Light / Sky)

**There is no gradient, no lighting filter, no highlight layer.** No `feSpecularLighting` / `feDiffuseLighting`
anywhere in the source (grep over all 12 files). "Fill" is a single flat colour:
- `fill` prop -> CSS `fill` on the silhouette `<g>` (`Gooey.tsx:204`, `style={{ fill }}`). Default `#fff`; any CSS colour or `var()`.
- The Studio's Fill tabs (`sites/home/src/studio/gooey.tsx:46-56`): **Surface** = per-effect/theme default
  (dark: morph/bend `#202020`, move `#525252`, melt `#ffffff`; light: `#ffffff`), **Light** = `#e9e9e9`,
  **Sky** = `#7cd4ff` (also Amber `#ffd28f`). Content ink flips by luminance (`inkFor`, threshold 140 on 0.299/0.587/0.114 luma).
- On libraries.dev the Waviness / Fill / Bounce / Stagger rows are a static `StudioTeaser` (`gooey.tsx:~889-894`),
  i.e. a preview of the paid Studio, not live knobs.

All "material" depth comes from the **shadow stack**, parsed from `box-shadow` syntax (`shadow.ts`) and rebuilt
on the *merged* silhouette. Studio's "Figma soft" (`sites/home/src/studio/gooey.tsx:96-105`, `sites/gooey/playground/theme.ts:25-39`):
- dark: `0 0 0 1px rgba(255,255,255,.04) inset, 0 1px 0 0 rgba(255,255,255,.03) inset, 0 0 0 1px rgba(0,0,0,.06), 0 2px 6px 0 rgba(0,0,0,.05), 0 4px 42px 0 rgba(0,0,0,.24)`
- light: `0 0 0 1px rgba(0,0,0,.06), 0 2px 6px rgba(0,0,0,.05), 0 4px 42px rgba(0,0,0,.06)`
  (theme.ts swaps in `color(display-p3 ...)` equivalents when supported.)

How each layer type is built (`filter.tsx:13-80`, `Gooey.tsx:130-136`):
- Outer, spread 0 -> CSS `drop-shadow(x y blur color)` on the svg element.
- Outer with spread -> `feMorphology dilate/erode` on `bin`, then `feGaussianBlur stdDeviation=blur/2`,
  `feOffset`, `feFlood` + `feComposite in`.
- Inset -> `bin` eroded by spread, offset, blurred; band = `feComposite operator="out"` (bin minus shrunk copy);
  flood colour clipped to the band (an inner ring / top highlight that follows the merged shape).
- `BINARIZE` matrix `... 0 0 0 60 -29.5` makes alpha crisp before morphology (`filter.tsx:7`).
- `feMerge` order: outer passes in reverse below `shape`, insets above (`filter.tsx:149-164`).
Takeaway for us: flat fill + hairline inset highlight + two soft drops gives the physical feel; no gradient needed.

## 4. Effects

Public API: `effect` = `'morph' | 'move' | 'melt' | 'bend'` (`LiquidItem.tsx:20`). Internally only
`morph` (mirrored or observed) and `move` dynamics exist; `bend` is `move` with settings; `melt` is a separate subsystem.

**Morph (default).** Plain merge needs no engine: every item's blob lives under the same goo filter, so blobs that
come within ~blur of each other bridge (blur-then-threshold) (`Gooey.tsx`; README "Bridging is a ratio of blur to
gap"). With `x`/`y`/`transition` ("mirrored" item) the wrapper div and its blob get the same `translate()` each rAF
tick (`GooeyItem.tsx:219-255`). Bridges and pinch-off are emergent from blur+threshold as blobs separate; there is no
explicit neck geometry. Optional `morph.shape` = "evolve" physics (`observer.ts:1135-1230`): blob = simulated
body with three springs: mass centre (320/17, aims `travel`=32 px AHEAD of the element, ramped in over
`anticipation` 90 ms), size (170/11.5), corner radius (900/60, near-critical); a separate corner timeline runs
droplet-round -> real radius over 460 ms with cubic-bezier(0.3,1.05,0.4,1). Content gets
`filter: blur(motion^2 * contentBlur)` (max 7 px) while moving (`observer.ts` ~line 1404) - the only place real DOM is filtered.
Optional `bridgeGrow` swells the blob near neighbours; `blobInset` shrinks it under opaque photos.

**Move.** Element moves normally; blob is a spring-chased copy (stiffness 380 / damping 18 default; centre
springs per axis) (`observer.ts:1230-1238`). While `speed > 2` it applies a velocity-aligned
`rotate(a) scale(1+st, 1/(1+st*0.65)) rotate(-a)` (stretch capped `speed*0.0006`). The droplet tail is three extra
`<circle>`s inserted before the blob in the same filtered group (main radius = `tail`*half-extent, mids at 0.62/0.40 of it),
chasing the centre on a slower spring (170/22), lag clamped, with a sine wobble (`observer.ts:1239-1340`). The goo filter
then fuses circles + body into one tongue; the "pinch-off" is blur+threshold between tail circles and body as the lag distance grows (inferred).

**Bend.** `move` with springiness 1 (liquid tracks content 1:1), stretch 0, tail 0, plus `bend` (vertical, default 0.6)
and `bendX` (horizontal, 0.35) (`LiquidItem.tsx:192-201`). While velocity-driven deflection (`vcy*0.05` capped, times bend;
`vcx*0.09` times bendX) is non-zero, the rect is replaced by a hand-built `<path>` with quadratic top/bottom edges
(control = 2x sag) and cubic quarter-circle caps (0.5523 constant) whose radii differ L/R (`observer.ts` ~1415-1475).
Deflection is smoothed (`k = dt*9`) and published as `--lg-bend-x/-y/-xn/-yn` CSS vars so content can shear with it.

**Melt.** Separate, pairwise image effect (`imageMelt.tsx`): blur->contrast matrix (default contrast 40), a second
colour blur composited `in` goo to average the two images, `feTurbulence`+`feDisplacementMap` warp, double
`feTurbulence/DisplacementMap` marbling pass (baseFrequency 0.011 and 0.019, scales `mix*90` and `mix*50`), repeated
self-`feComposite over` to harden alpha, small blur 0.6 to antialias; masked to the liquid silhouette via an SVG `<mask>` using `<use>` of the
goo group (`Gooey.tsx:226-247`). Image/photo oriented; of limited use for charts.

**Waviness** (`filter.tsx:116-138`): after the goo `atop`, `feTurbulence type=fractalNoise baseFrequency=0.018 numOctaves=2 seed=7`
-> `feDisplacementMap in=shape-raw in2=noise scale=waviness*2 xChannelSelector=R yChannelSelector=G`.
So `waviness` px is the max excursion (scale = 2x because displacement is centred on 0.5 grey). Shadows read the
*displaced* `shape` so they hug the wavy edge. `wavinessFreq` lowers/raises wavelength. Static noise (no animation) in the base filter;
the dissolve feature animates noise by scrolling an `feOffset` on the noise (`observer.ts:786-791`).

## 5. Motion

- Presets (`spring.ts:25-29`): snappy 480/34/1, smooth 190/26/1, bouncy 320/17/1 (stiffness/damping/mass). Also accepts a
  spring object or `{duration, ease}`; default ease `cubic-bezier(0.22,1,0.36,1)`.
- Springs are integrated offline at 240 Hz into 24-120 sample points and emitted as CSS `linear()` (feature-tested via
  `CSS.supports`); fallback `cubic-bezier(0.34,1.56,0.64,1)` if overshooting, else `cubic-bezier(0.22,1,0.36,1)` (`spring.ts:31-64, 147-164`).
  But mirrored items evaluate that same curve in JS (`easingFunction`) each rAF rather than letting CSS run it (see section 2).
- Playground "Bounce 0.5"/duration 550/ease: on the demo page these are a bezier, not a spring:
  `Bouncy = cubic-bezier(0.34,1.56,0.64,1)` (overshoot y2=1.56), Smooth `(0.3,1.05,0.4,1)`, Snappy `(0.22,1,0.36,1)`;
  open 550 ms, close 250 ms (Snappy), (`studio/gooey.tsx:30-35, 181-190`). Y control > 1 = overshoot = the "bounce".
  The README's `bounce` (0..1) knob for `morph.shape` maps to damping ratio `zeta = max(0.12, 1 - 1.1*bounce)`
  (0.5 -> ~0.45); damping scales by `zeta(b)/zeta(0.5)`; `speed` scales stiffness by s^2 and damping by s (`LiquidItem.tsx:121-146`).
- Move `springiness` p: stiffness = 380 * 10^(p-0.5) (p 0 -> ~120, 1 -> ~1200), damping scales with sqrt(stiffness) and zeta(wobble) (`LiquidItem.tsx:171-188`).
- Stagger = per-item `delay` prop in ms: `delay = i * stagger` (default 40 ms open, 0 close); implemented as `start = now + delay` in the rAF tick, item holds at its start value until then (`GooeyItem.tsx:238-250`, `studio/gooey.tsx:246`).
- Retargeting mid-flight starts from the currently rendered value with full duration (CSS-transition semantics).

## 6. Reduced motion and accessibility

- `useReducedMotion()` (matchMedia `(prefers-reduced-motion: reduce)`, live-updating) (`hooks.ts`). Only the mirrored
  component-driven path honours it: `resolveTransition(...)` returns `{duration:0, easing:'linear'}` -> instant snap (`spring.ts:139`, `GooeyItem.tsx:178-185`).
- Observed/engine items (move, bend, evolve, dissolve) do NOT check reduced motion in the source (grep: only `GooeyItem.tsx` mirrored path and `spring.ts`); the README only promises "component-driven transitions collapse to instant snaps".
- Both svg layers are `aria-hidden="true" focusable="false"`; content stays real DOM so focus rings, hit targets, ARIA are untouched. SVG is `pointer-events:none`.
- No `<title>`/role on liquid; theming via `fill="var(--surface)"`.

## 7. Short excerpts (MIT, (c) 2026 Jakub; `packages/liquid-gooey/src/filter.tsx` and `Gooey.tsx`)

```tsx
// filter.tsx:103-114
<feGaussianBlur in="SourceGraphic" stdDeviation={blur} result="blur" />
<feColorMatrix in="blur" type="matrix" result="goo"
  values={`1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 ${contrast} ${intercept}`} />
<feComposite in="SourceGraphic" in2="goo" operator="atop" result="shape" />
```
```tsx
// Gooey.tsx:204 - the fill is just CSS fill on the filtered group
<g id={`${filterId}-sil`} ref={setPortal} filter={`url(#${filterId})`} style={{ fill }} />
```

## Takeaways for a chart material (my synthesis, not from source)

- Geometry layer (filtered, SVG) separate from content layer (labels, axes, tooltips, unfiltered): gives crisp text and a11y for free.
- Goo = blur -> alpha-only colour matrix -> `atop` with the source; contrast/intercept pair keeps the threshold stable.
- Sized filter region in user space with padding = 3*blur + shadow reach; keep it tight for WebKit CPU raster.
- Depth via shadow stack (inset hairline + top highlight + soft drops) on the merged silhouette; flat fill is enough.
- Waviness = low-frequency fractalNoise -> displacement of the post-threshold shape (fixed seed => static, deterministic).
- Animate shape and its filter-fed geometry from one clock; honour reduced motion on the engine path too (the library does not).
