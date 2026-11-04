import type {ReactNode} from 'react';
import {stepSprings, type SpringConfig} from '../engine/spring';
import type {Mark, MarkState, Material, PaintContext} from './types';

/* ─────────────────────────────────────────────────────────
 * GOOEY MATERIAL (docs/materials/GOOEY.md)
 *
 * Bars are lit liquid standing in a pool. Layers, bottom to top:
 *   face    bars, pool and bridges in one blur→threshold goo. Light is
 *           built on the MERGED silhouette, so it follows every neck and
 *           bridge (after liquid-gooey's shadow stack, docs/research/GOOEY.md):
 *           a top-left rim in the highlight (one light, M-4), a bottom
 *           rim in the shade, and a soft drop shadow for lift
 *   signal  the selected bar's colour, the travelling blob, the drop
 *   crisp   the exact value edge: the liquid wobbles, the number never
 *
 * Behaviours (each an option, all on by default)
 *   morph   heads lead on a stiff spring; bodies follow on a soft one,
 *           GOOEY.stagger apart, so bars stretch, overshoot and settle
 *   melt    selection runs across the pool as a blob: the leading edge
 *           first, the trailing edge GOOEY.trailLag later; a drop left
 *           at the old bar pinches off over GOOEY.dropMelt
 *   bend    the active bar swells; its neighbours lean in; feet bridge
 *   merge   one pool along the baseline; zero bars sink into it
 * ───────────────────────────────────────────────────────── */

export const GOOEY = {
  blur: 6,            // px goo reach
  contrast: 18,       // alpha threshold slope; intercept = 0.5 - contrast × 5/12
  pool: 6,            // px pool depth
  rim: [1.5, 2.5],    // px the light rim's width: from the left, from the top
  shade: 2,           // px the bottom rim
  lift: 'drop-shadow(0 4px 6px rgb(0 0 0 / 0.28))', // CSS, not SVG: cheap on Safari
  swell: 5,           // px the active bar widens
  lean: 3,            // px neighbours' heads lean toward it
  bridge: 12,         // px feet bridge height at full bend
  stagger: 40,        // ms between bars' bodies
  trailLag: 35,       // ms the blob's trailing edge waits
  dropMelt: 340,      // ms for the left-behind drop to pinch off
  dropEnd: 0.35,      // the drop's final scale
  blob: 14,           // px blob height above the pool
  maxMarks: 60,       // above this, no filter: geometry only
};

export interface GooeyOptions {
  morph?: boolean;
  melt?: boolean;
  bend?: boolean;
  merge?: boolean;
  /** 0 (no overshoot) … 1 (very wobbly). Default 0.5. */
  bounce?: number;
  /** Ms between bars' bodies following. */
  stagger?: number;
}

/** A spring whose overshoot follows `bounce`: damping ratio 1 at 0, 0.25 at 1. */
const springOf = (stiffness: number, bounce: number): SpringConfig => ({stiffness, mass: 1, damping: 2 * Math.sqrt(stiffness) * (1 - 0.75 * bounce)});

/** A one-channel spring: [position, velocity]. */
type Channel = Float64Array;
const channel = (x: number): Channel => Float64Array.of(x, 0);
const MOVING = 0.01;
function pull(c: Channel, to: number, dt: number, spring: SpringConfig): boolean {
  const x = c.subarray(0, 1);
  const v = c.subarray(1, 2);
  return stepSprings(x, v, Float64Array.of(to), dt, spring);
}

interface BarMemory {
  body: Channel | null; // the body's top, following the head
  edge: number;         // last exact value position, to detect changes
  wait: number;         // seconds before the body sets off
  swell: Channel;
  lean: Channel;
}

interface Drop {
  x: number;
  w: number;
  age: number;
}

interface GroupMemory {
  selected: number | null;
  /** The travelling blob's left and right edges, and its lag. */
  blob: {l: Channel; r: Channel; to: number; lag: number} | null;
  drops: Drop[];
  /** How far the signal colour has risen in the selected bar, 0..1. */
  fill: Channel;
}

const pill = (key: string, x: number, y: number, w: number, h: number, fill?: string) =>
  w > 0 && h > 0 ? <rect key={key} x={x} y={y} width={w} height={h} rx={Math.min(w, h) / 2} fill={fill} /> : null;

