import {DIM, LIFT, polar, sectorPath, SIGNAL_TONE, toneOf} from '../sector';
import type {Painter} from '../types';

const GAP = 4;
const CAP = 2;

/** Donut: one flat tone per segment, and a lighter cap on its value edge, the clockwise end. */
export const donut: Painter = {
  shapes: ['sector'],
  paint(mark, state, _memory, {ramp, signal}) {
    const arc = mark.arc!;
    const d = sectorPath(arc, GAP);
    if (!d) return null;
    const hue = state.selected ? signal : ramp;
    const tone = (state.selected ? SIGNAL_TONE : (mark.tone ?? 0.6)) + (state.active ? LIFT : state.dimmed ? DIM : 0);
    const {inner, outer, to} = arc;
    const at = (px: number, r: number) => polar(arc, to - Math.asin(px / r), r).join(' ');
    return (
      <g key={mark.id} shapeRendering="auto">
        <path d={d} fill={toneOf(hue, tone)} />
        <path d={`M${at(GAP / 2 + CAP, outer)}L${at(GAP / 2, outer)}L${at(GAP / 2, inner)}L${at(GAP / 2 + CAP, inner)}Z`} fill={toneOf(hue, tone + 0.2)} />
      </g>
    );
  },
};
