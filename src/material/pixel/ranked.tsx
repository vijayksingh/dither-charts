import type {ReactNode} from 'react';
import type {Painter, Ramp} from '../types';
import {initWaves, lighter, lightOver, mix, SIZE, sourceOf, stepWaves, type Waves} from './base';

/* ─────────────────────────────────────────────────────────
 * PIXEL · RANKED BARS (demo/prototypes/ranked.html)
 *
 * The upright sprite on its side, six pixels thick: a dark foot against
 * the axis, a lit cap with softened corners at the value. The top rows are lit
 * and the bottom rows shaded, each stepping one tone every other pixel, so
 * the grid reads along the whole length. The remainder is a narrower pixel.
 * ───────────────────────────────────────────────────────── */

const P = SIZE;
const ROWS = 6;

function tones(r: Ramp, dim: boolean) {
  const d = (c: string) => (dim ? mix(c, r.shadow, 45) : c);
  return {
    row: [d(mix(r.body, r.light, 30)), d(r.body), d(mix(r.body, r.shadow, 45))],
    alt: [d(mix(r.body, r.light, 14)), null, d(mix(r.body, r.shadow, 62))],
    cap: d(mix(r.body, r.light, 60)),
    foot: d(mix(r.body, r.shadow, 55)),
  };
}

export const ranked: Painter<null, Waves> = {
  shapes: ['bar'],
  initGroup: initWaves,
  stepGroup: (marks, states, _memories, g, ctx) => stepWaves(g, sourceOf(marks, states, ctx), ctx),

  paintGroup(marks, states, _memories, _nodes, ctx, g) {
    const {lit, light, glowing} = lighter(sourceOf(marks, states, ctx), g, ctx);
    const bars: ReactNode[] = [];
    marks.forEach((mark, i) => {
      const t = tones(states[i].selected ? ctx.signal : ctx.ramp, states[i].dimmed && !states[i].active);
      const exact = mark.width / P;
      const whole = Math.floor(exact + 1e-6);
      const part = exact - whole;
      const hasPart = part > 0.05;
      const cols = whole + (hasPart ? 1 : 0);
      if (cols <= 0) return;
      const body = cols - 1; // the last column is the cap
      const capWidth = hasPart ? Math.max(2, Math.round((P * part) / 2) * 2) : P;
      const x0 = mark.x;
      // Whole-pixel steps while the row travels between lanes.
      const top = mark.height / 2 - (ROWS * P) / 2;
      const y0 = ctx.plot.y + Math.round((mark.y - ctx.plot.y) / P) * P + top;
      const out: ReactNode[] = [];
      for (let r = 0; r < ROWS; r++) {
        const y = y0 + r * P;
        if (body > 0) out.push(<rect key={`f${r}`} x={x0} y={y} width={P} height={P} fill={t.foot} />);
        if (body > 1) out.push(<rect key={`b${r}`} x={x0 + P} y={y} width={(body - 1) * P} height={P} fill={t.row[r >> 1]} />);
        const alt = t.alt[r >> 1];
        if (alt) {
          let d = '';
          for (let c = r % 2 ? 2 : 1; c < body; c += 2) d += `M${x0 + c * P} ${y}h${P}v${P}h${-P}z`;
          if (d) out.push(<path key={`a${r}`} d={d} fill={alt} />);
        }
        out.push(<rect key={`c${r}`} x={x0 + body * P} y={y} width={capWidth} height={P} fill={t.cap} opacity={r > 0 && r < ROWS - 1 ? undefined : 0.5} />);
        if (glowing) for (let c = 0; c < cols - (hasPart ? 1 : 0); c++) lit(x0 + c * P + P / 2, y + P / 2, `${mark.id}l${r}-${c}`);
      }
      bars.push(<g key={mark.id}>{out}</g>);
    });
    return lightOver(bars, light);
  },
};
