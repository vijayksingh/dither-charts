import type {ReactNode} from 'react';
import {retarget, tween, tweenDone, tweenValue, type Tween} from '../../engine/motion';
import type {Mark, Painter, PaintContext} from '../types';
import {GOOEY, hoverTiming, type Tuned} from './base';
import {footOf, JellyLight, push, still, wobble, type Wobble} from './jelly';

/* ─────────────────────────────────────────────────────────
 * GOOEY · LINES (demo/prototypes/line.html)
 *
 * The plot is the vessel; the area is liquid whose SURFACE is the line, a
 * monotone cubic with tangents halved, so it never bulges past a value and
 * corners stay liquid, not rolling hills. Lit from above: body gradient, a
 * soft band riding just under the surface, a faint glint. No line on top.
 * The surface sloshes with the level's speed. A touch makes the skin jiggle
 * between the points and lifts a glow under it (jelly.tsx).
 * ───────────────────────────────────────────────────────── */

/** The surface's slosh, its jiggle and the hover glow. */
interface LineMemory extends Wobble {
  amp: number;
  phase: number;
  prev: number[] | null;
  glow: Tween;
  at: number;
  day: number | null;
}

/** Monotone cubic (Fritsch–Carlson) tangents, halved: the surface never bulges past a value. */
function tangents(ys: readonly number[], step: number) {
  const n = ys.length;
  const d = ys.slice(1).map((y, i) => (y - ys[i]) / step);
  const m = ys.map((_, i) => (i === 0 ? d[0] : i === n - 1 ? d[n - 2] : d[i - 1] * d[i] <= 0 ? 0 : (d[i - 1] + d[i]) / 2));
  for (let i = 0; i < n - 1; i++) {
    if (d[i] === 0) {
      m[i] = m[i + 1] = 0;
      continue;
    }
    const a = m[i] / d[i];
    const b = m[i + 1] / d[i];
    const h = a * a + b * b;
    if (h > 9) {
      const t = 3 / Math.sqrt(h);
      m[i] = t * a * d[i];
      m[i + 1] = t * b * d[i];
    }
  }
  return m.map((t) => t * GOOEY.line.tension);
}

function hermite(ys: readonly number[], m: readonly number[], step: number, f: number) {
  const i = Math.min(ys.length - 2, Math.max(0, Math.floor(f)));
  const u = f - i;
  const h00 = 2 * u ** 3 - 3 * u ** 2 + 1;
  const h10 = u ** 3 - 2 * u ** 2 + u;
  const h01 = -2 * u ** 3 + 3 * u ** 2;
  const h11 = u ** 3 - u ** 2;
  return h00 * ys[i] + h10 * step * m[i] + h01 * ys[i + 1] + h11 * step * m[i + 1];
}

