# transitions.dev: what the motion craft actually is

Researched 2026-11-04. Purpose: learn the craft, not copy code. "Inferred" marks my reading, everything else is quoted or measured from source.
Source root: `https://github.com/Jakubantalik/transitions.dev/blob/main/` (call it `REPO/`). I read a shallow clone (one commit, 2026-10-29). Spring/overshoot numbers marked "computed" are my arithmetic on their curves.

## 1. Identity

- Repo: `github.com/Jakubantalik/transitions.dev`. The repo IS the website (static HTML: `index.html`, `detail.html`, `library.html`) plus tooling. Description: "UI motion agent, a library of 43+ crafted transitions, a skill that fits your workflow." (GitHub API).
- Same author as libraries.dev. `scripts/build-community-libraries.mjs` lists a "Gooey" library package `liquid-gooey`, which is a different product from the Pro "Gooey plus menu" recipe.
- Distribution (`REPO/README.md`):
  - Site: each card has a copy button that emits namespaced CSS (`t-*` classes), `:root` variables, and a reduced-motion guard. React and TypeScript variants exist too.
  - `npx transitions-dev add <slug>` (CLI `cli/`, v0.3.0). Free ones need no account, Pro needs a browser device-flow login.
  - `npx skills add Jakubantalik/transitions.dev` installs three skills: `skills/transitions-dev` (35 free recipes + tokens), `skills/transitions-polish` (rules for tuning existing motion), `skills/transitions-ui-generation`.
  - `agent/` is the `transitions-agent` npm package (v0.11.1): a deterministic scanner that gives a 0-100 "motion score", plus a hosted AI fixer. I read its source in the repo instead of downloading the tarball.
  - `skills/*` snippets are generated from `index.html` by `build/extract.mjs`, so what the site demos is what the skill ships.
- License (`REPO/LICENSE`): custom "Transitions.dev License", not OSI. Free recipes and skills: unlimited personal and commercial use, copy and modify freely, but you may not redistribute the library as a competing transitions pack. Pro recipes (Gooey plus menu, Spinner to check morph, Confetti, Smoky dissolve...) need a paid plan; their documented source is not in the repo (`transitions-data.json` has empty `css` for them). The site's demo CSS/JS for them is shipped in `index.html`/`detail.html` as an "obfuscated demo build" (class names like `pv4k`). I read it to understand timing only. Do not copy Pro code. Keep the transitions.dev comment if anything is ever reused.

## 2. The motion token system

Source: `REPO/skills/transitions-dev/SKILL.md` ("Motion tokens") and `skills/transitions-polish/SKILL.md`, identical to `agent/lib/recipe-specs.json`.

| Duration token | Value | Used for |
| --- | --- | --- |
| `--duration-stagger` | 40ms | per-item stagger offset |
| `--duration-micro` | 80ms | tooltip/path delay, shake segment, large stagger |
| `--duration-quick` | 150ms | modal/dropdown close, text swap, tooltip appear |
| `--duration-fast` | 250ms | icon swap, dropdown/modal open, tabs sliding, page slide |
| `--duration-medium` | 350ms | panel close, toast close |
| `--duration-slow` | 400ms | panel open, skeleton reveal, input clear |
| `--duration-very-slow` | 500ms | emphasis only: badge appear, text reveal, success check |

| Easing token | Value | Used for |
| --- | --- | --- |
| `--ease-smooth-out` | `cubic-bezier(0.22, 1, 0.36, 1)` | the default: open+close, slide, resize, position change |
| `--ease-in-out` | `ease-in-out` | in-place swaps: icon, text, skeleton |
| `--ease-out` | `ease-out` | tooltip |
| `--ease-linear` | `linear` | shimmer, spinner |
| `--ease-bounce` | `cubic-bezier(0.34, 1.36, 0.64, 1)` | badge pop (entrance only) |
| `--ease-bounce-strong` | `cubic-bezier(0.34, 3.85, 0.64, 1)` | hover-out return (avatars) |

Other scales: distance 4/6/8/12/30px (text swap / shake small / page slide + badge / text reveal / check badge); scale-from 0.96 modal, 0.97 dropdown, 0.98 tooltip, 0.99 dropdown close; blur 2px (swaps), 3px (slides, reveals), 8px (success check).

There are no physics springs anywhere. "Spring" is a cubic-bezier with y1 > 1. Computed peak overshoot of those curves:

