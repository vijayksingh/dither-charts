import type {ReactNode} from 'react';
import {createDitherScale, type DitherScale} from '../../dither';
import {DATA_TRAVEL} from '../../engine/travel';
import type {MarkState, MaterialBase, PaintContext, Ramp} from '../types';

/* ─────────────────────────────────────────────────────────
 * DITHER MATERIAL (BEHAVIOUR.md C-1…C-6): what every painter shares
 *
 * Paint
 *   field    one light field per plot, lit from above, clipped by the
 *            bodies of the marks that share a look: marks are windows
 *            onto it (C-1). Benchmarked: 4ms vs 25ms for per-bar strips
 *            at 500 bars (docs/bench/2026-11-04-travel-500.md).
 *
 * Personality (ticks at 15fps)
 *   glow     an active mark's field lifts at once; on release it falls
 *            back through DITHER.decay, leaving a trail across marks
 * ───────────────────────────────────────────────────────── */

export const DITHER = {
  floor: 0.34,             // field tone at the plot floor
  ceiling: 0.95,           // field tone at the plot top
  depth: 6,                // px oblique extrusion
  freshFrom: 0.25,         // fraction of its tone a revealed row starts at
  fillTicks: 4,            // ticks to fill in
  lift: 0.22,              // tone added at full glow
  decay: [1, 0.6, 0.3, 0.1, 0], // glow by ticks since release
  dim: -0.18,              // tone offset for dimmed marks
  cap: 3,                  // px the lit edge band reaches inside a line's window
  cell: {
    floor: 0.1,            // tone of the lowest non-empty day
    ceiling: 0.74,         // tone at the top of the scale: between light and highlight, never glaring
    cap: 0.16,             // tone the lit cap adds over its day
    well: 0.5,             // share of the glow an empty day's well shows
    wellOpacity: 0.45,
  },
};

/** A mark's afterglow: the tick it was released at; -1 while active; undefined at rest. */
export interface Glow {
  releasedAt?: number;
}

const scales = new Map<string, DitherScale>();
export function scaleFor(prefix: string, ramp: Ramp, pitch: number) {
  let s = scales.get(prefix);
  if (!s) {
    s = createDitherScale(prefix, [ramp.shadow, ramp.body, ramp.light, ramp.highlight], pitch);
    scales.set(prefix, s);
  }
  return s;
}

export function glowOf(memory: Glow, tick: number) {
  if (memory.releasedAt === undefined) return 0;
  if (memory.releasedAt < 0) return 1;
  return DITHER.decay[Math.min(DITHER.decay.length - 1, tick - memory.releasedAt)];
}

/** Advance a mark's afterglow; true while it decays. */
export function stepGlow(state: MarkState, memory: Glow, ctx: PaintContext) {
  if (state.active) memory.releasedAt = -1;
  else if (memory.releasedAt === -1) memory.releasedAt = ctx.reduced ? undefined : ctx.tick;
  // Decaying: released at a tick. At rest once the glow reaches zero.
  let glowing = (memory.releasedAt ?? -1) >= 0;
  if (glowing && glowOf(memory, ctx.tick) === 0) {
    memory.releasedAt = undefined;
    glowing = false;
  }
  return glowing;
}

/** What a mark looks like: which ramp and how far its field is lifted. */
export function lookOf(state: MarkState, memory: Glow, ctx: PaintContext) {
  const ramp = state.selected ? ctx.signal : ctx.ramp;
  const lift = state.dimmed && !state.active ? DITHER.dim : glowOf(memory, ctx.tick) * DITHER.lift;
  return {ramp, lift: Math.round(lift * 20) / 20};
}

export const toneAt = (row: number, rows: number) => DITHER.floor + (DITHER.ceiling - DITHER.floor) * (row / rows);
export const clamp = (v: number) => Math.min(1, Math.max(0, v));

/** The field as horizontal strips over [x, x + w], lifted by `lift`. */
export function field(ctx: PaintContext, scale: DitherScale, lift: number, x: number, w: number, key: string) {
  const {pitch, plot} = ctx;
  const plotRows = plot.height / pitch;
  const floor = plot.y + plot.height;
  const strips: {row: number; rows: number; fill: string}[] = [];
  for (let r = 0; r < plotRows; r++) {
    const fill = scale.fill(clamp(toneAt(r, plotRows) + lift));
    const last = strips[strips.length - 1];
    if (last && last.fill === fill) last.rows++;
    else strips.push({row: r, rows: 1, fill});
  }
  return strips.map((s) => <rect key={`${key}${s.row}`} x={x} y={floor - (s.row + s.rows) * pitch} width={w} height={s.rows * pitch} fill={s.fill} />);
}

/** Windows onto the field: bodies that look alike share one clipped field. */
export function windows(bodies: readonly {look: ReturnType<typeof lookOf>; body: ReactNode}[], ctx: PaintContext) {
  const groups = new Map<string, {ramp: Ramp; lift: number; bodies: ReactNode[]}>();
  for (const {look, body} of bodies) {
    const key = `${look.ramp.stops.join()}|${look.lift}`;
    let g = groups.get(key);
    if (!g) groups.set(key, (g = {...look, bodies: []}));
    g.bodies.push(body);
  }
  return [...groups.values()].map((g, gi) => {
    const scale = scaleFor(ctx.defs(g.ramp), g.ramp, ctx.pitch);
    const clip = `${ctx.id}-field-${gi}`;
    return (
      <g key={clip}>
        <clipPath id={clip}>{g.bodies}</clipPath>
        <g clipPath={`url(#${clip})`}>{field(ctx, scale, g.lift, ctx.plot.x, ctx.plot.width + DITHER.depth, 's')}</g>
      </g>
    );
  });
}

export const base: MaterialBase = {
  motion: {travel: DATA_TRAVEL},
  defs(ramp, pitch, prefix) {
    return (
      <>
        {scaleFor(prefix, ramp, pitch).defs()}
        {/* Fine texture on lit caps, after the craftingattention 4x4 mark. */}
        <pattern id={`${prefix}-fine`} width={4} height={4} patternUnits="userSpaceOnUse" patternTransform={`scale(${pitch})`}>
          <path d="M0 0h1v1H0ZM2 2h1v1H2Z" fill={ramp.shadow} opacity=".3" />
        </pattern>
      </>
    );
  },
};
