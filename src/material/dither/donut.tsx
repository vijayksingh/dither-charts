import type {ReactNode} from 'react';
import {angleAt, DIM, LIFT, SIGNAL_TONE, TAU, type Arc} from '../sector';
import type {Mark, Painter} from '../types';
import {clamp, glowOf, scaleFor, stepGlow, type Glow} from './base';

/* ─────────────────────────────────────────────────────────
 * DITHER · DONUT (demo/prototypes/donut.html)
 *
 * Segments are windows onto one field lit from the top-left, a tone step
 * apart. The outer rim is lit toward the light and shaded away from it; the
 * inner rim is the reverse. Every edge, gap and rim lands on the cell grid.
 * The segment under the pointer lifts and shows a shadow side, which steps
 * back through the afterglow.
 * ───────────────────────────────────────────────────────── */

const RING = {field: 0.08, rim: 0.18, rimWidth: 4, gap: 4, depth: 2};

interface Cell {
  x: number;
  y: number;
  k: number;    // index into the marks
  shade: number;
}
interface Cells {
  key: string;
  cells: Cell[];
}

/** Every cell of the ring: the segment it is in, and how the light falls on it. */
function cellsOf(marks: readonly Mark[], arcs: readonly Arc[], p: number): Cell[] {
  const {cx, cy, inner, outer} = arcs[0];
  const out: Cell[] = [];
  const n = Math.ceil(outer / p);
  const toLight = -Math.SQRT1_2;
  for (let j = -n; j < n; j++) {
    for (let i = -n; i < n; i++) {
      const dx = (i + 0.5) * p;
      const dy = (j + 0.5) * p;
      const d = Math.hypot(dx, dy);
      if (d < inner || d > outer) continue;
      const a = angleAt(dx, dy);
      const k = arcs.findIndex((s) => a >= s.from && a < s.to);
      if (k < 0) continue;
      const alone = marks.length === 1 || arcs[k].to - arcs[k].from >= TAU - 1e-3;
      if (!alone && Math.min(a - arcs[k].from, arcs[k].to - a) * d < RING.gap / 2) continue;
      const facing = (toLight * (dx + dy)) / d;
      let shade = (-RING.field * (dx + dy)) / (Math.SQRT2 * outer);
      if (outer - d < RING.rimWidth) shade += RING.rim * facing;
      if (d - inner < RING.rimWidth) shade -= RING.rim * facing;
      out.push({x: cx + i * p, y: cy + j * p, k, shade});
    }
  }
  return out;
}

export const donut: Painter<Glow, Cells> = {
  shapes: ['sector'],
  init: () => ({}),
  step: (_mark, state, memory, ctx) => stepGlow(state, memory, ctx),
  initGroup: () => ({key: '', cells: []}),

  paintGroup(marks, states, memories, _nodes, ctx, group) {
    const {pitch: p, tick} = ctx;
    const arcs = marks.map((m) => m.arc!);
    const key = `${p}|${arcs.map((a) => `${a.cx},${a.from.toFixed(4)},${a.to.toFixed(4)}`).join()}`;
    if (group.key !== key) {
      group.key = key;
      group.cells = cellsOf(marks, arcs, p);
    }
    const looks = marks.map((mark, i) => {
      const glow = glowOf(memories[i], tick);
      const ramp = states[i].selected ? ctx.signal : ctx.ramp;
      const lift = states[i].dimmed && !states[i].active ? DIM : glow * LIFT;
      return {ramp, scale: scaleFor(ctx.defs(ramp), ramp, p), tone: (states[i].selected ? SIGNAL_TONE : (mark.tone ?? 0.6)) + lift, depth: Math.round(glow * RING.depth) * p};
    });

    // Runs of cells with one fill become one path per fill.
    const paths = new Map<string, string>();
    const shadows = new Map<string, string>();
    let run: {fill: string; x: number; y: number; w: number} | null = null;
    const flush = () => {
      if (run) paths.set(run.fill, `${paths.get(run.fill) ?? ''}M${run.x} ${run.y}h${run.w}v${p}h${-run.w}z`);
      run = null;
    };
    for (const c of group.cells) {
      const look = looks[c.k];
      // Tones are on the ramp's five stops; the dither scale starts at the second.
      const fill = look.scale.fill(clamp(((look.tone + c.shade) * 4 - 1) / 3));
      if (run && run.fill === fill && run.y === c.y && run.x + run.w === c.x) run.w += p;
      else {
        flush();
        run = {fill, x: c.x, y: c.y, w: p};
      }
      if (look.depth) shadows.set(look.ramp.shadow, `${shadows.get(look.ramp.shadow) ?? ''}M${c.x + look.depth} ${c.y + look.depth}h${p}v${p}h${-p}z`);
    }
    flush();
    const draw = (map: Map<string, string>, prefix: string): ReactNode[] => [...map].map(([fill, d]) => <path key={prefix + fill} d={d} fill={fill} />);
    return (
      <g>
        {draw(shadows, 's')}
        {draw(paths, 'c')}
      </g>
    );
  },
};