| Curve | Overshoot | Where |
| --- | --- | --- |
| `(0.34,1.25,0.64,1)` | 2.0% | plus-menu morph open |
| `(0.34,1.35,0.64,1)` | 4.1% | toggle thumb, check pop |
| `(0.34,1.36,..)` | 4.3% | `--ease-bounce` |
| `(0.34,1.45,..)` | 6.6% | number pop-in |
| `(0.34,1.56,0.64,1)` | 9.8% | Gooey demo, open only |
| `(0.34,3.85,0.64,1)` | 101% | avatar hover-out only |

Rule of thumb (inferred): overshoot is 2-10% and lives on decorative or entrance motion. Anything that must be read accurately (resize, tabs, donut data) uses 0% overshoot.

## 3. Principles the skill and agent enforce

From `skills/transitions-polish/SKILL.md` and `_refine-rules.md` (the doctrine), `skills/transitions-dev/SKILL.md` ("Common mistakes"), and `agent/lib/rules.mjs` (the scanner).

1. **Match tokens by usage, never nearest number.** A 300ms modal close becomes 150ms because both are "modal close". Values with no matching usage are left alone. Why: consistency comes from roles, not from rounding.
2. **Closes are faster and quieter than opens.** Dropdown/modal 250 open / 150 close; panel 400 / 350; toast 350 / 250 (the snippet uses 250; the SKILL text says 350, a small inconsistency in their docs). The enter carries the distance and blur; the exit may drop them. "Opening is an invitation; closing should get out of the way."
3. **Symmetric exceptions.** Page slide, tabs, accordion, icon swap, text swap use the same duration and easing both ways, because they read as one reversible motion.
4. **Overshoot belongs to entrances only.** "Never bounce a close."
5. **Hover in is quick and direct (<=250ms, smooth-out); hover out may be softer and springier** (the one place out is richer than in).
6. **Stagger is 40ms per item (80ms for a few big items); keep offset x count under ~300ms**, shrink the offset or cap staggered items for long lists.
7. **Delay is for intent gating or sequencing (80ms), never padding.** If motion feels late, trim duration first. Never delay a close or hover-out.
8. **Distance scales down with frequency.** A translate over ~40px on anything but a drawer reads sluggish. Pre-scale below ~0.9 reads as a zoom.
9. **Blur only to soften a swap or slide**, never on plain fades or colour changes.
10. **Name properties, never `transition: all`.** Every snippet lists exact properties so unrelated style changes do not ride along. Scanner rule `transition-all`.
11. **Animate the inner pieces, not the container** (badge dot, not the trigger; page sections, not the page wrapper).
12. **Replayability:** `void el.offsetWidth` between removing and re-adding a class; first paint and resize write positions with `transition: none`.
13. **Reduced motion:** every snippet ends with `@media (prefers-reduced-motion: reduce) { .x { transition: none !important } }`. The donut tween JS also skips the rAF loop. Scanner rule `no-reduced-motion`.
14. **Pop vs animate:** scanner rule `untransitioned-overlay` flags dialogs/menus that appear with no enter or exit.
15. **Scanner hygiene:** `hardcoded-duration` (use tokens), `slow-duration` (flags > 1000ms, `scan` caps), `inconsistent-durations` ("consolidate to 2 or 3 motion tokens"), `hover-without-transition`, `layout-animation`, `off-scale`. The agent's score is `100 - capped penalties` (`agent/lib/scan.mjs`).

Not yet enforced (their own "future expansion" list): compositor-only properties, `will-change` misuse. Note that card resize animates `width`/`height` and tabs animate `width`, so they treat "transform/opacity only" as a preference, not a law (inferred).

## 4. Deep dives (t = ms from the trigger)

### 4.1 Gooey plus menu (Pro). Source: demo build in `REPO/index.html` L6660-6760 and L15383-15420, CSS block `#pro-preview-css`.
Mechanism (read directly): one SVG `<g filter>` holds 4 circles (r=20, same centre). Filter = `feGaussianBlur σ=6` then `feColorMatrix` alpha `18x - 7` then `feComposite atop`. Then three shadow passes built from the merged silhouette, merged behind it (so the shadow follows the liquid through every state). Crisp HTML buttons and icons sit above, never inside the filter. Blur 6 and slope 18 are the same numbers as our `GOOEY`.

Open (350ms per blob, bouncy):
- t=0 the three blobs each `transform: translate(fx, fy)` out of the plus, `350ms cubic-bezier(0.34,1.56,0.64,1)` (about 10% overshoot), delay `i x 40ms` (0, 40, 80).
- t=0-250 the plus rotates 45deg (`250ms ease-in-out`).
- t=120+i x 40 the action icons fade in over 180ms from `blur(2px)`, i.e. they appear while the blobs are still travelling and settling.
- Last blob lands near t=430 (80 delay + 350).

