import type {ReactNode} from 'react';
import {DURATION, EASE, retarget, tween, tweenDone, tweenValue, type Timing, type Tween} from '../engine/motion';
import {DATA_TRAVEL} from '../engine/travel';
import type {Mark, Material} from './types';

/* ─────────────────────────────────────────────────────────
 * GOOEY MATERIAL: liquid level in a vessel (docs/materials/GOOEY.md)
 *
 * Each column is a vessel; the liquid's level is the value. No round heads:
 * the surface is flat between square shoulders, with a slight concave
 * meniscus. The walls meet the surface exactly at the value; the middle dips
 * below it, so the drawing never claims more than the value.
 *
 * Light comes from above (M-4): brightest just under the surface, deeper
 * toward the base, a thin glint along the surface line, a faint wall glint.
 *
 * MOTION (library roles, engine/motion.ts)
 *   data      the level travels on MOTION.grow / MOTION.shrink, never past
 *             the value. The surface SLOSHES in proportion to how fast the
 *             level moves, and calms within GOOEY.slosh.calm once it stops.
 *   select    communicating vessels: the old column drains its signal
 *             colour, it runs as a goo blob through a pipe under the
 *             baseline (the only goo merge), and fills the new column
 *             from below.
 *   hover     the liquid lifts toward the light and its glint brightens;
 *             in direct, out softer.
 * ───────────────────────────────────────────────────────── */

export const GOOEY = {
  radius: 3,          // px bottom corners: the vessel's foot
  meniscus: 1.2,      // px the surface dips in the middle (a gentle sine), walls at the value
  slosh: {
    max: 3,           // px wave amplitude at full speed
    speed: 400,       // px/s of level speed for full amplitude
    calm: 0.06,       // s time constant: calm (5%) within 3× this, inside MOTION.tail
    wave: 1.25,       // waves across the surface
    rate: 14,         // rad/s the wave travels
  },
  glint: 0.9,         // surface glint opacity
  wall: 0.22,         // inner wall glint opacity
  hoverLift: 0.35,    // how far the hovered liquid moves toward the light stop
  // The pipe under the baseline: the blob travels in it, between the axis and the labels.
  blob: {top: 2, height: 6, duration: DURATION.fast, trail: DURATION.stagger, fillAt: 0.6, fill: 220, drain: 160},
  goo: {blur: 2, contrast: 18}, // gentle: the pipe blob is only 6px tall
};

export interface GooeyTune {
  radius: number;
  meniscus: number;
  sloshMax: number;
  sloshCalm: number;
  glint: number;
}

export interface GooeyOptions {
  /** The surface sloshes while the level moves. */
  slosh?: boolean;
  /** Selection runs between columns as a goo blob. */
  melt?: boolean;
  /** Hover lifts the liquid toward the light. */
  hover?: boolean;
  /** Override tuning values (DialKit). */
  tune?: Partial<GooeyTune>;
}

interface ColumnMemory {
  last: number; // last drawn level, for speed
  amp: number; // current slosh amplitude, px
  phase: number;
  hover: Tween;
}

interface GroupMemory {
  selected: number | null;
  blob: {l: Tween; r: Tween} | null;
  /** The column the signal is draining from, and how full it still is. */
  drain: {index: number; level: Tween} | null;
  fill: Tween;
  primed: boolean;
}

const pill = (key: string, x: number, y: number, w: number, h: number) =>
  w > 0 && h > 0 ? <rect key={key} x={x} y={y} width={w} height={h} rx={Math.min(w, h) / 2} /> : null;

