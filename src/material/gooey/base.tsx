import {DURATION, EASE, retarget, tween, tweenDone, type Timing, type Tween} from '../../engine/motion';
import {DATA_TRAVEL} from '../../engine/travel';
import type {Mark, MarkState, MaterialBase, PaintContext} from '../types';
import {JELLY, push, still, wobble, type Wobble} from './jelly';

/* ─────────────────────────────────────────────────────────
 * GOOEY MATERIAL: liquid in a vessel (docs/materials/GOOEY.md)
 *
 * Light comes from above (M-4): brightest just under the surface, deeper
 * toward the base, a thin glint along the surface line.
 *
 * MOTION (library roles, engine/motion.ts), shared by every painter
 *   data      the level travels on MOTION.grow / MOTION.shrink, never past
 *             the value. The surface SLOSHES in proportion to how fast the
 *             level moves, and calms within GOOEY.slosh.calm once it stops.
 *   select    communicating vessels: the old vessel drains its signal
 *             colour, it runs as a goo blob to the new one (the only goo
 *             merge), and fills the new vessel from below. Each painter
 *             says where the blob runs.
 *   hover     the body sways like set jelly and rings down, and lifts toward
 *             the light; in direct, out softer.
 * ───────────────────────────────────────────────────────── */

// A pure call, not a bare literal: it reads another module's tokens, which would keep it in every bundle.
export const GOOEY = /* @__PURE__ */ (() => ({
  radius: 3,          // px bottom corners: the vessel's foot
  meniscus: 1.2,      // px the surface dips in the middle (a gentle sine), walls at the value
  slosh: {
    max: 3,           // px wave amplitude at full speed
    speed: 400,       // px/s of level speed for full amplitude
    calm: 0.06,       // s time constant: calm (5%) within 3× this, inside MOTION.tail
    wave: 1.25,       // waves across the surface
    rate: 14,         // rad/s the wave travels
  },
  glint: 0.9,         // surface glint opacity
  wall: 0.22,         // inner wall glint opacity
  hoverLift: 0.35,    // how far the hovered liquid moves toward the light stop
  // The pipe under the baseline: the blob travels in it, between the axis and the labels.
  blob: {top: 2, height: 6, duration: DURATION.fast, trail: DURATION.stagger, fillAt: 0.6, fill: 220, drain: 160},
  goo: {blur: 2, contrast: 18}, // gentle: the pipe blob is only 6px tall
  cell: {
    pad: 2,           // px between vessel wall and liquid
    radius: 3,        // px liquid foot corners
    rim: 4,           // px vessel corners
    swatch: {pad: 1.5, radius: 1.5, rim: 2.5}, // the same, in a legend swatch
    wall: 10,         // % ink in the vessel wall
    meniscus: 0.8,    // px at most; a tenth of the depth below that
    glint: 0.55,      // surface glint opacity; hover adds glintLift
    glintLift: 0.4,
    glintFrom: 3,     // px of liquid below which there is no glint
    lift: 0.16,       // highlight laid over the liquid at full hover
    blob: 6,          // px thickness of the blob between tiles
  },
  line: {
    tension: 0.5,     // tangents scaled down: liquid corners, not rolling hills
    band: 0.3,        // soft light under the surface
    lift: 0.35,       // hover glow under the surface
    jiggle: 5,        // px the skin moves between points at a full sway
  },
}))();

export interface GooeyTune {
  radius: number;
  meniscus: number;
  sloshMax: number;
  sloshCalm: number;
  glint: number;
}

export interface GooeyOptions {
  /** The surface sloshes while the level moves. */
  slosh?: boolean;
  /** Selection runs between columns as a goo blob. */
  melt?: boolean;
  /** Hover lifts the liquid toward the light. */
  hover?: boolean;
  /** Override tuning values (DialKit). */
  tune?: Partial<GooeyTune>;
}

/** Options resolved against GOOEY: what every painter reads. */
export function tuned(options: GooeyOptions = {}) {
  const {slosh = true, melt = true, hover = true, tune = {}} = options;
  return {
    slosh,
    melt,
    hover,
    radius: tune.radius ?? GOOEY.radius,
    meniscus: tune.meniscus ?? GOOEY.meniscus,
    sloshMax: tune.sloshMax ?? GOOEY.slosh.max,
    calm: tune.sloshCalm ?? GOOEY.slosh.calm,
    glint: tune.glint ?? GOOEY.glint,
  };
}
export type Tuned = ReturnType<typeof tuned>;

/** Hover: in direct, out softer. A function, not module-level objects, so the material tree-shakes. */
export const hoverTiming = (on: boolean): Timing => (on ? {duration: 200, ease: EASE.smooth} : {duration: DURATION.medium, ease: EASE.smooth});

/** One vessel's liquid: its slosh, its wobble and its hover lift. */
export interface LiquidMemory extends Wobble {
  touched: boolean;
  last: number; // last drawn level, for speed
  amp: number; // current slosh amplitude, px
  phase: number;
  hover: Tween;
}

