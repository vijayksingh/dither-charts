import {DITHER, field, lookOf, scaleFor, windows} from './base';
import type {Painter} from '../types';

/* ─────────────────────────────────────────────────────────
 * DITHER · LINES (demo/prototypes/line.html)
 *
 * The area is a window onto the same field; its lit edge is a cap band
 * INSIDE the window (a stroke on top read as a double outline); the shadow
 * side extrudes at the right end. Afterglow is per day: the active day's
 * slice of the field lifts and falls back, so a sweep leaves a trail that
 * switches off in Bayer order.
 * ───────────────────────────────────────────────────────── */

/** Line afterglow: tick each day was released at; -1 while active. */
export interface DitherGroup {
  slices: Map<number, number>;
}

const AT_REST = {};

export const line: Painter<unknown, DitherGroup> = {
  // The area is drawn by the field in paintGroup; the stroke is its lit edge, the cap band inside the window.
  shapes: ['area', 'stroke'],

  initGroup: () => ({slices: new Map()}),

  stepGroup(marks, _states, _memories, g, ctx) {
    if (!marks.some((m) => m.kind === 'area')) return false;
    const active = ctx.cursor?.active ?? null;
    for (const [day, at] of g.slices) {
      if (day === active) continue;
      if (at < 0) {
        if (ctx.reduced) g.slices.delete(day);
        else g.slices.set(day, ctx.tick);
      } else if (ctx.tick - at >= DITHER.decay.length - 1) g.slices.delete(day);
    }
    if (active !== null && !ctx.reduced) g.slices.set(active, -1);
    for (const at of g.slices.values()) if (at >= 0) return true;
    return false;
  },

  paintGroup(marks, states, _memories, nodes, ctx, group) {
    const {pitch, plot} = ctx;
    const floor = plot.y + plot.height;
    const areas = marks.flatMap((mark, i) => (mark.kind === 'area' ? [{look: lookOf(states[i], AT_REST, ctx), body: <path key={mark.id} d={mark.path} />}] : []));

    // Afterglow slices and the lit edge inside the window, the shadow side at the right end.
    const lines = marks
      .filter((m) => m.kind === 'area' && m.points && m.points.length > 1)
      .map((mark) => {
        const pts = mark.points!;
        const ramp = ctx.ramp;
        const scale = scaleFor(ctx.defs(ramp), ramp, pitch);
        const half = (pts[1][0] - pts[0][0]) / 2;
        const clip = `${ctx.id}-line`;
        const edge = pts.map(([x, y], i) => `${i ? 'L' : 'M'}${x} ${y}`).join('');
        const [rx, ry] = pts[pts.length - 1];
        const d = DITHER.depth;
        const glow = [...group.slices].map(([day, at]) => {
          const g = at < 0 ? 1 : DITHER.decay[Math.min(DITHER.decay.length - 1, ctx.tick - at)];
          const lift = Math.round(g * DITHER.lift * 20) / 20;
          if (lift <= 0 || !pts[day]) return null;
          const a = Math.max(pts[0][0], pts[day][0] - half);
          const b = Math.min(rx, pts[day][0] + half);
          return <g key={day}>{field(ctx, scale, lift, a, b - a, `g${day}-`)}</g>;
        });
        return (
          <g key={mark.id}>
            {floor - ry > 0.5 && <path d={`M${rx} ${ry}l${d} ${-d}V${floor - d}l${-d} ${d}Z`} fill={ramp.shadow} />}
            <clipPath id={clip}>
              <path d={mark.path} />
            </clipPath>
            <g clipPath={`url(#${clip})`}>
              {glow}
              <path d={edge} fill="none" stroke={ramp.highlight} strokeWidth={DITHER.cap * 2} strokeLinejoin="round" />
              <path d={edge} fill="none" stroke={`url(#${ctx.defs(ramp)}-fine)`} strokeWidth={DITHER.cap * 2} strokeLinejoin="round" />
            </g>
          </g>
        );
      });

    return (
      <>
        {windows(areas, ctx)}
        {lines}
        {nodes}
      </>
    );
  },
};
