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
  paint(mark, state, _memory, {ramp, signal, pitch}) {
    const hue = state.selected ? signal : ramp;
    if (mark.kind === 'area') return <path key={mark.id} d={mark.path} fill={hue.shadow} />;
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
