import type {ReactNode} from 'react';
import {angleAt, DIM, FACE, LIFT, toneOf, veil} from '../sector';
import type {Painter} from '../types';
import {initWaves, lighter, lightOver, SIZE, sourceOf, stepWaves, type Waves} from './base';

/* ─────────────────────────────────────────────────────────
 * PIXEL · DONUT (demo/prototypes/donut-r2.html, 3 · Raised)
 *
 * A pixel-art ring, one ramp per segment: a pixel belongs to the segment its
 * centre falls in, and rims are shaded by the sides they leave open to the
 * light. Below each segment stands a wall one pixel tall. Segments part along
 * the pixels' own edges with a thin seam, and move by whole pixels.
 * ───────────────────────────────────────────────────────── */

const P = SIZE;
const SHADE = 0.12;
const SEAM = 2;

export const donut: Painter<null, Waves> = {
  shapes: ['sector'],
  initGroup: initWaves,
  stepGroup: (marks, states, _memories, g, ctx) => stepWaves(g, sourceOf(marks, states, ctx), ctx),

  paintGroup(marks, states, _memories, _nodes, ctx, g) {
    const arcs = marks.map((m) => m.arc!);
    const {cx, cy, inner} = arcs[0];
    // Radii half a pixel off the grid give even steps round the circle.
    const fars = arcs.map((a) => Math.floor(a.outer / P) - 0.5);
    const far = Math.max(...fars);
    const near = Math.floor(inner / P) - 0.5;
    const n = Math.ceil(far);
    const dist = (i: number, j: number) => Math.hypot(i + 0.5, j + 0.5);
    const owner = (i: number, j: number) => {
      const d = dist(i, j);
      if (d < near || d > far) return -1;
      const a = angleAt(i + 0.5, j + 0.5);
      const k = arcs.findIndex((s) => a >= s.from && a < s.to);
      return k >= 0 && d > fars[k] ? -1 : k;
    };
    const {lit, light, glowing} = lighter(sourceOf(marks, states, ctx), g, ctx);
    const step = (v: number) => Math.round(v / P) * P;
    const segments = marks.map((mark, k) => ({ramp: mark.ramp ?? ctx.ramp, x: cx + step(arcs[k].dx), y: cy + step(arcs[k].dy), wall: arcs[k].depth < 1 ? 0 : Math.max(P, step(arcs[k].depth)), veil: mark.texture ? veil(mark.ramp ?? ctx.ramp, states[k]) : null, body: '', faces: new Map<string, string>()}));
    for (let j = -n; j < n; j++) {
      for (let i = -n; i < n; i++) {
        const k = owner(i, j);
        if (k < 0) continue;
        const s = segments[k];
        // Open sides: past the outer rim, or into the hole. The hole's rim is lit from the other side.
        const outside = (u: number, v: number) => dist(i + u, j + v) > fars[k];
        const hole = (u: number, v: number) => dist(i + u, j + v) < near;
        const toLight = outside(-1, 0) || outside(0, -1) || hole(1, 0) || hole(0, 1);
        const away = outside(1, 0) || outside(0, 1) || hole(-1, 0) || hole(0, -1);
        const tone = FACE + (toLight === away ? 0 : toLight ? SHADE : -SHADE) + (states[k].active ? LIFT : states[k].dimmed ? DIM : 0);
        // The seam: cut from the right and bottom of a pixel whose neighbour is another segment.
        const right = owner(i + 1, j);
        const below = owner(i, j + 1);
        const w = right >= 0 && right !== k ? P - SEAM : P;
        const h = below >= 0 && below !== k ? P - SEAM : P;
        const x = s.x + i * P;
        const y = s.y + j * P;
        const d = `M${x} ${y}h${w}v${h}h${-w}z`;
        const fill = marks[k].texture ?? toneOf(s.ramp, tone);
        s.faces.set(fill, (s.faces.get(fill) ?? '') + d);
        s.body += d;
        if (glowing) lit(x + P / 2, y + P / 2, `${i},${j}`);
      }
    }
    const ring: ReactNode[] = [
      ...segments.filter((s) => s.wall > 0).map((s, k) => <path key={`w${k}`} d={s.body} transform={`translate(0 ${s.wall})`} fill={s.ramp.shadow} />),
      ...segments.map((s, k) => (
        <g key={k}>
          {[...s.faces].map(([fill, d]) => (
            <path key={fill} d={d} fill={fill} />
          ))}
          {s.veil && <path d={s.body} {...s.veil} />}
        </g>
      )),
    ];
    return lightOver(ring, light);
  },
};
