import type {Painter} from '../types';

const HEIGHT = 20;

/** Ranked bars: a flat body with a one-cell highlight at the value end. */
export const ranked: Painter = {
  shapes: ['bar'],
  paint(mark, state, _memory, {ramp, signal, pitch}) {
    if (mark.width <= 0.5) return null;
    const hue = state.selected ? signal : ramp;
    const y = mark.y + (mark.height - HEIGHT) / 2;
    const body = state.active ? hue.light : state.dimmed ? `color-mix(in oklab, ${hue.body}, ${hue.shadow} 45%)` : hue.body;
    const cap = Math.min(pitch, mark.width);
    return (
      <g key={mark.id}>
        <rect x={mark.x} y={y} width={mark.width} height={HEIGHT} fill={body} />
        <rect x={mark.x + mark.width - cap} y={y} width={cap} height={HEIGHT} fill={hue.highlight} />
      </g>
    );
  },
};
