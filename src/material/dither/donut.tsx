import type {ReactNode} from 'react';
import {snap} from '../../dither';
import {angleAt, DIM, FACE, LIFT, TAU, toneOf, veil, type Arc} from '../sector';
import type {Mark, Painter} from '../types';
import {clamp, glowOf, scaleFor, stepGlow, type Glow} from './base';

/* ─────────────────────────────────────────────────────────
 * DITHER · DONUT (demo/prototypes/donut-r2.html, 3 · Raised)
 *
 * Each segment is a thick piece in its own ramp, the ring's answer to the
 * column's prism: a face lit from the top-left, bright toward its outer rim,
 * and a wall in shadow below it. Every edge and gap lands on the cell grid,
 * and dots stay on the page's grid while a segment moves.
 * ───────────────────────────────────────────────────────── */

const RING = {field: 0.12, bow: 0.16, rim: 0.22, rimWidth: 3, gap: 4};

interface Cell {
  x: number; // px from the ring's centre
  y: number;
  k: number; // index into the marks
  shade: number;
  /** 1 on a rim cell facing the light, else 0: the only light a texture shows. */
  edge: number;
}
interface Cells {
  key: string;
  cells: Cell[];
}

/** Every cell of the ring at rest: the segment it is in, and how the light falls on it. */
function cellsOf(marks: readonly Mark[], arcs: readonly Arc[], p: number): Cell[] {
  const {inner} = arcs[0];
  const out: Cell[] = [];
  const reach = Math.max(...arcs.map((a) => a.outer));
  const n = Math.ceil(reach / p);
  for (let j = -n; j < n; j++) {
    for (let i = -n; i < n; i++) {
      const dx = (i + 0.5) * p;
      const dy = (j + 0.5) * p;
      const d = Math.hypot(dx, dy);
      if (d < inner || d > reach) continue;
      const a = angleAt(dx, dy);
      const k = arcs.findIndex((s) => a >= s.from && a < s.to);
      if (k < 0 || d > arcs[k].outer) continue;
      const {outer} = arcs[k];
      const alone = marks.length === 1 || arcs[k].to - arcs[k].from >= TAU - 1e-3;
      if (!alone && Math.min(a - arcs[k].from, arcs[k].to - a) * d < RING.gap / 2) continue;
      const facing = (-Math.SQRT1_2 * (dx + dy)) / d; // 1 toward the light, -1 away
      let shade = (RING.field * facing * d) / outer + RING.bow * ((d - inner) / (outer - inner) - 0.5);
      if (outer - d < RING.rimWidth) shade += RING.rim * facing;
      if (d - inner < RING.rimWidth) shade -= RING.rim * facing;
      const edge = (outer - d < p && facing > 0.25) || (d - inner < p && facing < -0.25) ? 1 : 0;
      out.push({x: i * p, y: j * p, k, shade, edge});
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
    const key = `${p}|${arcs.map((a) => `${a.from.toFixed(4)},${a.to.toFixed(4)},${a.outer.toFixed(1)}`).join()}`;
    if (group.key !== key) {
      group.key = key;
      group.cells = cellsOf(marks, arcs, p);
    }
    const looks = marks.map((mark, i) => {
      const ramp = mark.ramp ?? ctx.ramp;
      const {cx, cy, dx, dy, depth} = arcs[i];
      const lift = states[i].dimmed && !states[i].active ? DIM : glowOf(memories[i], tick) * LIFT;
      return {ramp, texture: mark.texture, rim: toneOf(ramp, 0.86), veil: mark.texture ? veil(ramp, states[i]) : null, scale: scaleFor(ctx.defs(ramp), ramp, p), tone: FACE + lift, x: snap(cx + dx, p), y: snap(cy + dy, p), steps: Math.round(depth / p), faces: new Map<string, string>(), body: ''};
    });

    // Runs of cells with one fill become one path per fill, segment by segment.
    let run: {k: number; fill: string; x: number; y: number; w: number} | null = null;
    const flush = () => {
      if (!run) return;
      const look = looks[run.k];
      const d = `M${look.x + run.x} ${look.y + run.y}h${run.w}v${p}h${-run.w}z`;
      look.faces.set(run.fill, (look.faces.get(run.fill) ?? '') + d);
      look.body += d;
      run = null;
    };
    for (const c of group.cells) {
      const look = looks[c.k];
      // Tones are on the ramp's five stops; the dither scale starts at the second.
      const fill = look.texture ? (c.edge ? look.rim : look.texture) : look.scale.fill(clamp(((look.tone + c.shade) * 4 - 1) / 3));
      if (run && run.k === c.k && run.fill === fill && run.y === c.y && run.x + run.w === c.x) run.w += p;
      else {
        flush();
        run = {k: c.k, fill, x: c.x, y: c.y, w: p};
      }
    }
    flush();

    // Walls first, so no segment's wall covers another's face. The bottom step is the deepest tone.
    const walls: ReactNode[] = looks.flatMap(({ramp, steps, body}, k) =>
      Array.from({length: steps}, (_, s) => <path key={`${k}w${s}`} d={body} transform={`translate(0 ${(steps - s) * p})`} fill={s === 0 ? ramp.deep : ramp.shadow} />),
    );
    return (
      <g>
        {walls}
        {looks.map(({faces, veil: over, body}, k) => (
          <g key={k}>
            {[...faces].map(([fill, d]) => (
              <path key={fill} d={d} fill={fill} />
            ))}
            {over && <path d={body} {...over} />}
          </g>
        ))}
      </g>
    );
  },
};