Close (shorter, no bounce, no stagger):
- t=0 blobs translate back, `250ms smooth-out`, all together (the delay lives only on the open selector).
- Icons fade out in 120ms immediately.
- Anticipation (class `is-anticipating`, 700ms): the goo layer and plus button dip `translateY(5px)` at 30% (about t=210) and return, `smooth-out`. Inferred: a small recoil as the liquid re-merges, giving the merge weight.
- Input: any click on an item, outside, or Esc closes. Hit targets (`pointer-events`) only exist when open.

Dev-relevant: the goo knobs (`blur`, `slope`) are re-read before each toggle; the shadow is 1px ring 6%, `0 2px 6px` 5%, `0 4px 42px` 6%.

### 4.2 Card resize (free). `skills/transitions-dev/01-card-resize.md`
- t=0-300: `width` and `height` tween, `300ms smooth-out`. `will-change: width, height`. No JS, no bounce, no stagger. Content not animated.

### 4.3 Tabs sliding (free). `16-tabs-sliding.md`
- One absolutely positioned pill; JS writes `translateX(tab.offsetLeft)` and `width = tab.offsetWidth`.
- t=0-250: pill `transform` and `width` `250ms smooth-out`; label colour tweens at the same 250ms. Same both directions.
- First paint and resize: set `transition: none`, force reflow, restore, so the pill never animates from 0.

### 4.4 Dropdown menu: origin-aware (free). `05-menu-dropdown.md`
- Closed `scale(0.97) opacity 0`, `transform-origin` = the trigger corner (`data-origin`).
- Open: `250ms smooth-out` to scale 1, opacity 1.
- Close: class `is-closing`, `150ms`, only to `scale(0.99)`, opacity 0 (a tiny retreat, not a mirror of the open). A timeout removes `is-closing` after 150ms so the next open starts from 0.97.
- Related "Plus to menu morph" (`20-plus-menu-morph.md`), the free sibling of gooey: trigger box morphs 40x40 round (r=40) to 183x172 (r=20). Open 350ms `(0.34,1.25,0.64,1)` (2% overshoot), close 250ms smooth-out. Plus slides -40px, blurs 2px, fades 200ms; the menu slides in from +40px, scale 0.97, blur 2px. Size and fade run on separate clocks.

### 4.5 Number pop-in (free). `02-number-pop-in.md`
- Each changed digit: `translateY(8px) blur(2px) opacity 0` to rest, `500ms (0.34,1.45,0.64,1)`.
- Leading digits shared by old and new number get `data-same` and do not animate.
- Last two digits get `+70ms` and `+140ms` delay (ripple only at the end, total 140ms).

### 4.6 Spinner to check morph (Pro). Demo build in `REPO/detail.html` (`pv4t`), CSS in `#pro-preview-css`.
- Spinner: 22px ring, 900ms linear rotation. On done: ring fades (350 x 0.5 = 175ms), spinner stops, green disc fades in over 350ms, the whole disc scales to 1.09 (`350ms (0.34,1.96,0.94,1)`, 23% overshoot) and bobs up 3px (`250ms`) then back (`300ms`, `(0.14,2.56,0.94,1)`).
- Check path draws (`stroke-dashoffset` to 0) `600ms smooth-out`, delayed `350 + 80 - 200 = 230ms`, so it starts while the disc is still growing. Wrapper blurs 0.5px while crossing.

### 4.7 Toast (free). `22-toast.md`
- Rest state (hidden): `translateY(16px) scale(0.97) blur(2px) opacity 0`. Open: `350ms smooth-out` to rest 0/1/0. Close: 250ms, same easing, and it reverses the same properties (no new keyframes). Pure CSS.

### 4.8 Donut chart (free), the nearest thing to our problem. `35-donut-chart.md`
- Data change: each segment's angle interpolates from the old share to the new in JS, `400ms smooth-out` (curve parsed from the token), no overshoot, no stagger. `cancelAnimationFrame` first, so a new value mid-tween starts from the current drawn state (interruptible). Reduced motion or first draw: draw immediately.
- Hover dims other segments with a `150ms` opacity transition. The centre number uses "Text swap soft" (cross-blur, no movement) when data changes.

### 4.9 Others worth knowing
- Toggle (`27-toggle.md`): 350ms `(0.34,1.35,0.64,1)` keyframes overshoot 1px at 55%, settle at 80%, 14.66px travel.
- Avatar hover (`11-avatar-group-hover.md`): lift -4px, 320ms; in is smooth-out, out is `(0.34,3.85,0.64,1)`, distance falloff 0.45 across neighbours.
- Text morph (`33-text-morph.md`): shared letters stay, only the changing part cross-blurs (180ms) while its width eases (240ms).

## 5. What this means for our gooey chart (recommendations)

