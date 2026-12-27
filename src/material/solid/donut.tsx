import {DIM, FACE, LIFT, sectorPath, toneOf, veil} from '../sector';
import type {Painter} from '../types';

const GAP = 4;

/** Donut: each segment a flat face in its own ramp, on a wall in the same ramp's shadow. */
export const donut: Painter = {
  shapes: ['sector'],
  // Faces are drawn after every wall, so no wall covers a neighbour's face.
  paintGroup(marks, states, _memories, _nodes, ctx) {
    const segments = marks.flatMap((mark, i) => {
      const arc = mark.arc!;
      const d = sectorPath(arc, GAP);
      if (!d) return [];
      const hue = mark.ramp ?? ctx.ramp;
      return [{id: mark.id, d, hue, at: `translate(${arc.dx} ${arc.dy})`, arc, fill: mark.texture ?? toneOf(hue, FACE + (states[i].active ? LIFT : states[i].dimmed ? DIM : 0)), over: mark.texture ? veil(hue, states[i]) : null}];
    });
    return (
      <g shapeRendering="auto">
        {segments.map(({id, d, hue, arc}) =>
          Array.from({length: Math.ceil(arc.depth)}, (_, s) => <path key={`${id}${s}`} d={d} transform={`translate(${arc.dx} ${arc.dy + arc.depth - s})`} fill={hue.shadow} />),
        )}
        {segments.map(({id, d, at, fill, over}) => (
          <g key={id} transform={at}>
            <path d={d} fill={fill} />
            {over && <path d={d} {...over} />}
          </g>
        ))}
      </g>
    );
  },
  paint: () => null,
};
