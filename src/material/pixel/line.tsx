import type {ReactNode} from 'react';
import type {Mark, MarkState, Painter, PaintContext, Ramp} from '../types';
import {initWaves, lighter, lightOver, mix, PIXEL, SIZE, sourceOf, stepWaves, type Waves} from './base';

/* ─────────────────────────────────────────────────────────
 * PIXEL · LINES (demo/prototypes/line.html)
 *
 * The line is a stair-stepped pixel path, one column per 8px between days,
 * interpolated; vertical runs split between neighbouring columns; falling
 * runs take one step of shade (they face away from the light). The area
 * fills whole pixels below the line, shaded relative to the form, never in
 * global bands. The line rounds to whole pixels; the label states the exact
 * value. Keyboard focus on a day is a light source like the pointer.
 * ───────────────────────────────────────────────────────── */

const P = SIZE;

const lineTones = (r: Ramp) => ({line: r.light, lineShade: mix(r.light, r.body, 40), body: mix(r.body, r.shadow, 30), left: mix(r.body, r.light, 15), right: mix(r.body, r.shadow, 60), foot: mix(r.body, r.shadow, 65)});

/** The light: the pointer, a focused mark, else the keyboard-focused day on the line. */
function lineSource(marks: readonly Mark[], states: readonly MarkState[], ctx: PaintContext) {
  const source = sourceOf(marks, states, ctx);
  if (source) return source;
  const line = marks.find((m) => m.kind === 'area' && m.points);
  const day = ctx.cursor?.focused ? ctx.cursor.active : null;
  if (line && day !== null && day !== undefined && line.points![day]) return {x: line.points![day][0], y: line.points![day][1]};
  return null;
}

export const line: Painter<unknown, Waves> = {
  // The stroke is the top of the stair-stepped area: both are drawn as a group.
  shapes: ['area', 'stroke'],

  initGroup: initWaves,
  stepGroup: (marks, states, _memories, g, ctx) => stepWaves(g, lineSource(marks, states, ctx), ctx),

  paintGroup(marks, states, _memories, _nodes, ctx, g) {
    const base = ctx.plot.y + ctx.plot.height;
    const {lit, light, glowing} = lighter(lineSource(marks, states, ctx), g, ctx);
    const sprites: ReactNode[] = [];

    for (const mark of marks) {
      if (mark.kind !== 'area' || !mark.points || mark.points.length < 2) continue;
      const pts = mark.points;
      const t = lineTones(ctx.ramp);
      const per = Math.max(1, Math.round((pts[1][0] - pts[0][0]) / P));
      const cols = (pts.length - 1) * per + 1;
      const heights = Array.from({length: cols}, (_, c) => {
        const i = Math.min(pts.length - 2, Math.floor(c / per));
        const u = c / per - i;
        const y = pts[i][1] + (pts[i + 1][1] - pts[i][1]) * u;
        return Math.max(1, Math.round((base - y) / P));
      });
      const lo = heights.map((h) => h - 1);
      const hi = heights.map((h) => h - 1);
      const shade = heights.map(() => new Set<number>());
      // Vertical runs between columns, split between the two neighbours.
      for (let c = 0; c < cols - 1; c++) {
        const a = heights[c];
        const b = heights[c + 1];
        const gap = Math.abs(b - a) - 1;
        if (gap <= 0) continue;
        if (b > a) {
          hi[c] = Math.max(hi[c], a - 1 + Math.ceil(gap / 2));
          lo[c + 1] = Math.min(lo[c + 1], b - 1 - Math.floor(gap / 2));
        } else {
          lo[c] = Math.min(lo[c], a - 1 - Math.floor(gap / 2));
          hi[c + 1] = Math.max(hi[c + 1], b - 1 + Math.ceil(gap / 2));
          for (let r = lo[c]; r < a - 1; r++) shade[c].add(r);
          for (let r = b; r <= hi[c + 1]; r++) shade[c + 1].add(r);
        }
      }
      const left = pts[0][0] - P / 2;
      for (let c = 0; c < cols; c++) {
        const x = left + c * P;
        for (let r = 0; r <= hi[c]; r++) {
          const y = base - (r + 1) * P;
          const fill = r >= lo[c] ? (shade[c].has(r) ? t.lineShade : t.line) : c === 0 ? t.left : c === cols - 1 ? t.right : t.body;
          sprites.push(<rect key={`${mark.id}${c}-${r}`} x={x} y={y} width={P} height={P} fill={fill} />);
          if (r === 0 && r < lo[c]) sprites.push(<rect key={`${mark.id}${c}f`} x={x} y={y + P / 2} width={P} height={P / 2} fill={t.foot} />);
          if (glowing) lit(x + P / 2, y + P / 2, `${mark.id}l${c}-${r}`);
        }
      }
    }

    return lightOver(sprites, light);
  },
};
