import type {ReactNode} from 'react';
import {snap} from '../../dither';
import type {Painter} from '../types';
import {clamp, DITHER, lookOf, scaleFor, stepGlow, type Glow} from './base';

/* ─────────────────────────────────────────────────────────
 * DITHER · RANKED BARS (demo/prototypes/ranked.html)
 *
 * The column's prism on its side; the light does not turn. The narrow top
 * face is lit and the value end is in shadow. Every row has the same field,
 * lit across the bar's thickness, so tone never stands for rank.
 *
 *   arrive   cells a growing bar reveals start sparse and fill in over
 *            DITHER.fillTicks
 *   glow     the shared afterglow (base)
 * ───────────────────────────────────────────────────────── */

// Tones on the scale's four stops (shadow → highlight).
const ROW = {depth: 3, height: 18, top: 0.52, foot: 0.15, face: 0.65};

interface RankedMemory extends Glow {
  end: number;
  fresh: {a: number; b: number; tick: number}[];
}

export const ranked: Painter<RankedMemory> = {
  shapes: ['bar'],
  // end -1: not yet stepped. The first step settles the bar (SSR).
  init: () => ({end: -1, fresh: []}),

  step(mark, state, m, ctx) {
    const end = snap(mark.x + mark.width, ctx.pitch);
    if (m.end < 0 || ctx.reduced) m.fresh = [];
    else if (end > m.end) {
      const last = m.fresh[m.fresh.length - 1];
      if (last?.tick === ctx.tick) last.b = end;
      else m.fresh.push({a: m.end, b: end, tick: ctx.tick});
    } else if (end < m.end) m.fresh = m.fresh.filter((s) => s.a < end).map((s) => ({...s, b: Math.min(s.b, end)}));
    m.end = end;
    m.fresh = m.fresh.filter((s) => ctx.tick - s.tick < DITHER.fillTicks);
    const glowing = stepGlow(state, m, ctx);
    return m.fresh.length > 0 || glowing;
  },

  paint(mark, state, m, ctx) {
    const {pitch, tick} = ctx;
    const {ramp, lift} = lookOf(state, m, ctx);
    const scale = scaleFor(ctx.defs(ramp), ramp, pitch);
    const {depth: d, height: h} = ROW;
    const x0 = mark.x;
    const xe = m.end;
    const y = snap(mark.y + (mark.height - h - d) / 2 + d, pitch);
    if (xe - x0 < 1) return null;
    const settled = m.fresh.length ? m.fresh[0].a : xe;
    const cells = h / pitch;
    const rows: ReactNode[] = [];
    for (let k = 0; k < cells; k++) {
      const tone = ROW.top - (ROW.top - ROW.foot) * (k / (cells - 1));
      if (settled > x0) rows.push(<rect key={k} x={x0} y={y + k * pitch} width={settled - x0} height={pitch} fill={scale.fill(clamp(tone + lift))} />);
      m.fresh.forEach((s, i) => {
        const amount = DITHER.freshFrom + (1 - DITHER.freshFrom) * ((tick - s.tick) / DITHER.fillTicks);
        rows.push(<rect key={`${k}f${i}`} x={s.a} y={y + k * pitch} width={s.b - s.a} height={pitch} fill={scale.fill(clamp(tone * amount + lift))} />);
      });
    }
    return (
      <g key={mark.id}>
        {rows}
        <path d={`M${xe} ${y}l${d} ${-d}v${h}l${-d} ${d}Z`} fill={ramp.shadow} />
        <path d={`M${x0} ${y}l${d} ${-d}H${xe + d}l${-d} ${d}Z`} fill={scale.fill(clamp(ROW.face + lift))} />
      </g>
    );
  },
};
