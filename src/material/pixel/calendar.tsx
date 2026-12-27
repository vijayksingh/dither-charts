import type {ReactNode} from 'react';
import {stepOf, SWATCH, type Painter, type Ramp} from '../types';
import {initWaves, lighter, lightOver, mix, PIXEL, SIZE, sourceOf, stepWaves, type Waves} from './base';

/* ─────────────────────────────────────────────────────────
 * PIXEL · CELLS (demo/prototypes/heatmap.html, round 3)
 *
 * Each day a sprite of 6×6 visible pixels in one flat tone, four steps;
 * from step 2 up ONE lit block of 2×2 at the top-left, where the light lands (it
 * also shows the pixel scale on every tile). An empty day is one dim socket
 * block. The pointer light crosses the calendar, multiplied by each
 * surface's ALBEDO, so a ripple never lifts a low day to a high day's tone.
 * ───────────────────────────────────────────────────────── */

const P = SIZE;
/** The lit corner and an empty day's socket: two pixels a side. */
const B = P * 2;

/** A cell's flat tone by step: lifted off the ground at step 1, so low days stay crisp. */
const cellTone = (k: number, r: Ramp) => [PIXEL.socket, mix(r.shadow, r.body, 40), r.body, mix(r.body, r.light, 50), r.light][k];

export const calendar: Painter<unknown, Waves> = {
  shapes: ['cell'],

  // One pixel per step, centred in its slot.
  legend: (levels, {ramp}) =>
    levels.map((l, i) => <rect key={i} x={i * SWATCH.step + (SWATCH.size - B) / 2} y={(SWATCH.size - B) / 2} width={B} height={B} fill={cellTone(stepOf(l), ramp)} />),

  initGroup: initWaves,
  stepGroup: (marks, states, _memories, g, ctx) => stepWaves(g, sourceOf(marks, states, ctx), ctx),

  paintGroup(marks, states, _memories, _nodes, ctx, g) {
    const {lit, light, glowing} = lighter(sourceOf(marks, states, ctx), g, ctx);
    const sprites: ReactNode[] = [];

    marks.forEach((mark, i) => {
      const k = stepOf(mark.level ?? 0);
      const hue = states[i].selected ? ctx.signal : ctx.ramp;
      const {x, y, id} = mark;
      const n = PIXEL.sprite;
      if (!k) {
        const at = (n * P - B) / 2; // the middle block
        sprites.push(<rect key={id} x={x + at} y={y + at} width={B} height={B} fill={states[i].selected ? hue.body : PIXEL.socket} />);
        if (glowing) for (let c = 0; c < 4; c++) lit(x + at + ((c % 2) + 0.5) * P, y + at + ((c >> 1) + 0.5) * P, `${id}l${c}`, PIXEL.albedo[0]);
        return;
      }
      const tone = cellTone(k, hue);
      sprites.push(<rect key={id} x={x} y={y} width={n * P} height={n * P} fill={tone} />);
      if (k > 1) sprites.push(<rect key={`${id}t`} x={x} y={y} width={B} height={B} fill={mix(tone, hue.highlight, PIXEL.litPixel)} />);
      if (glowing) for (let c = 0; c < n * n; c++) lit(x + ((c % n) + 0.5) * P, y + (((c / n) | 0) + 0.5) * P, `${id}l${c}`, PIXEL.albedo[k]);
    });

    return lightOver(sprites, light);
  },
};
