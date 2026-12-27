import type {ReactNode} from 'react';
import {angleAt, DIM, LIFT, SIGNAL_TONE, toneOf} from '../sector';
import type {Painter} from '../types';
import {initWaves, lighter, lightOver, SIZE, sourceOf, stepWaves, type Waves} from './base';

/* ─────────────────────────────────────────────────────────
 * PIXEL · DONUT (demo/prototypes/donut.html)
 *
 * A pixel-art ring: a pixel belongs to the segment its centre falls in, and
 * rims are shaded by the sides they leave open to the light. Segments part
 * along the pixels' own edges with a thin seam, so the ring stays whole (the
 * prototype left out whole pixels, which read as breaks).
 * ───────────────────────────────────────────────────────── */

const P = SIZE;
const SHADE = 0.08;
const SEAM = 2;

export const donut: Painter<null, Waves> = {
  shapes: ['sector'],
  initGroup: initWaves,
  stepGroup: (marks, states, _memories, g, ctx) => stepWaves(g, sourceOf(marks, states, ctx), ctx),

  paintGroup(marks, states, _memories, _nodes, ctx, g) {
    const arcs = marks.map((m) => m.arc!);
    const {cx, cy, inner, outer} = arcs[0];
    // Radii half a pixel off the grid give even steps round the circle.
    const far = Math.floor(outer / P) - 0.5;
    const near = Math.floor(inner / P) - 0.5;
    const n = Math.ceil(far);
    const dist = (i: number, j: number) => Math.hypot(i + 0.5, j + 0.5);
    const owner = (i: number, j: number) => {
      const d = dist(i, j);
      if (d < near || d > far) return -1;
      const a = angleAt(i + 0.5, j + 0.5);
      return arcs.findIndex((s) => a >= s.from && a < s.to);
    };
    const {lit, light, glowing} = lighter(sourceOf(marks, states, ctx), g, ctx);
    const paths = new Map<string, string>();
    for (let j = -n; j < n; j++) {
      for (let i = -n; i < n; i++) {
        const k = owner(i, j);
        if (k < 0) continue;
        const state = states[k];
        // Open sides: past the outer rim, or into the hole. The hole's rim is lit from the other side.
        const outside = (u: number, v: number) => dist(i + u, j + v) > far;
        const hole = (u: number, v: number) => dist(i + u, j + v) < near;
        const toLight = outside(-1, 0) || outside(0, -1) || hole(1, 0) || hole(0, 1);
        const away = outside(1, 0) || outside(0, 1) || hole(-1, 0) || hole(0, -1);
        const shade = toLight === away ? 0 : toLight ? SHADE : -SHADE;
        const tone = (state.selected ? SIGNAL_TONE : (marks[k].tone ?? 0.6)) + shade + (state.active ? LIFT : state.dimmed ? DIM : 0);
        const fill = toneOf(state.selected ? ctx.signal : ctx.ramp, tone);
        // The seam: cut from the right and bottom of a pixel whose neighbour is another segment.
        const right = owner(i + 1, j);
        const below = owner(i, j + 1);
        const w = right >= 0 && right !== k ? P - SEAM : P;
        const h = below >= 0 && below !== k ? P - SEAM : P;
        paths.set(fill, `${paths.get(fill) ?? ''}M${cx + i * P} ${cy + j * P}h${w}v${h}h${-w}z`);
        if (glowing) lit(cx + (i + 0.5) * P, cy + (j + 0.5) * P, `${i},${j}`);
      }
    }
    const ring: ReactNode[] = [...paths].map(([fill, d]) => <path key={fill} d={d} fill={fill} />);
    return lightOver(ring, light);
  },
};
