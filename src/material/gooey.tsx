import type {ReactNode} from 'react';
import {stepSprings, type SpringConfig} from '../engine/spring';
import type {Mark, MarkState, Material, PaintContext} from './types';

/* ─────────────────────────────────────────────────────────
 * GOOEY MATERIAL (docs/materials/GOOEY.md)
 *
 * Bars are drops of jelly. In a still frame they read as liquid by their
 * body: a light core glowing from inside, deepening toward the rim, a
 * faint top-left glint (one light, M-4), slightly translucent. All of it is
 * built on the MERGED goo silhouette, so necks and bridges glow the same.
 * The readout and tooltip state the value; nothing is drawn on top.
 *
 * Layers: face (every bar but the selected one), signal (the selected bar,
 * the travelling blob, the drop).
 *
 * Behaviours (each an option, all on by default)
 *   morph   heads lead on a stiff spring; bodies follow on a soft one,
 *           GOOEY.stagger apart, so bars stretch, overshoot and settle
 *   melt    selection runs across the pool as a blob: the leading edge
 *           first, the trailing edge GOOEY.trailLag later; a drop left
 *           at the old bar pinches off over GOOEY.dropMelt
 *   bend    the active bar swells a little and its neighbours make room,
 *           leaning away as if displaced. The gap never closes, so nothing
 *           welds at rest.
 *   merge   only in motion: while anything travels a pool rises along the
 *           baseline and feet bridge into it; at rest it drains and the
 *           bars stand apart as drops
 * ───────────────────────────────────────────────────────── */

export const GOOEY = {
  blur: 6,            // px goo reach
  contrast: 18,       // alpha threshold slope; intercept = 0.5 - contrast × 5/12
  pool: 6,            // px pool depth
  glint: [1.5, 2],    // px the top-left glint: from the left, from the top
  mid: 1.5,           // px the body colour is inset from the rim
  core: 4,            // px the light core is inset, then softened by `glow`
  glow: 5,            // px core softness
  toward: [-1, -2],   // px the core sits toward the light (top-left, M-4)
  opacity: 0.92,      // jelly is a little translucent: gridlines show through
  lift: 'drop-shadow(0 3px 5px rgb(0 0 0 / 0.22))', // CSS, not SVG: cheap on Safari
  swell: 3,           // px the active bar widens
  lean: 1.5,          // px neighbours' heads lean away, making room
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
  /** Pool level: rises while anything travels, drains at rest (merge). */
  flow: Channel;
  /** False until the first step: the first frame is the rest frame (SSR). */
  primed: boolean;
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
    // Runs past the base; the clip flattens the feet onto the baseline.
    out.push(pill(`${key}b`, x, body, w, mark.base - body + w));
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

    initGroup: () => ({selected: null, blob: null, drops: [], fill: channel(1), flow: channel(0), primed: false}),

    stepGroup(marks, states, memories, g, ctx) {
      let moving = false;
      const active = states.findIndex((s) => s.active);
      // Neighbours make room for the swelling bar: they lean away from it.
      memories.forEach((m, i) => {
        const to = bend && active >= 0 && Math.abs(i - active) === 1 && !ctx.reduced ? Math.sign(i - active) : 0;
        if (ctx.reduced) m.lean[0] = to;
        else if (pull(m.lean, to, ctx.dt, soft)) moving = true;
      });

      // Melt: selection travels as a blob across the pool.
      const sel = states.findIndex((s) => s.selected);
      const now = sel < 0 ? null : sel;
      if (now !== g.selected) {
        const from = g.selected === null ? null : marks[g.selected];
        const to = now === null ? null : marks[now];
        if (!g.primed) {
          g.fill = channel(1);
        } else if (melt && !ctx.reduced && from && to) {
          g.blob = {l: channel(from.x), r: channel(from.x + from.width), to: now!, lag: GOOEY.trailLag / 1000};
          g.drops.push({x: from.x, w: from.width, age: 0});
          g.fill = channel(0);
        } else {
          g.blob = null;
          g.fill = channel(now !== null && melt && !ctx.reduced ? 0 : 1);
        }
        g.selected = now;
      }
      g.primed = true;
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
      // Merge: the pool rises while liquid travels and drains once it rests.
      const travelling = !!g.blob || g.drops.length > 0 || marks.some((mark, i) => Math.abs(mark.y - (mark.edge ?? mark.y)) > 0.5 || Math.abs((memories[i].body?.[0] ?? mark.y) - mark.y) > 0.5);
      const flowTo = merge && travelling && !ctx.reduced ? 1 : 0;
      if (pull(g.flow, flowTo, ctx.dt, soft)) moving = true;
      return moving;
    },

    // The liquid is drawn as a group; the readout and tooltip state the value.
    paint: () => null,

    paintGroup(marks, states, memories, nodes, ctx, g) {
      const {ramp, signal, plot} = ctx;
      const filtered = !ctx.reduced && marks.length <= GOOEY.maxMarks;
      const id = `${ctx.id}-goo`;
      const base = plot.y + plot.height;

      const flow = Math.max(0, g.flow[0]);
      const fill = Math.min(1, Math.max(0, g.fill[0]));
      const level = (i: number) => {
        const top = Math.min(marks[i].y, memories[i].body?.[0] ?? marks[i].y);
        return base - (base - top) * fill;
      };

      // The face draws every bar except the part the signal colour has risen into.
      const liquid: ReactNode[] = [];
      marks.forEach((mark, i) => {
        if (i !== g.selected) liquid.push(...shapes(mark, memories[i], mark.id));
        else if (fill < 0.99) liquid.push(...shapes({...mark, base: level(i)}, memories[i], mark.id));
      });
      if (flow > 0.01) liquid.push(<rect key="pool" x={plot.x - GOOEY.pool} y={base - GOOEY.pool * flow} width={plot.width + 2 * GOOEY.pool} height={2 * GOOEY.pool * flow} rx={GOOEY.pool * flow} />);
      // Signal: the selected bar's colour rising from the pool, the blob, the drops.
      const sig: ReactNode[] = [];
      if (g.selected !== null && marks[g.selected]) {
        const mark = marks[g.selected];
        const m = memories[g.selected];
        sig.push(...shapes({...mark, y: level(g.selected)}, {...m, body: channel(level(g.selected))}, 'sel'));
      }
      if (g.blob) sig.push(pill('blob', g.blob.l[0], base - GOOEY.blob + GOOEY.pool, g.blob.r[0] - g.blob.l[0], GOOEY.blob));
      g.drops.forEach((d, i) => {
        const t = d.age / (GOOEY.dropMelt / 1000);
        const s = 1 - (1 - GOOEY.dropEnd) * t;
        const w = d.w * s;
        const h = GOOEY.blob * s;
        sig.push(pill(`drop${i}`, d.x + (d.w - w) / 2, base + GOOEY.pool - h, w, h));
      });

      // Feet stand flat on the baseline, or in the pool while it is up.
      const floor = base + GOOEY.pool * flow;
      const goo = (key: string, ramp: typeof ctx.ramp, children: ReactNode) => (
        // The lift is a CSS filter, so it wraps the SVG goo filter rather than replacing it.
        <g key={key} style={filtered ? {filter: GOOEY.lift} : undefined} opacity={GOOEY.opacity} clipPath={`url(#${id}-floor)`}>
          {filtered && <Jelly id={`${id}-${key}`} plot={plot} ramp={ramp} />}
          <g fill={ramp.body} filter={filtered ? `url(#${id}-${key})` : undefined}>
            {children}
          </g>
        </g>
      );
      return (
        <g shapeRendering="auto">
          <clipPath id={`${id}-floor`}>
            <rect x={plot.x - 40} y={plot.y - 40} width={plot.width + 80} height={floor - plot.y + 40} />
          </clipPath>
          {goo('face', ramp, liquid)}
          {sig.length > 0 && goo('signal', signal, sig)}
          {nodes}
        </g>
      );
    },
  };
}