export const initLiquid = (mark: Mark): LiquidMemory => ({...still(), touched: false, last: mark.y, amp: 0, phase: 0, hover: tween(0)});

/** Slosh with the level's speed, then calm; hover in direct, out softer. True while moving. */
export function stepLiquid(t: Tuned) {
  return (mark: Mark, state: MarkState, m: LiquidMemory, ctx: PaintContext) => {
    const {dt, reduced} = ctx;
    let moving = false;
    // Slosh: amplitude follows the level's speed, then calms.
    if (t.slosh && !reduced && dt > 0) {
      const speed = Math.abs(mark.y - m.last) / dt;
      const target = Math.min(1, speed / GOOEY.slosh.speed) * t.sloshMax;
      m.amp += (target - m.amp) * (1 - Math.exp(-dt / t.calm));
      m.phase += GOOEY.slosh.rate * dt;
      if (m.amp > 0.05) moving = true;
      else m.amp = 0;
    }
    const on = t.hover && state.active && !reduced;
    if (reduced) Object.assign(m, still());
    else {
      // The first frame after a rest has no time in it, but a touch still counts. A touch sways it; a falling level squashes it and a rising one draws it thin.
      if (on !== m.touched) push(m, on);
      if (wobble(m, dt, dt > 0 ? Math.max(-1, Math.min(1, (mark.y - m.last) / dt / JELLY.speed)) : 0)) moving = true;
    }
    m.touched = on;
    m.last = mark.y;
    retarget(m.hover, on ? 1 : 0, hoverTiming(on));
    m.hover.t += dt;
    if (!tweenDone(m.hover)) moving = true;
    return moving;
  };
}

/** Where the selection blob is: `l`/`r` are a painter's own coordinates; `a`/`b` the vessels it runs between, when it needs them. */
export interface Blob {
  l: Tween;
  r: Tween;
  a?: number;
  b?: number;
}

/** The travelling selection, for one painter's vessels. */
export interface Selection {
  selected: number | null;
  blob: Blob | null;
  /** The vessel the signal is draining from, and how full it still is. */
  drain: {index: number; level: Tween} | null;
  fill: Tween;
  primed: boolean;
}

export const initSelection = (): Selection => ({selected: null, blob: null, drain: null, fill: tween(1), primed: false});

export const blobTiming = (): Timing => ({duration: GOOEY.blob.duration, ease: EASE.smooth});

/**
 * Communicating vessels: when the selection moves, the old vessel drains, a
 * blob runs (`blobOf` says where, `trail` s behind its lead), and the new
 * vessel fills from below. True while any of it moves.
 */
export function stepSelection(t: Tuned, blobOf: (from: Mark, to: Mark, a: number, b: number, trail: number) => Blob) {
  return (marks: readonly Mark[], states: readonly MarkState[], g: Selection, ctx: PaintContext) => {
    const {dt, reduced} = ctx;
    let moving = false;
    const sel = states.findIndex((s) => s.selected);
    const now = sel < 0 ? null : sel;
    if (now !== g.selected) {
      const from = g.selected === null ? null : marks[g.selected];
      const to = now === null ? null : marks[now];
      if (g.primed && t.melt && !reduced && from && to) {
        g.blob = blobOf(from, to, g.selected!, now!, GOOEY.blob.trail / 1000);
        const level = tween(1);
        retarget(level, 0, {duration: GOOEY.blob.drain, ease: EASE.smooth});
        g.drain = {index: g.selected!, level};
        g.fill = tween(0);
        retarget(g.fill, 1, {duration: GOOEY.blob.fill, ease: EASE.smooth}, (GOOEY.blob.duration * GOOEY.blob.fillAt) / 1000);
      } else {
        g.blob = null;
        g.fill = tween(1);
      }
      g.selected = now;
    }
    g.primed = true;
    if (g.blob) {
      g.blob.l.t += dt;
      g.blob.r.t += dt;
      if (tweenDone(g.blob.l) && tweenDone(g.blob.r)) g.blob = null;
      else moving = true;
    }
    g.fill.t += dt;
    if (!tweenDone(g.fill)) moving = true;
    if (g.drain) {
      g.drain.level.t += dt;
      if (tweenDone(g.drain.level)) g.drain = null;
      else moving = true;
    }
    return moving;
  };
}

/** The goo: blur, then a steep alpha curve, so liquid that touches merges. */
export function gooFilter(id: string, x: number, y: number, width: number, height: number) {
  const intercept = Math.round((0.5 - (GOOEY.goo.contrast * 5) / 12) * 100) / 100;
  return (
    <filter id={id} filterUnits="userSpaceOnUse" x={x} y={y} width={width} height={height} colorInterpolationFilters="sRGB">
      <feGaussianBlur in="SourceGraphic" stdDeviation={GOOEY.goo.blur} result="blur" />
      <feColorMatrix in="blur" values={`1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 ${GOOEY.goo.contrast} ${intercept}`} />
    </filter>
  );
}

export const base: MaterialBase = {motion: {travel: DATA_TRAVEL, clock: 'frame'}};
