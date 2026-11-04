import {DATA_TRAVEL} from '../engine/travel';
import {stepOf, SWATCH, WELL, type Material, type Ramp} from './types';

/**
 * Solid: flat body, one-cell highlight cap as the value edge. The baseline
 * material and the performance reference (ARCHITECTURE.md).
 *
 * Cells (demo/prototypes/heatmap.html): the calm reference. Flat tiles in
 * five steps (empty + four), rounded SOLID.radius; the active day takes a
 * 1px ring, with no motion. An empty selected day takes the ring in signal.
 */
export const SOLID = {
  radius: 3,        // px tile corners
  swatchRadius: 2,  // px legend corners
  ring: 55,         // % ink in the active ring
  upper: 55,        // % light in the third step
};

const tileFill = (k: number, r: Ramp) => [WELL, r.shadow, r.body, `color-mix(in oklab, ${r.body}, ${r.light} ${SOLID.upper}%)`, r.light][k];

export const solid: Material = {
  name: 'solid',
  shapes: new Set(['column', 'area', 'stroke', 'cell']),
  motion: {travel: DATA_TRAVEL},
  legend: (levels, {ramp}) =>
    levels.map((l, i) => <rect key={i} x={i * SWATCH.step} width={SWATCH.size} height={SWATCH.size} rx={SOLID.swatchRadius} fill={tileFill(stepOf(l), ramp)} />),
  paint(mark, state, _memory, {ramp, signal, pitch, cursor, id}) {
    const hue = state.selected ? signal : ramp;
    if (mark.kind === 'cell') {
      const {x, y, width: w, height: h} = mark;
      const k = stepOf(mark.level ?? 0);
      const ring = state.active ? `color-mix(in oklab, currentColor ${SOLID.ring}%, transparent)` : state.selected && !k ? signal.body : null;
      return (
        <g key={mark.id} shapeRendering="auto">
          <rect x={x} y={y} width={w} height={h} rx={SOLID.radius} fill={tileFill(k, hue)} />
          {ring && <rect x={x + 0.5} y={y + 0.5} width={w - 1} height={h - 1} rx={SOLID.radius - 0.5} fill="none" stroke={ring} />}
        </g>
      );
    }
    if (mark.kind === 'area') {
      // The active day's slice lifts one step, clipped to the area.
      const day = cursor?.active ?? null;
      const pts = mark.points;
      const half = pts && pts.length > 1 ? (pts[1][0] - pts[0][0]) / 2 : 0;
      return (
        <g key={mark.id}>
          <path d={mark.path} fill={hue.shadow} />
          {day !== null && pts?.[day] && (
            <>
              <clipPath id={`${id}-solid`}>
                <path d={mark.path} />
              </clipPath>
              <rect clipPath={`url(#${id}-solid)`} x={Math.max(pts[0][0], pts[day][0] - half)} y={mark.y - pitch} width={half * 2} height={mark.base - mark.y + pitch} fill={`color-mix(in oklab, ${hue.shadow}, ${hue.body} 45%)`} />
            </>
          )}
        </g>
      );
    }
    if (mark.kind === 'stroke') return <path key={mark.id} d={mark.path} fill="none" stroke={hue.light} strokeWidth={pitch} strokeLinejoin="round" />;
    if (mark.height <= 0) return null;
    const body = state.active ? hue.light : state.dimmed ? hue.shadow : hue.body;
    return (
      <g key={mark.id}>
        <rect x={mark.x} y={mark.y} width={mark.width} height={mark.height} fill={body} />
        <rect x={mark.x} y={mark.y} width={mark.width} height={Math.min(pitch, mark.height)} fill={hue.highlight} />
      </g>
    );
  },
};
