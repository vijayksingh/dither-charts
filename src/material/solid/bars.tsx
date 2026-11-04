import type {Painter} from '../types';

/** Columns: a flat body under a one-cell highlight cap. Active lifts to light, dimmed falls to shadow. */
export const bars: Painter = {
  shapes: ['column'],
  paint(mark, state, _memory, {ramp, signal, pitch}) {
    const hue = state.selected ? signal : ramp;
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
