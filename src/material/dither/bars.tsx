import type {ReactNode} from 'react';
import type {Painter, PaintContext} from '../types';
import {clamp, DITHER, lookOf, scaleFor, stepGlow, toneAt, windows, type Glow} from './base';

/* ─────────────────────────────────────────────────────────
 * DITHER · COLUMNS
 *
 * Paint
 *   window   each column's settled body is a window onto the light field
 *   form     a highlight cap with fine texture (the value edge) and a
 *            shadow side: a short oblique extrusion (C-2)
 *
 * Personality (ticks at 15fps)
 *   arrive   rows a growing mark reveals start sparse and fill in over
 *            DITHER.fillTicks, in Bayer order
 *   glow     the shared afterglow (base)
 * ───────────────────────────────────────────────────────── */

export interface DitherMemory extends Glow {
  rows: number;
  /** Tick each row was revealed at, by row index from the base. */
  revealed: number[];
}

/** Rows still filling in: the lowest fresh row and above. */
function firstFresh(memory: DitherMemory, tick: number) {
  for (let r = 0; r < memory.rows; r++) if (tick - memory.revealed[r] < DITHER.fillTicks) return r;
  return memory.rows;
}

export const bars: Painter<DitherMemory> = {
  shapes: ['column'],

  // rows -1: not yet stepped. The first step settles the mark, so the first frame is the rest frame (SSR).
  init: () => ({rows: -1, revealed: []}),

  step(mark, state, memory, ctx) {
    const rows = Math.max(0, Math.floor(mark.height / ctx.pitch));
    const settle = memory.rows < 0 || ctx.reduced;
    for (let r = Math.max(0, memory.rows); r < rows; r++) memory.revealed[r] = settle ? -Infinity : ctx.tick;
    memory.revealed.length = Math.max(rows, 0);
    memory.rows = rows;
    const filling = firstFresh(memory, ctx.tick) < rows;
    const glowing = stepGlow(state, memory, ctx);
    return filling || glowing;
  },

  paint(mark, state, memory, ctx) {
    const {ramp, lift} = lookOf(state, memory, ctx);
    if (mark.height <= 0.5) return null;
    const {pitch, plot} = ctx;
    const d = DITHER.depth;
    const scale = scaleFor(ctx.defs(ramp), ramp, pitch);
    const plotRows = plot.height / pitch;
    const {x, y: top, width: w, base} = mark;

    // Fresh rows: drawn per mark until they have filled in.
    const fresh: ReactNode[] = [];
    for (let r = firstFresh(memory, ctx.tick); r < memory.rows; r++) {
      const p = Math.min(1, (ctx.tick - memory.revealed[r]) / DITHER.fillTicks);
      const amount = DITHER.freshFrom + (1 - DITHER.freshFrom) * p;
      fresh.push(<rect key={r} x={x} y={base - (r + 1) * pitch} width={w} height={pitch} fill={scale.fill(clamp(toneAt(r, plotRows) * amount + lift))} />);
    }
    // The partial row under the cap takes the field tone at the cap.
    const partial = mark.height - memory.rows * pitch;
    const cap = `M${x} ${top}l${d} ${-d}h${w}l${-d} ${d}Z`;

    return (
      <g key={mark.id}>
        <path d={`M${x + w} ${top}l${d} ${-d}V${base - d}l${-d} ${d}Z`} fill={ramp.shadow} />
        {fresh}
        {partial > 0 && <rect x={x} y={top} width={w} height={partial} fill={scale.fill(clamp(toneAt(memory.rows, plotRows) + lift))} />}
        <path d={cap} fill={ramp.highlight} />
        <path d={cap} fill={`url(#${ctx.defs(ramp)}-fine)`} />
      </g>
    );
  },

  paintGroup(marks, states, memories, nodes, ctx: PaintContext) {
    // Settled rows are windows onto the shared field; fresh rows and the form are each mark's own nodes.
    const bodies = marks.flatMap((mark, i) => {
      const settled = firstFresh(memories[i], ctx.tick) * ctx.pitch;
      if (settled <= 0) return [];
      return [{look: lookOf(states[i], memories[i], ctx), body: <rect key={mark.id} x={mark.x} y={mark.base - settled} width={mark.width} height={settled} />}];
    });
    return (
      <>
        {windows(bodies, ctx)}
        {nodes}
      </>
    );
  },
};
