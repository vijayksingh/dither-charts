import {tweenValue} from '../../engine/motion';
import type {Mark, Painter, Ramp} from '../types';
import {GOOEY, initLiquid, stepLiquid, type LiquidMemory, type Tuned} from './base';

/* ─────────────────────────────────────────────────────────
 * GOOEY · RANKED BARS (demo/prototypes/ranked.html)
 *
 * A level gauge on its side: a quiet track the full length, liquid from the
 * axis to the value. The walls meet the leading edge exactly at the value and
 * the middle dips back. The edge sloshes with the level's speed, then calms.
 * Light from above, across the bar's thickness. No goo here: nothing in this
 * chart passes liquid between rows.
 * ───────────────────────────────────────────────────────── */

const HEIGHT = 20;
const STEPS = 10;
const GLINT = 0.45; // on the upper half of the edge only, fading down: never a lid line

/** The shared slosh reads a mark's level from `y`; here the level is the bar's length. */
const onItsSide = (mark: Mark): Mark => ({...mark, y: mark.x + mark.width});

export function ranked(t: Tuned): Painter<LiquidMemory> {
  const slosh = stepLiquid(t);
  return {
    shapes: ['bar'],
    init: (mark) => initLiquid(onItsSide(mark)),
    step: (mark, state, m, ctx) => slosh(onItsSide(mark), state, m, ctx),

    paint(mark, state, m, ctx) {
      const hue = state.selected ? ctx.signal : ctx.ramp;
      const id = `${ctx.id}-gauge-${hue.name}`;
      const h = HEIGHT;
      const x0 = mark.x;
      const y = mark.y + (mark.height - h) / 2;
      const xe = x0 + mark.width;
      const track = <rect x={x0} y={y} width={ctx.plot.width} height={h} rx={t.radius} fill="var(--dc-grid)" />;
      if (mark.width <= 0.5) return <g key={mark.id}>{track}</g>;
      const r = Math.min(t.radius, mark.width / 2, h / 2);
      const edge = Array.from({length: STEPS + 1}, (_, k) => {
        const u = k / STEPS;
        const pinned = Math.sin(Math.PI * u); // walls stay on the value
        const wave = m.amp * pinned * Math.sin(2 * Math.PI * GOOEY.slosh.wave * u - m.phase);
        return [Math.max(x0 + r, xe - t.meniscus * pinned - wave), y + h * u] as const;
      });
      const d = `M${x0} ${y + r}A${r} ${r} 0 0 1 ${x0 + r} ${y}${edge.map(([px, py]) => `L${px.toFixed(2)} ${py.toFixed(2)}`).join('')}L${x0 + r} ${y + h}A${r} ${r} 0 0 1 ${x0} ${y + h - r}Z`;
      const glint = edge.slice(0, STEPS / 2 + 1).map(([px, py], k) => `${k ? 'L' : 'M'}${(px - 0.75).toFixed(2)} ${py.toFixed(2)}`).join('');
      const hover = tweenValue(m.hover);
      return (
        <g key={mark.id} shapeRendering="auto">
          {track}
          <path d={d} fill={`url(#${id})`} />
          {hover > 0.01 && <path d={d} fill={hue.light} opacity={0.28 * hover} />}
          {state.dimmed && !state.active && <path d={d} fill={hue.shadow} opacity={0.4} />}
          {mark.width > 8 && <rect x={x0 + r + 1} y={y + 1.5} width={Math.max(0, mark.width - r - t.meniscus - 3)} height={1} fill={hue.highlight} opacity={GOOEY.wall} />}
          <path d={glint} fill="none" stroke={`url(#${id}-glint)`} strokeWidth={1} strokeLinecap="round" opacity={GLINT * (0.8 + 0.35 * hover)} />
        </g>
      );
    },

    paintGroup(_marks, _states, _memories, nodes, ctx) {
      const defs = (r: Ramp) => (
        <g key={r.name}>
          <linearGradient id={`${ctx.id}-gauge-${r.name}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor={r.light} />
            <stop offset={0.3} stopColor={r.body} />
            <stop offset="1" stopColor={r.shadow} />
          </linearGradient>
          <linearGradient id={`${ctx.id}-gauge-${r.name}-glint`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor={r.highlight} />
            <stop offset="1" stopColor={r.highlight} stopOpacity={0} />
          </linearGradient>
        </g>
      );
      return (
        <g>
          <defs>
            {defs(ctx.ramp)}
            {defs(ctx.signal)}
          </defs>
          {nodes}
        </g>
      );
    },
  };
}