/**
 * Jelly: blur → alpha threshold fuses touching shapes into one silhouette;
 * the body is then painted inward from that silhouette: the deep colour at
 * the rim, the body colour a little inside, a light core further in and
 * softened, and a faint top-left glint. Light glowing from inside, deepening
 * toward the edge, on every neck and bridge alike.
 */
function Jelly({id, plot, ramp}: {id: string; plot: PaintContext['plot']; ramp: PaintContext['ramp']}) {
  const intercept = Math.round((0.5 - (GOOEY.contrast * 5) / 12) * 100) / 100;
  const [gx, gy] = GOOEY.glint;
  return (
    <filter id={id} filterUnits="userSpaceOnUse" x={plot.x - 40} y={plot.y - 40} width={plot.width + 80} height={plot.height + 80} colorInterpolationFilters="sRGB">
      <feGaussianBlur in="SourceGraphic" stdDeviation={GOOEY.blur} result="blur" />
      <feColorMatrix in="blur" values={`0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 ${GOOEY.contrast} ${intercept}`} result="goo" />
      <feFlood floodColor={ramp.shadow} />
      <feComposite in2="goo" operator="in" result="rim" />
      <feMorphology in="goo" operator="erode" radius={GOOEY.mid} />
      <feGaussianBlur stdDeviation={GOOEY.mid} result="midMask" />
      <feFlood floodColor={ramp.body} />
      <feComposite in2="midMask" operator="in" result="mid" />
      <feMorphology in="goo" operator="erode" radius={GOOEY.core} />
      <feOffset dx={GOOEY.toward[0]} dy={GOOEY.toward[1]} />
      <feGaussianBlur stdDeviation={GOOEY.glow} result="coreMask" />
      <feFlood floodColor={ramp.light} floodOpacity={0.8} />
      <feComposite in2="coreMask" operator="in" result="core" />
      <feOffset in="goo" dx={gx} dy={gy} result="shifted" />
      <feComposite in="goo" in2="shifted" operator="out" />
      <feGaussianBlur stdDeviation={0.6} result="glintMask" />
      <feFlood floodColor={ramp.highlight} floodOpacity={0.55} />
      <feComposite in2="glintMask" operator="in" result="glint" />
      <feComposite in="glint" in2="goo" operator="in" result="glintIn" />
      <feMerge>
        <feMergeNode in="rim" />
        <feMergeNode in="mid" />
        <feMergeNode in="core" />
        <feMergeNode in="glintIn" />
      </feMerge>
    </filter>
  );
}

/** The default gooey material: every behaviour on. */
export const goo = /* @__PURE__ */ gooey();