Reading `src/material/gooey.tsx`. Spring facts (computed): `bounce 0.5` gives damping ratio 0.625 at every stiffness, which is about 8% overshoot. `lead` (k=560) settles in about 270ms, `trail` (k=240) about 410ms, `soft` (k=300) about 370ms.

1. **Value overshoot lies about data.** `motion: {travel: lead}` moves `mark.y` itself with 8% overshoot, so a bar at 100 briefly draws as 108. Their donut (the only data motion) has 0% overshoot, and their overshoot lives on entrances and decor (2-10%). Recommendation: critically damped (or 2% at most) for the value edge. Let the goo look come from the lagging body, neck and filter, not from the head overshooting.
2. **Lower default bounce.** Their bounciest non-hover entrance is about 10% (Gooey open), typical is 2-4%. Our 0.5 is at the top of the range on every spring at once. Recommendation: default `bounce` about 0.3 (about 2% overshoot, like the plus-menu morph); use more only on the swell, lean and drop.
3. **Stagger exceeds their ceiling and scales with chart size.** `m.wait = index x 40ms` before the body even starts. For 12 bars the last body starts at 440ms and finishes near 850ms. Their rule is total stagger under ~300ms and a whole transition under 500ms (`--duration-very-slow`, "emphasis only"). Recommendation: stagger = `min(40, 280 / (n-1))` ms, and cap total transition around 450ms.
4. **Bodies are too slow.** `trail` k=240 (about 410ms) is slower than any of their surface motions (card resize 300, dropdown 250). Recommendation: stiffen the body spring to settle in about 250-300ms, and keep the head/body gap short and visible rather than long.
5. **Enter and exit are the same.** Their closes are shorter, un-staggered and un-bounced (Gooey: 250ms vs 350ms + stagger; dropdown 150 vs 250). Recommendation: when a bar shrinks or a series is removed, skip stagger and overshoot and use a faster spring; grow gets the lag and the softness.
6. **Interruption re-triggers delay.** A changed `mark.edge` resets `m.wait`, so retargeting mid-flight pauses a moving bar. They retarget without delay (CSS transitions) or restart the tween from the current state (donut). Recommendation (inferred): only apply the stagger wait when the bar is at rest; a moving bar keeps its velocity and picks up the new target immediately.
7. **Selection is sequential and long.** Blob travel (lead about 270ms, trail 410ms + 35ms lag), then `fill` rises on `soft` (about 370ms) only once `!g.blob`, plus a 340ms drop, is roughly 800ms of dependent steps. Their equivalent (tabs pill) is one 250ms motion, and the success check overlaps its stages (path starts 230ms in while the disc still grows). Recommendation: start the fill rise at about 60% of blob travel, shorten drop melt to about 200ms, and target about 400ms total.
8. **The pool should earn its motion.** `flow` rises and drains on a 370ms spring on every data change. Their gooey has no pool; the one shared thing (shadow and merge) stays constant "through every state". Recommendation: if kept, a fast rise (about 120-150ms) and a slower drain (about 250ms) so it reads as a splash, not a swell; skip it entirely when only one bar moves.
9. **Hover (bend) uses the data spring.** `swell` and `lean` use `soft` (8% overshoot, about 370ms) both in and out. Their rule: hover-in direct (<=250ms, smooth-out) and hover-out springier. Recommendation: in at about 180-220ms with no overshoot, out with the bounce.
10. **Keep the crisp layer inviolate, and add an anticipation only if it is tiny.** Our decision to keep readouts off the goo matches theirs (crisp UI above the filter, icons fade in 120ms after blobs). Their only extra beat is a 5px recoil on merge. A comparable beat could replace the pool, but only as a single short keyframe.
11. **What should NOT animate.** Value labels, ticks, gridlines, and the tooltip number; the filter parameters themselves (blur and slope are constant, not tweened); bar width except the deliberate swell; the pool when nothing travels; and nothing during first paint (their tabs write the initial position with `transition: none`). Our `primed` flag already does this for the first frame.
12. **Adopt their token discipline.** Put the dozen durations and curves in `GOOEY` as named roles (`enter`, `exit`, `hoverIn`, `hoverOut`, `stagger`), not per-spring stiffness, and log total sequence time per interaction. A scripted check (inferred) like their agent's `inconsistent-durations` would catch regressions: no interaction over 450ms total, no stagger sum over 300ms.
13. **Reduced motion is already fine** (no filter, no morph, bars jump), which matches their `transition: none !important` pattern.

Suggested first experiment (recommendation): change only items 1-3 (default bounce about 0.3, value edge critically damped, stagger cap 280ms total), watch ten data changes, then judge before touching melt and pool.