/** A line's area as liquid: the surface is the line, lit from above. */
function liquidLine(mark: Mark, ctx: PaintContext, L: LineMemory, run: number): ReactNode {
  const {ramp, plot} = ctx;
  const id = `${ctx.id}-liquid-${run}`;
  const pts = mark.points!;
  const ys = pts.map((p) => p[1]);
  const step = pts[1][0] - pts[0][0];
  const m = tangents(ys, step);
  const left = pts[0][0];
  const right = pts[pts.length - 1][0];
  const base = plot.y + plot.height;
  const surfaceAt = (x: number) => {
    let y = hermite(ys, m, step, (x - left) / step);
    const u = (x - left) / Math.max(1, right - left);
    // The slosh is pinned at the walls.
    y += L.amp * Math.sin(Math.PI * u) * Math.sin(2 * Math.PI * 2.5 * u - L.phase);
    // A touch makes the skin jiggle between the points. At each point it is still, so the values hold.
    const away = (x - L.at) / step;
    y += L.sway * GOOEY.line.jiggle * Math.sin(Math.PI * ((x - left) / step)) * Math.exp(-(away * away) / 5);
    return Math.min(base, y);
  };
  const surface: [number, number][] = [];
  for (let x = left; x <= right + 0.01; x += 2) surface.push([Math.min(x, right), surfaceAt(Math.min(x, right))]);
  const r = Math.min(GOOEY.radius, (right - left) / 2);
  const line = (dy: number) => surface.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(2)} ${(y + dy).toFixed(2)}`).join('');
  const body = `${line(0)}L${right} ${base - r}A${r} ${r} 0 0 1 ${right - r} ${base}L${left + r} ${base}A${r} ${r} 0 0 1 ${left} ${base - r}Z`;
  const glow = tweenValue(L.glow) * GOOEY.line.lift;
  return (
    <g key={run} shapeRendering="auto">
      <defs>
        <linearGradient id={`${id}-body`} gradientUnits="userSpaceOnUse" x1="0" y1={plot.y} x2="0" y2={base}>
          <stop offset="0" stopColor={ramp.light} />
          <stop offset=".45" stopColor={ramp.body} />
          <stop offset="1" stopColor={footOf(ramp)} />
        </linearGradient>
        <radialGradient id={`${id}-spot`}>
          <stop offset="0" stopColor={ramp.light} stopOpacity=".9" />
          <stop offset="1" stopColor={ramp.light} stopOpacity="0" />
        </radialGradient>
        <JellyLight id={`${id}-light`} ramp={ramp} shine={0.5} />
        <filter id={`${id}-soft`} x="-5%" y="-20%" width="110%" height="140%">
          <feGaussianBlur stdDeviation="2.5" />
        </filter>
        <clipPath id={`${id}-clip`}>
          <path d={body} />
        </clipPath>
      </defs>
      <path d={body} fill={`url(#${id}-body)`} filter={`url(#${id}-light)`} />
      <g clipPath={`url(#${id}-clip)`}>
        <path d={line(4)} fill="none" stroke={ramp.light} strokeWidth={10} opacity={GOOEY.line.band} filter={`url(#${id}-soft)`} />
        {glow > 0.01 && <ellipse cx={L.at} cy={surfaceAt(L.at) + 4} rx={step * 1.6} ry={step * 1.4} fill={`url(#${id}-spot)`} opacity={glow} />}
      </g>
    </g>
  );
}

export function line(t: Tuned): Painter<unknown, LineMemory> {
  return {
    shapes: ['area', 'stroke'],

    initGroup: () => ({amp: 0, phase: 0, prev: null, ...still(), glow: tween(0), at: 0, day: null}),

    // Slosh with the level's speed; hover glow in direct, out softer; one push for each new day.
    stepGroup(marks, _states, _memories, L, ctx) {
      // With gaps, the longest part speaks for all: a single day is drawn as a stub, and its width isn't a day's.
      const area = marks.filter((mk) => mk.kind === 'area' && mk.points && mk.points.length > 1).sort((a, b) => b.points!.length - a.points!.length || b.width - a.width)[0];
      if (!area) return false;
      const ys = area.points!.map((p) => p[1]);
      let moving = false;
      if (!ctx.reduced && ctx.dt > 0 && L.prev && L.prev.length === ys.length) {
        const speed = Math.max(...ys.map((y, i) => Math.abs(y - L.prev![i]))) / ctx.dt;
        const target = Math.min(1, speed / GOOEY.slosh.speed) * t.sloshMax;
        L.amp += (target - L.amp) * (1 - Math.exp(-ctx.dt / t.calm));
        L.phase += GOOEY.slosh.rate * ctx.dt;
        if (L.amp > 0.05) moving = true;
        else L.amp = 0;
      }
      L.prev = ys;
      // A line with gaps has no cursor of its own, so the pointer says which point is touched.
      const [start, step] = [area.points![0][0], area.points![1][0] - area.points![0][0]];
      const day = ctx.cursor?.active ?? (ctx.pointer ? Math.round((ctx.pointer.x - start) / step) : null);
      const on = day !== null && t.hover && !ctx.reduced;
      retarget(L.glow, on ? 1 : 0, hoverTiming(on));
      L.glow.t += ctx.dt;
      if (!tweenDone(L.glow)) moving = true;
      if (day !== null) L.at = start + day * step;
      if (on && day !== L.day) push(L, true);
      L.day = day;
      if (ctx.reduced) Object.assign(L, still());
      else if (wobble(L, ctx.dt)) moving = true;
      return moving;
    },

    paintGroup(marks, _states, _memories, nodes, ctx, L) {
      // A line with gaps is several bodies.
      const areas = marks.filter((mk) => mk.kind === 'area' && mk.points && mk.points.length > 1);
      return areas.length ? areas.map((area, run) => liquidLine(area, ctx, L, run)) : nodes;
    },
  };
}
