import {stepOf, SWATCH, WELL, type Painter, type Ramp} from '../types';
import {SOLID} from './base';

/**
 * Cells (demo/prototypes/heatmap.html): the calm reference. Flat tiles in
 * five steps (empty + four), rounded SOLID.radius; the active day takes a
 * 1px ring, with no motion. An empty selected day takes the ring in signal.
 */
const tileFill = (k: number, r: Ramp) => [WELL, r.shadow, r.body, `color-mix(in oklab, ${r.body}, ${r.light} ${SOLID.upper}%)`, r.light][k];

export const calendar: Painter = {
  shapes: ['cell'],
  legend: (levels, {ramp}) =>
    levels.map((l, i) => <rect key={i} x={i * SWATCH.step} width={SWATCH.size} height={SWATCH.size} rx={SOLID.swatchRadius} fill={tileFill(stepOf(l), ramp)} />),
  paint(mark, state, _memory, {ramp, signal}) {
    const hue = state.selected ? signal : ramp;
    const {x, y, width: w, height: h} = mark;
    const k = stepOf(mark.level ?? 0);
    const ring = state.active ? `color-mix(in oklab, currentColor ${SOLID.ring}%, transparent)` : state.selected && !k ? signal.body : null;
    return (
      <g key={mark.id} shapeRendering="auto">
        <rect x={x} y={y} width={w} height={h} rx={SOLID.radius} fill={tileFill(k, hue)} />
        {ring && <rect x={x + 0.5} y={y + 0.5} width={w - 1} height={h - 1} rx={SOLID.radius - 0.5} fill="none" stroke={ring} />}
      </g>
    );
  },
};
