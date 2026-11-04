import {SWATCH, WELL, type Painter, type PaintContext, type Ramp} from '../types';
import {clamp, DITHER, lookOf, scaleFor, stepGlow, type Glow} from './base';

/* ─────────────────────────────────────────────────────────
 * DITHER · CELLS (demo/prototypes/heatmap.html, round 3)
 *
 * Density is the value, one flat tone per day. ONE form cue: a lit cap (the
 * day's own tone lifted DITHER.cell.cap, one pitch tall), no shadow side, no
 * shared field (a field across the calendar would make Mondays read "more",
 * rejected #9). The ceiling sits below near-white so 8+ never glares. An
 * empty day is a well. Hover is the same afterglow as columns: lift at once,
 * decay per tick.
 * ───────────────────────────────────────────────────────── */

/** One day: a flat dither tone under a lit cap, or a well when empty. */
function tile(x: number, y: number, size: number, level: number, ramp: Ramp, lift: number, ring: string | null, ctx: PaintContext, key: string | number) {
  const C = DITHER.cell;
  const fill = scaleFor(ctx.defs(ramp), ramp, ctx.pitch).fill;
  const cap = ctx.pitch;
  if (level <= 0)
    return (
      <g key={key}>
        <rect x={x} y={y} width={size} height={size} fill={WELL} />
        {lift > 0 && <rect x={x} y={y} width={size} height={size} fill={fill(lift * C.well)} opacity={C.wellOpacity} />}
        {ring && <rect x={x + 0.5} y={y + 0.5} width={size - 1} height={size - 1} fill="none" stroke={ring} />}
      </g>
    );
  const t = C.floor + (C.ceiling - C.floor) * level + lift;
  return (
    <g key={key}>
      <rect x={x} y={y + cap} width={size} height={size - cap} fill={fill(clamp(t))} />
      <rect x={x} y={y} width={size} height={cap} fill={fill(clamp(Math.min(C.ceiling + C.cap, t + C.cap)))} />
    </g>
  );
}

export const calendar: Painter<Glow> = {
  shapes: ['cell'],
  legend: (levels, ctx) => levels.map((l, i) => tile(i * SWATCH.step, 0, SWATCH.size, l, ctx.ramp, 0, null, ctx, i)),
  init: () => ({}),
  step: (_mark, state, memory, ctx) => stepGlow(state, memory, ctx),
  paint(mark, state, memory, ctx) {
    const {ramp, lift} = lookOf(state, memory, ctx);
    return tile(mark.x, mark.y, mark.width, mark.level ?? 0, ramp, lift, state.selected ? ctx.signal.body : null, ctx, mark.id);
  },
};
