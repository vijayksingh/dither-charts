import type {Painter} from '../types';

/** Lines: a flat area whose active day's slice lifts one step, under a stroke in light. */
export const line: Painter = {
  shapes: ['area', 'stroke'],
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
    return <path key={mark.id} d={mark.path} fill="none" stroke={hue.light} strokeWidth={pitch} strokeLinejoin="round" />;
  },
};