export function gooey(options: GooeyOptions = {}): Material<BarMemory, GroupMemory> {
  const {morph = true, melt = true, bend = true, merge = true, bounce = 0.5, stagger = GOOEY.stagger} = options;
  const lead = springOf(560, bounce);
  const trail = springOf(240, bounce);
  const soft = springOf(300, bounce);

  /** The liquid shapes of one bar, in face coordinates. */
  function shapes(mark: Mark, m: BarMemory, key: string): ReactNode[] {
    const swell = m.swell[0] * GOOEY.swell;
    const lean = m.lean[0] * GOOEY.lean;
    const x = mark.x - swell / 2;
    const w = mark.width + swell;
    const head = mark.y;
    const body = Math.min(mark.base, m.body ? m.body[0] : head);
    const out: ReactNode[] = [];
    // Body: from its (lagging) top to the base; the goo rounds and fuses it.
    out.push(pill(`${key}b`, x, body, w, mark.base - body + (merge ? GOOEY.pool : 0)));
    // Growing: the head runs ahead of the body as a narrower neck.
    if (head < body - 1) out.push(pill(`${key}n`, x + w * 0.19 + lean, head, w * 0.62, body - head + w / 2));
    // The head itself leans toward the active neighbour.
    const top = Math.min(head, body);
    out.push(pill(`${key}h`, x + lean, top, w, Math.min(w, mark.base - top)));
    return out;
  }

  return {
    name: 'gooey',
    shapes: new Set(['column']),
    motion: {travel: lead, clock: 'frame'},

    init: (mark) => ({body: null, edge: mark.edge ?? mark.y, wait: 0, swell: channel(0), lean: channel(0)}),

    step(mark, state, m, ctx) {
      let moving = false;
      if (!m.body || !morph || ctx.reduced) m.body = channel(mark.y);
      else {
        if (m.edge !== (mark.edge ?? mark.y)) {
          m.edge = mark.edge ?? mark.y;
          m.wait = (mark.index * stagger) / 1000;
        }
        if (m.wait > 0) {
          m.wait -= ctx.dt;
          moving = true;
        } else if (pull(m.body, mark.y, ctx.dt, trail)) moving = true;
        if (Math.abs(m.body[0] - mark.y) > 0.5) moving = true;
      }
      const swellTo = bend && state.active && !ctx.reduced ? 1 : 0;
      if (ctx.reduced) m.swell[0] = swellTo;
      else if (pull(m.swell, swellTo, ctx.dt, soft)) moving = true;
      return moving;
    },

    initGroup: () => ({selected: null, blob: null, drops: [], fill: channel(1)}),

    stepGroup(marks, states, memories, g, ctx) {
      let moving = false;
      const active = states.findIndex((s) => s.active);
      // Neighbours lean toward the active bar.
      memories.forEach((m, i) => {
        const to = bend && active >= 0 && Math.abs(i - active) === 1 && !ctx.reduced ? Math.sign(active - i) : 0;
        if (ctx.reduced) m.lean[0] = to;
        else if (pull(m.lean, to, ctx.dt, soft)) moving = true;
      });

      // Melt: selection travels as a blob across the pool.
      const sel = states.findIndex((s) => s.selected);
      const now = sel < 0 ? null : sel;
      if (now !== g.selected) {
        const from = g.selected === null ? null : marks[g.selected];
        const to = now === null ? null : marks[now];
        if (melt && !ctx.reduced && from && to) {
          g.blob = {l: channel(from.x), r: channel(from.x + from.width), to: now!, lag: GOOEY.trailLag / 1000};
          g.drops.push({x: from.x, w: from.width, age: 0});
          g.fill = channel(0);
        } else {
          g.blob = null;
          g.fill = channel(now !== null && melt && !ctx.reduced ? 0 : 1);
        }
        g.selected = now;
      }
      if (g.blob) {
        const to = marks[g.blob.to];
        const right = to.x > g.blob.l[0];
        const [leadC, trailC] = right ? [g.blob.r, g.blob.l] : [g.blob.l, g.blob.r];
        const [leadTo, trailTo] = right ? [to.x + to.width, to.x] : [to.x, to.x + to.width];
        pull(leadC, leadTo, ctx.dt, lead);
        if (g.blob.lag > 0) g.blob.lag -= ctx.dt;
        else pull(trailC, trailTo, ctx.dt, trail);
        moving = true;
        if (Math.abs(g.blob.l[0] - to.x) < 1 && Math.abs(g.blob.r[0] - to.x - to.width) < 1) g.blob = null;
      }
      g.drops = g.drops.filter((d) => (d.age += ctx.dt) < GOOEY.dropMelt / 1000);
      if (g.drops.length) moving = true;
      // The signal rises from the pool once the blob has arrived.
      if (g.selected !== null && !g.blob && pull(g.fill, 1, ctx.dt, soft)) moving = true;
      return moving;
    },

    // Per mark: only the crisp value edge. The liquid is drawn as a group.
    paint(mark, _state, _m, ctx) {
      const y = Math.round(mark.edge ?? mark.y);
      if (mark.base - y < 1) return null;
      return <rect key={mark.id} x={mark.x} y={y - 1} width={mark.width} height={2} fill="var(--dc-edge, currentColor)" opacity={0.85} data-dc-value-edge />;
    },

    paintGroup(marks, states, memories, nodes, ctx, g) {
      const {ramp, signal, plot} = ctx;
      const filtered = !ctx.reduced && marks.length <= GOOEY.maxMarks;
      const id = `${ctx.id}-goo`;
      const base = plot.y + plot.height;
      const active = states.findIndex((s) => s.active);

      const liquid: ReactNode[] = [];
      marks.forEach((mark, i) => liquid.push(...shapes(mark, memories[i], mark.id)));
      // Bend: the active bar's feet bridge to its neighbours.
      if (active >= 0) {
        const m = memories[active];
        const h = GOOEY.pool + GOOEY.bridge * m.swell[0];
        for (const n of [active - 1, active + 1]) {
          const other = marks[n];
          if (!other) continue;
          const a = marks[active];
          const x0 = Math.min(a.x, other.x) + a.width / 2;
          const x1 = Math.max(a.x, other.x) + a.width / 2;
          liquid.push(pill(`bridge${n}`, x0, base - h + GOOEY.pool, x1 - x0, h));
        }
      }
      if (merge) liquid.push(<rect key="pool" x={plot.x - GOOEY.pool} y={base} width={plot.width + 2 * GOOEY.pool} height={GOOEY.pool} rx={GOOEY.pool / 2} />);

      // Signal: the selected bar's colour rising from the pool, the blob, the drops.
      const sig: ReactNode[] = [];
      if (g.selected !== null && marks[g.selected]) {
        const mark = marks[g.selected];
        const m = memories[g.selected];
        const top = Math.min(mark.y, m.body ? m.body[0] : mark.y);
        const level = base - (base - top) * Math.min(1, Math.max(0, g.fill[0]));
        sig.push(...shapes({...mark, y: level}, {...m, body: channel(level)}, 'sel'));
      }
      if (g.blob) sig.push(pill('blob', g.blob.l[0], base - GOOEY.blob + GOOEY.pool, g.blob.r[0] - g.blob.l[0], GOOEY.blob));
      g.drops.forEach((d, i) => {
        const t = d.age / (GOOEY.dropMelt / 1000);
        const s = 1 - (1 - GOOEY.dropEnd) * t;
        const w = d.w * s;
        const h = GOOEY.blob * s;
        sig.push(pill(`drop${i}`, d.x + (d.w - w) / 2, base + GOOEY.pool - h, w, h));
      });

      const goo = (key: string, ramp: typeof ctx.ramp, children: ReactNode) => (
        // The lift is a CSS filter, so it wraps the SVG goo filter rather than replacing it.
        <g key={key} style={filtered ? {filter: GOOEY.lift} : undefined}>
          {filtered && <LitGoo id={`${id}-${key}`} plot={plot} light={ramp.highlight} shade={ramp.deep} />}
          <g fill={ramp.body} filter={filtered ? `url(#${id}-${key})` : undefined}>
            {children}
          </g>
        </g>
      );
      return (
        <g shapeRendering="auto">
          {goo('face', ramp, liquid)}
          {sig.length > 0 && goo('signal', signal, sig)}
          {nodes}
        </g>
      );
    },
  };
}

