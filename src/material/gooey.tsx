import type {ReactNode} from 'react';
import {DURATION, EASE, MOTION, retarget, staggerOf, tween, tweenDone, tweenValue, type Timing, type Tween} from '../engine/motion';
import {DATA_TRAVEL} from '../engine/travel';
import type {Mark, Material, PaintContext} from './types';

/* ─────────────────────────────────────────────────────────
 * GOOEY MATERIAL (docs/materials/GOOEY.md)
 *
 * Bars are drops of jelly. In a still frame they read as liquid by their
 * body: a light core glowing toward the top-left light (M-4), deepening to
 * the rim, a faint glint, slightly translucent. It is all painted inward from
 * the MERGED goo silhouette, so a neck or a travelling blob glows the same.
 * The readout and tooltip state the value; nothing is drawn on top.
 *
 * Motion follows the library roles (engine/motion.ts, docs/research/
 * TRANSITIONS.md): data never overshoots, closes are faster than opens,
 * hover in is direct and hover out springier, everything within budget.
 *
 * DATA CHANGE, a bar grows (t = ms after its stagger slot)
 *     0   head sets off on MOTION.grow, landing exactly on the value
 *    70   body lets go, running 70ms shorter: a neck stretches, then closes
 *   400   head and body land together; the landing beat starts
 *   580   squash done: the head dipped GOOEY.land.dip px and widened
 *         GOOEY.land.widen px, then recovered. It never rises past the value.
 *   A shrinking bar moves as one, on the faster MOTION.shrink, no beat.
 *
 * SELECTION MOVES (melt)
 *     0   a blob of the signal colour sets off from the old bar along the
 *         baseline; its leading edge first
 *    40   the trailing edge lets go
 *   150   the new bar starts filling with the signal colour from the base
 *   200   the drop left at the old bar has pinched off
 *   290   blob arrives;  350  fill done
 *
 * HOVER (bend): the bar swells and its neighbours make room. In over
 *   MOTION.hoverIn, out over MOTION.hoverOut (a little bounce). The gap
 *   never closes, so nothing welds at rest.
 * ───────────────────────────────────────────────────────── */

export const GOOEY = {
  blur: 6,            // px goo reach
  contrast: 18,       // alpha threshold slope; intercept = 0.5 - contrast × 5/12
  glint: [1.5, 2],    // px the top-left glint: from the left, from the top
  mid: 1.5,           // px the body colour is inset from the rim
  core: 4,            // px the light core is inset, then softened by `glow`
  glow: 5,            // px core softness
  toward: [-1, -2],   // px the core sits toward the light (top-left, M-4)
  opacity: 0.92,      // jelly is a little translucent: gridlines show through
  lift: 'drop-shadow(0 3px 5px rgb(0 0 0 / 0.22))', // CSS, not SVG: cheap on Safari
  swell: 3,           // px the active bar widens
  lean: 1.5,          // px neighbours' heads lean away, making room
  lag: 70,            // ms the body lets go after the head
  land: {dip: 3, widen: 2, duration: 180, peak: 0.3}, // the landing beat: decoration, inside MOTION.tail
  blob: {height: 14, duration: DURATION.fast, trail: DURATION.stagger, fillAt: 0.6, fill: 200, drop: 200, dropEnd: 0.35},
  maxMarks: 60,       // above this, no filter: plain shapes
};

export interface GooeyOptions {
  /** Bodies lag their heads, then catch up. */
  morph?: boolean;
  /** Selection runs between bars as a blob. */
  melt?: boolean;
  /** The active bar swells; neighbours make room. */
  bend?: boolean;
  /** A small squash when a growing bar lands. */
  land?: boolean;
}

interface BarMemory {
  body: Tween;
  /** Seconds since landing; Infinity at rest. */
  landed: number;
  swell: Tween;
  lean: Tween;
  edge: number;
  /** The last change grew the bar: it gets a landing beat when it arrives. */
  grew: boolean;
}

interface GroupMemory {
  selected: number | null;
  blob: {l: Tween; r: Tween} | null;
  drops: {x: number; w: number; age: number}[];
  fill: Tween;
  primed: boolean;
}

const pill = (key: string, x: number, y: number, w: number, h: number, fill?: string) =>
  w > 0 && h > 0 ? <rect key={key} x={x} y={y} width={w} height={h} rx={Math.min(w, h) / 2} fill={fill} /> : null;

