import {tweenValue} from '../../engine/motion';
import type {Mark, Painter, Ramp} from '../types';
import {GOOEY, initLiquid, stepLiquid, type LiquidMemory, type Tuned} from './base';
import {footOf, jellyBar, JellyLight} from './jelly';

/* ─────────────────────────────────────────────────────────
 * GOOEY · RANKED BARS (demo/prototypes/ranked.html)
 *
 * A quiet track the full length, and a body of jelly (jelly.tsx) from the axis
 * to the value, held at the axis and free at the value. Light from above,
 * across the bar's thickness.
 * ───────────────────────────────────────────────────────── */

const HEIGHT = 20;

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
      // Its level rises as it gets longer, the other way round from a column's.
      const d = jellyBar(mark.width, h, t.radius, {sway: m.sway, bulge: -m.bulge}, (along, across) => [x0 + along, y + across], (u) => -m.amp * Math.sin(Math.PI * u) * Math.sin(2 * Math.PI * GOOEY.slosh.wave * u - m.phase));
      const hover = tweenValue(m.hover);
      return (
        <g key={mark.id} shapeRendering="auto">
          {track}
          <path d={d} fill={`url(#${id})`} filter={`url(#${id}-light)`} />
          {hover > 0.01 && <path d={d} fill={hue.light} opacity={0.28 * hover} />}
          {state.dimmed && !state.active && <path d={d} fill={hue.shadow} opacity={0.4} />}
        </g>
      );
    },

    paintGroup(_marks, _states, _memories, nodes, ctx) {
      const defs = (r: Ramp) => (
        <g key={r.name}>
          <linearGradient id={`${ctx.id}-gauge-${r.name}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor={r.light} />
            <stop offset={0.3} stopColor={r.body} />
            <stop offset="1" stopColor={footOf(r)} />
          </linearGradient>
          <JellyLight id={`${ctx.id}-gauge-${r.name}-light`} ramp={r} />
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