/**
 * Blur → alpha threshold fuses touching shapes; the merged alpha, offset and
 * cut from itself, gives a top-left light rim and a bottom shade rim that
 * follow every neck and bridge.
 */
function LitGoo({id, plot, light, shade}: {id: string; plot: PaintContext['plot']; light: string; shade: string}) {
  const intercept = Math.round((0.5 - (GOOEY.contrast * 5) / 12) * 100) / 100;
  const [rx, ry] = GOOEY.rim;
  return (
    <filter id={id} filterUnits="userSpaceOnUse" x={plot.x - 40} y={plot.y - 40} width={plot.width + 80} height={plot.height + 80} colorInterpolationFilters="sRGB">
      <feGaussianBlur in="SourceGraphic" stdDeviation={GOOEY.blur} result="blur" />
      <feColorMatrix in="blur" values={`1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 ${GOOEY.contrast} ${intercept}`} result="goo" />
      <feComposite in="SourceGraphic" in2="goo" operator="atop" result="body" />
      <feOffset in="goo" dx={rx} dy={ry} result="lit" />
      <feComposite in="goo" in2="lit" operator="out" result="rim" />
      <feFlood floodColor={light} floodOpacity={0.85} />
      <feComposite in2="rim" operator="in" result="light" />
      <feOffset in="goo" dy={-GOOEY.shade} result="low" />
      <feComposite in="goo" in2="low" operator="out" result="under" />
      <feFlood floodColor={shade} floodOpacity={0.55} />
      <feComposite in2="under" operator="in" result="shade" />
      <feMerge>
        <feMergeNode in="body" />
        <feMergeNode in="shade" />
        <feMergeNode in="light" />
      </feMerge>
    </filter>
  );
}

/** The default gooey material: every behaviour on. */
export const goo = /* @__PURE__ */ gooey();