const at = (timing: Timing, delay = 0): Timing & {delay: number} => ({...timing, delay});
const step = (w: Tween, dt: number) => {
  w.t += dt;
  return !tweenDone(w);
};
/** The landing squash: up to 1 at `peak`, back to 0, over its duration. */
const squash = (s: number) => {
  const p = s / (GOOEY.land.duration / 1000);
  if (p >= 1) return 0;
  return p < GOOEY.land.peak ? EASE.smooth(p / GOOEY.land.peak) : 1 - EASE.inOut((p - GOOEY.land.peak) / (1 - GOOEY.land.peak));
};

export function gooey(options: GooeyOptions = {}): Material<BarMemory, GroupMemory> {
  const {morph = true, melt = true, bend = true, land = true} = options;
  const blobTiming: Timing = {duration: GOOEY.blob.duration, ease: EASE.smooth};

  /** The liquid of one bar: body, the neck while the head runs ahead, the head. */
  function shapes(mark: Mark, m: BarMemory, key: string, base = mark.base): ReactNode[] {
    const beat = land ? squash(m.landed) : 0;
    const swell = tweenValue(m.swell) * GOOEY.swell + beat * GOOEY.land.widen;
    const lean = tweenValue(m.lean) * GOOEY.lean;
    const x = mark.x - swell / 2;
    const w = mark.width + swell;
    const head = mark.y + beat * GOOEY.land.dip;
    const body = Math.min(base, Math.max(head, tweenValue(m.body)));
    const out: ReactNode[] = [];
    // Body: runs past the base; the floor clip flattens the feet.
    out.push(pill(`${key}b`, x, body, w, base - body + w));
    if (head < body - 1) out.push(pill(`${key}n`, x + w * 0.19 + lean, head, w * 0.62, body - head + w / 2));
    out.push(pill(`${key}h`, x + lean, head, w, Math.min(w, base - head)));
    return out;
  }

  return {
    name: 'gooey',
    shapes: new Set(['column']),
    // Heads travel on the data roles: no overshoot, closes faster than opens.
    motion: {travel: DATA_TRAVEL, clock: 'frame'},

    init: (mark) => ({body: tween(mark.y), landed: Infinity, swell: tween(0), lean: tween(0), edge: mark.edge ?? mark.y, grew: false}),

    // Everything is stepped as a group: the body's lag depends on its stagger slot.
    step: () => false,

    initGroup: () => ({selected: null, blob: null, drops: [], fill: tween(1), primed: false}),

    stepGroup(marks, states, memories, g, ctx) {
      const {dt, reduced} = ctx;
      const gap = staggerOf(marks.length) / 1000;
      let moving = false;
      const active = states.findIndex((s) => s.active);

      marks.forEach((mark, i) => {
        const m = memories[i];
        const edge = mark.edge ?? mark.y;
        // Data: a growing body lets go GOOEY.lag after its head; a shrinking one moves with it.
        if (edge !== m.edge) {
          const grows = edge < m.edge;
          if (!g.primed || reduced || !morph) m.body = tween(edge);
          // Lets go late and runs shorter, so it lands with the head: the neck closes on arrival.
          else if (grows) retarget(m.body, edge, {duration: MOTION.grow.duration - GOOEY.lag, ease: EASE.smooth}, i * gap + GOOEY.lag / 1000);
          else retarget(m.body, edge, MOTION.shrink, 0);
          m.landed = Infinity;
          m.edge = edge;
          m.grew = grows && g.primed && !reduced;
        }
        if (step(m.body, dt)) moving = true;
        else if (m.grew && Math.abs(mark.y - edge) < 0.5) {
          // Landed: start the beat once.
          m.grew = false;
          m.landed = 0;
        }
        if (m.landed !== Infinity) {
          m.landed += dt;
          if (land && squash(m.landed) > 0) moving = true;
          else m.landed = Infinity;
        }
        // Bend: in direct, out springier; neighbours lean away to make room.
        const swellTo = bend && active === i && !reduced ? 1 : 0;
        const leanTo = bend && active >= 0 && Math.abs(i - active) === 1 && !reduced ? Math.sign(i - active) : 0;
        retarget(m.swell, swellTo, swellTo ? MOTION.hoverIn : MOTION.hoverOut);
        retarget(m.lean, leanTo, leanTo ? MOTION.hoverIn : MOTION.hoverOut);
        if (step(m.swell, dt)) moving = true;
        if (step(m.lean, dt)) moving = true;
      });

      // Melt: selection runs to the new bar as a blob; stages overlap.
      const sel = states.findIndex((s) => s.selected);
      const now = sel < 0 ? null : sel;
      if (now !== g.selected) {
        const from = g.selected === null ? null : marks[g.selected];
        const to = now === null ? null : marks[now];
        if (g.primed && melt && !reduced && from && to) {
          const right = to.x > from.x;
          const l = tween(from.x);
          const r = tween(from.x + from.width);
          const lead = at(blobTiming);
          const trail = at(blobTiming, GOOEY.blob.trail / 1000);
          retarget(l, to.x, lead, right ? trail.delay : 0);
          retarget(r, to.x + to.width, lead, right ? 0 : trail.delay);
          g.blob = {l, r};
          g.drops.push({x: from.x, w: from.width, age: 0});
          g.fill = tween(0);
          retarget(g.fill, 1, {duration: GOOEY.blob.fill, ease: EASE.smooth}, (GOOEY.blob.duration * GOOEY.blob.fillAt) / 1000);
        } else {
          g.blob = null;
          g.fill = tween(1);
        }
        g.selected = now;
      }
      g.primed = true;
      if (g.blob) {
        const a = step(g.blob.l, dt);
        const b = step(g.blob.r, dt);
        if (a || b) moving = true;
        else g.blob = null;
      }
      if (step(g.fill, dt)) moving = true;
      g.drops = g.drops.filter((d) => (d.age += dt) < GOOEY.blob.drop / 1000);
      if (g.drops.length) moving = true;
      return moving;
    },

    // The liquid is drawn as a group; the readout and tooltip state the value.
    paint: () => null,

    paintGroup(marks, _states, memories, _nodes, ctx, g) {
      const {ramp, signal, plot} = ctx;
      const filtered = !ctx.reduced && marks.length <= GOOEY.maxMarks;
      const id = `${ctx.id}-goo`;
      const base = plot.y + plot.height;
      const fill = Math.min(1, Math.max(0, tweenValue(g.fill)));
      const level = (i: number) => {
        const top = Math.min(marks[i].y, tweenValue(memories[i].body));
        return base - (base - top) * fill;
      };

      // The face draws every bar except where the signal colour has risen.
      const liquid: ReactNode[] = [];
      marks.forEach((mark, i) => {
        if (i !== g.selected) liquid.push(...shapes(mark, memories[i], mark.id));
        else if (fill < 0.99) liquid.push(...shapes(mark, memories[i], mark.id, level(i)));
      });

      const sig: ReactNode[] = [];
      if (g.selected !== null && marks[g.selected]) {
        const i = g.selected;
        const top = level(i);
        sig.push(pill('sel', marks[i].x, top, marks[i].width, base - top + marks[i].width));
        if (fill > 0.99) sig.push(...shapes(marks[i], memories[i], 'sel'));
      }
      if (g.blob) {
        const l = tweenValue(g.blob.l);
        const r = tweenValue(g.blob.r);
        sig.push(pill('blob', Math.min(l, r), base - GOOEY.blob.height, Math.abs(r - l), GOOEY.blob.height + 8));
      }
      g.drops.forEach((d, i) => {
        const t = d.age / (GOOEY.blob.drop / 1000);
        const s = 1 - (1 - GOOEY.blob.dropEnd) * EASE.inOut(t);
        const w = d.w * s;
        const h = GOOEY.blob.height * s;
        sig.push(pill(`drop${i}`, d.x + (d.w - w) / 2, base - h, w, h + 8));
      });

      const goo = (key: string, r: typeof ramp, children: ReactNode) => (
        // The lift is a CSS filter, so it wraps the SVG goo filter rather than replacing it.
        <g key={key} style={filtered ? {filter: GOOEY.lift} : undefined} opacity={GOOEY.opacity} clipPath={`url(#${id}-floor)`}>
          {filtered && <Jelly id={`${id}-${key}`} plot={plot} ramp={r} />}
          <g fill={r.body} filter={filtered ? `url(#${id}-${key})` : undefined}>
            {children}
          </g>
        </g>
      );
      return (
        <g shapeRendering="auto">
          <clipPath id={`${id}-floor`}>
            <rect x={plot.x - 40} y={plot.y - 40} width={plot.width + 80} height={base - plot.y + 40} />
          </clipPath>
          {goo('face', ramp, liquid)}
          {sig.length > 0 && goo('signal', signal, sig)}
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