export function gooey(options: GooeyOptions = {}): Material<ColumnMemory, GroupMemory> {
  const {slosh = true, melt = true, hover = true, tune = {}} = options;
  const radius = tune.radius ?? GOOEY.radius;
  const meniscus = tune.meniscus ?? GOOEY.meniscus;
  const sloshMax = tune.sloshMax ?? GOOEY.slosh.max;
  const calm = tune.sloshCalm ?? GOOEY.slosh.calm;
  const glint = tune.glint ?? GOOEY.glint;
  const blobTiming: Timing = {duration: GOOEY.blob.duration, ease: EASE.smooth};

  /** The surface line from left wall to right wall, at level `top`. */
  function surface(x: number, w: number, top: number, amp: number, phase: number): [number, number][] {
    const points: [number, number][] = [];
    const steps = 10;
    for (let k = 0; k <= steps; k++) {
      const u = k / steps;
      // A gentle dip, zero at the walls: no horns at the corners.
      const dip = meniscus * Math.sin(Math.PI * u);
      // The wave is pinned at the walls, so they stay exactly on the value.
      const wave = amp * Math.sin(Math.PI * u) * Math.sin(2 * Math.PI * GOOEY.slosh.wave * u - phase);
      points.push([x + w * u, top + dip + wave]);
    }
    return points;
  }

  /** The liquid in one column: a square-shouldered body under its surface. */
  function liquid(mark: Mark, top: number, amp: number, phase: number) {
    const {x, width: w, base} = mark;
    const h = base - top;
    if (h <= 0.5) return null;
    const r = Math.min(radius, w / 2, h / 2);
    const line = surface(x, w, top, amp, phase);
    const d =
      `M${x + r} ${base}A${r} ${r} 0 0 1 ${x} ${base - r}` +
      line.map(([px, py]) => `L${px} ${py}`).join('') +
      `L${x + w} ${base - r}A${r} ${r} 0 0 1 ${x + w - r} ${base}Z`;
    const glintLine = line.map(([px, py], i) => `${i ? 'L' : 'M'}${px} ${py + 0.75}`).join('');
    return {d, glintLine};
  }

  return {
    name: 'gooey',
    shapes: new Set(['column']),
    motion: {travel: DATA_TRAVEL, clock: 'frame'},

    init: (mark) => ({last: mark.y, amp: 0, phase: 0, hover: tween(0)}),

    step(mark, state, m, ctx) {
      const {dt, reduced} = ctx;
      let moving = false;
      // Slosh: amplitude follows the level's speed, then calms.
      if (slosh && !reduced && dt > 0) {
        const speed = Math.abs(mark.y - m.last) / dt;
        const target = Math.min(1, speed / GOOEY.slosh.speed) * sloshMax;
        m.amp += (target - m.amp) * (1 - Math.exp(-dt / calm));
        m.phase += GOOEY.slosh.rate * dt;
        if (m.amp > 0.05) moving = true;
        else m.amp = 0;
      }
      m.last = mark.y;
      const on = hover && state.active && !reduced;
      retarget(m.hover, on ? 1 : 0, on ? {duration: 200, ease: EASE.smooth} : {duration: DURATION.medium, ease: EASE.smooth});
      m.hover.t += dt;
      if (!tweenDone(m.hover)) moving = true;
      return moving;
    },

    initGroup: () => ({selected: null, blob: null, drain: null, fill: tween(1), primed: false}),

    stepGroup(marks, states, _memories, g, ctx) {
      const {dt, reduced} = ctx;
      let moving = false;
      const sel = states.findIndex((s) => s.selected);
      const now = sel < 0 ? null : sel;
      if (now !== g.selected) {
        const from = g.selected === null ? null : marks[g.selected];
        const to = now === null ? null : marks[now];
        if (g.primed && melt && !reduced && from && to) {
          const right = to.x > from.x;
          const l = tween(from.x);
          const r = tween(from.x + from.width);
          const trail = GOOEY.blob.trail / 1000;
          retarget(l, to.x, blobTiming, right ? trail : 0);
          retarget(r, to.x + to.width, blobTiming, right ? 0 : trail);
          g.blob = {l, r};
          const level = tween(1);
          retarget(level, 0, {duration: GOOEY.blob.drain, ease: EASE.smooth});
          g.drain = {index: g.selected!, level};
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
        g.blob.l.t += dt;
        g.blob.r.t += dt;
        if (tweenDone(g.blob.l) && tweenDone(g.blob.r)) g.blob = null;
        else moving = true;
      }
      g.fill.t += dt;
      if (!tweenDone(g.fill)) moving = true;
      if (g.drain) {
        g.drain.level.t += dt;
        if (tweenDone(g.drain.level)) g.drain = null;
        else moving = true;
      }
      return moving;
    },

    // The liquid is drawn as a group; the readout and tooltip state the value.
    paint: () => null,

    paintGroup(marks, _states, memories, _nodes, ctx, g) {
      const {ramp, signal, plot} = ctx;
      const id = `${ctx.id}-liquid`;
      const base = plot.y + plot.height;
      const fill = Math.min(1, Math.max(0, tweenValue(g.fill)));

      // Light from above: bright under the surface, deeper toward the base.
      const gradient = (key: string, r: typeof ramp, lift = 0) => (
        <linearGradient key={key} id={`${id}-${key}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={r.light} />
          <stop offset={0.3 + lift * 0.4} stopColor={r.body} />
          <stop offset="1" stopColor={r.shadow} />
        </linearGradient>
      );

      const columns: ReactNode[] = [];
      marks.forEach((mark, i) => {
        const m = memories[i];
        const selected = i === g.selected;
        const lift = tweenValue(m.hover) * GOOEY.hoverLift;
        const shape = liquid(mark, mark.y, m.amp, m.phase);
        if (!shape) return;
        const lifted = lift > 0.01;
        const full = selected && fill > 0.99;
        const rising = selected && !full && fill > 0 ? liquid(mark, base - (base - mark.y) * fill, 0, 0) : null;
        const drainLevel = g.drain?.index === i ? tweenValue(g.drain.level) : 0;
        const draining = drainLevel > 0.01 ? liquid(mark, base - (base - mark.y) * drainLevel, 0, 0) : null;
        columns.push(
          <g key={mark.id}>
            {lifted && gradient(`lift${i}`, full ? signal : ramp, lift)}
            <path d={shape.d} fill={`url(#${id}-${lifted ? `lift${i}` : full ? 'signal' : 'face'})`} />
            {rising && <path d={rising.d} fill={`url(#${id}-signal)`} />}
            {draining && <path d={draining.d} fill={`url(#${id}-signal)`} />}
            <rect x={mark.x + 1.5} y={mark.y + meniscus + 2} width={1} height={Math.max(0, mark.base - mark.y - meniscus - radius - 4)} fill={(full ? signal : ramp).highlight} opacity={GOOEY.wall} />
            <path d={shape.glintLine} fill="none" stroke={(full ? signal : ramp).highlight} strokeWidth={1.25} strokeOpacity={Math.min(1, glint * (0.8 + lift))} strokeLinecap="round" />
          </g>,
        );
      });

      // The selection blob in the pipe under the baseline: the one place liquid merges, in goo.
      const goo: ReactNode[] = [];
      if (g.blob) {
        const l = tweenValue(g.blob.l);
        const r = tweenValue(g.blob.r);
        goo.push(pill('blob', Math.min(l, r), base + GOOEY.blob.top, Math.abs(r - l), GOOEY.blob.height));
      }
      const intercept = Math.round((0.5 - (GOOEY.goo.contrast * 5) / 12) * 100) / 100;

      return (
        <g shapeRendering="auto">
          <defs>
            {gradient('face', ramp)}
            {gradient('signal', signal)}
            {goo.length > 0 && (
              <filter id={`${id}-goo`} filterUnits="userSpaceOnUse" x={plot.x - 30} y={base - 20} width={plot.width + 60} height={40} colorInterpolationFilters="sRGB">
                <feGaussianBlur in="SourceGraphic" stdDeviation={GOOEY.goo.blur} result="blur" />
                <feColorMatrix in="blur" values={`1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 ${GOOEY.goo.contrast} ${intercept}`} />
              </filter>
            )}
          </defs>
          {columns}
          {goo.length > 0 && (
            <g fill={signal.body} filter={ctx.reduced ? undefined : `url(#${id}-goo)`}>
              {goo}
            </g>
          )}
        </g>
      );
    },
  };
}

/** The default gooey material: every behaviour on. */
export const goo = /* @__PURE__ */ gooey();
