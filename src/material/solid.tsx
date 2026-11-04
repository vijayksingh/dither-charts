import {DATA_TRAVEL} from '../engine/travel';
import type {Material} from './types';

/**
 * Solid: flat body, one-cell highlight cap as the value edge. The baseline
 * material and the performance reference (ARCHITECTURE.md).
 */
export const solid: Material = {
  name: 'solid',
  shapes: new Set(['column', 'area', 'stroke']),
  motion: {travel: DATA_TRAVEL},
  paint(mark, state, _memory, {ramp, signal, pitch, cursor, id}) {
    const hue = state.selected ? signal : ramp;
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
