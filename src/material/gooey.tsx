import type {ReactNode} from 'react';
import {DURATION, EASE, retarget, tween, tweenDone, tweenValue, type Timing, type Tween} from '../engine/motion';
import {DATA_TRAVEL} from '../engine/travel';
import {SWATCH, WELL, type Mark, type Material, type PaintContext, type Ramp} from './types';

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
 *
 * LINES (demo/prototypes/line.html): the plot is the vessel; the area is
 *   liquid whose SURFACE is the line, a monotone cubic with tangents halved,
 *   so it never bulges past a value and corners stay liquid, not rolling
 *   hills. Lit from above: body gradient, a soft band riding just under the
 *   surface, a faint glint. No line on top. The surface sloshes with the
 *   level's speed; hover lifts a glow under the surface and sends one small
 *   ripple. No goo filter: nothing travels between vessels, so nothing merges.
 *
 * CELLS (demo/prototypes/heatmap.html): each day is a small vessel; the
 *   liquid level is the value (a full vessel is the scale's top). One FIXED
 *   light field per row of vessels, lit from above: a full vessel shows the
 *   field's bright top, a low one only its deep bottom, so level and light
 *   agree (the bars' window idea, not a second encoding). The meniscus scales
 *   with depth and shallow liquids get no glint (no smiles at low levels).
 *   Hover lifts the liquid toward the light. Selection drains the old day,
 *   a blob runs between the tiles beneath the vessels (the only goo merge),
 *   and fills the new day from below.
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
  cell: {
    pad: 2,           // px between vessel wall and liquid
    radius: 3,        // px liquid foot corners
    rim: 4,           // px vessel corners
    swatch: {pad: 1.5, radius: 1.5, rim: 2.5}, // the same, in a legend swatch
    wall: 10,         // % ink in the vessel wall
    meniscus: 0.8,    // px at most; a tenth of the depth below that
    glint: 0.55,      // surface glint opacity; hover adds glintLift
    glintLift: 0.4,
    glintFrom: 3,     // px of liquid below which there is no glint
    lift: 0.16,       // highlight laid over the liquid at full hover
    blob: 6,          // px thickness of the blob between tiles
  },
  line: {
    tension: 0.5,     // tangents scaled down: liquid corners, not rolling hills
    band: 0.3,        // soft light under the surface
    glint: 0.32,      // the glint inside the surface: faint, never a lid
    lift: 0.35,       // hover glow under the surface
    ripple: {amp: 1, life: 0.32, k: 0.45, speed: 90, reach: 40},
  },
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
  /** Columns: the blob's left and right edges. Cells: its lead and trail, 0..1 from day `a` to day `b`. */
  blob: {l: Tween; r: Tween; a?: number; b?: number} | null;
  /** The column the signal is draining from, and how full it still is. */
  drain: {index: number; level: Tween} | null;
  fill: Tween;
  primed: boolean;
  /** Lines: the surface's slosh, the hover glow, and the ripple a new day sends. */
  line: {amp: number; phase: number; prev: number[] | null; time: number; glow: Tween; at: number; day: number | null; ripple: {x: number; t: number} | null};
}

/** Monotone cubic (Fritsch–Carlson) tangents, halved: the surface never bulges past a value. */
function tangents(ys: readonly number[], step: number) {
  const n = ys.length;
  const d = ys.slice(1).map((y, i) => (y - ys[i]) / step);
  const m = ys.map((_, i) => (i === 0 ? d[0] : i === n - 1 ? d[n - 2] : d[i - 1] * d[i] <= 0 ? 0 : (d[i - 1] + d[i]) / 2));
  for (let i = 0; i < n - 1; i++) {
    if (d[i] === 0) {
      m[i] = m[i + 1] = 0;
      continue;
    }
    const a = m[i] / d[i];
    const b = m[i + 1] / d[i];
    const h = a * a + b * b;
    if (h > 9) {
      const t = 3 / Math.sqrt(h);
      m[i] = t * a * d[i];
      m[i + 1] = t * b * d[i];
    }
  }
  return m.map((t) => t * GOOEY.line.tension);
}

function hermite(ys: readonly number[], m: readonly number[], step: number, f: number) {
  const i = Math.min(ys.length - 2, Math.max(0, Math.floor(f)));
  const u = f - i;
  const h00 = 2 * u ** 3 - 3 * u ** 2 + 1;
  const h10 = u ** 3 - 2 * u ** 2 + u;
  const h01 = -2 * u ** 3 + 3 * u ** 2;
  const h11 = u ** 3 - u ** 2;
  return h00 * ys[i] + h10 * step * m[i] + h01 * ys[i + 1] + h11 * step * m[i + 1];
}

/** One fixed light field for a row of vessels from y to y + size, lit from above. */
const rowLight = (id: string, r: Ramp, y: number, size: number) => (
  <linearGradient key={id} id={id} gradientUnits="userSpaceOnUse" x1="0" y1={y} x2="0" y2={y + size}>
    <stop offset=".08" stopColor={r.light} />
    <stop offset=".55" stopColor={r.body} />
    <stop offset="1" stopColor={r.shadow} />
  </linearGradient>
);

/** The goo: blur, then a steep alpha curve, so liquid that touches merges. */
function gooFilter(id: string, x: number, y: number, width: number, height: number) {
  const intercept = Math.round((0.5 - (GOOEY.goo.contrast * 5) / 12) * 100) / 100;
  return (
    <filter id={id} filterUnits="userSpaceOnUse" x={x} y={y} width={width} height={height} colorInterpolationFilters="sRGB">
      <feGaussianBlur in="SourceGraphic" stdDeviation={GOOEY.goo.blur} result="blur" />
      <feColorMatrix in="blur" values={`1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 ${GOOEY.goo.contrast} ${intercept}`} />
    </filter>
  );
}

/**
 * One day's vessel at `level`: the well, the liquid in its row's light field,
 * the signal liquid rising or draining (`amount`), the hover lift and a glint.
 */
function vessel(key: string | number, x: number, y: number, size: number, level: number, field: (signal: boolean) => string, ramp: Ramp, signal: Ramp, full: boolean, amount: number, lift: number) {
  const C = GOOEY.cell;
  const small = size <= SWATCH.size;
  const {pad, radius, rim} = small ? C.swatch : C;
  const liquid = (share: number) => {
    const ix = x + pad;
    const iw = size - 2 * pad;
    const base = y + size - pad;
    const h = iw * share;
    if (h < 0.5) return null;
    const r = Math.min(radius, h / 2);
    const men = Math.min(C.meniscus, h / 10);
    const pts = Array.from({length: 9}, (_, k) => [ix + (iw * k) / 8, base - h + men * Math.sin((Math.PI * k) / 8)]);
    const d = `M${ix + r} ${base}A${r} ${r} 0 0 1 ${ix} ${base - r}${pts.map(([a, b]) => `L${a.toFixed(2)} ${b.toFixed(2)}`).join('')}L${ix + iw} ${base - r}A${r} ${r} 0 0 1 ${ix + iw - r} ${base}Z`;
    return {d, h, glint: pts.slice(1, -1).map(([a, b], i) => `${i ? 'L' : 'M'}${a.toFixed(2)} ${(b + 0.75).toFixed(2)}`).join('')};
  };
  const body = liquid(level);
  const hue = full ? signal : ramp;
  const rising = amount > 0.01 && !full && body ? liquid(level * amount) : null;
  return (
    <g key={key}>
      <rect x={x + 0.5} y={y + 0.5} width={size - 1} height={size - 1} rx={rim} fill={WELL} stroke={full ? signal.body : `color-mix(in oklab, currentColor ${C.wall}%, transparent)`} />
      {body && <path d={body.d} fill={field(full)} />}
      {rising && <path d={rising.d} fill={field(true)} />}
      {body && lift > 0.01 && <path d={body.d} fill={hue.highlight} opacity={lift * C.lift} />}
      {body && !small && body.h > C.glintFrom && <path d={body.glint} fill="none" stroke={hue.highlight} strokeLinecap="round" opacity={Math.min(1, C.glint + C.glintLift * lift)} />}
    </g>
  );
}

/** Cells: vessels in per-row light fields, with the selection blob running beneath them. */
function vessels(marks: readonly Mark[], memories: readonly ColumnMemory[], ctx: PaintContext, g: GroupMemory) {
  const {ramp, signal, plot} = ctx;
  const id = `${ctx.id}-liquid`;
  const size = marks[0].height;
  const fill = Math.min(1, Math.max(0, tweenValue(g.fill)));
  const drain = g.drain ? tweenValue(g.drain.level) : 0;
  const rows = [...new Set(marks.map((m) => m.y))];
  const centre = (m: Mark) => [m.x + m.width / 2, m.y + m.height / 2];
  let blob: ReactNode = null;
  if (g.blob && g.blob.a !== undefined) {
    const [ax, ay] = centre(marks[g.blob.a]);
    const [bx, by] = centre(marks[g.blob.b!]);
    const lead = tweenValue(g.blob.l);
    const trail = tweenValue(g.blob.r);
    const C = GOOEY.cell;
    blob = (
      <g fill={signal.body} stroke={signal.body} filter={`url(#${id}-goo)`}>
        <path d={`M${ax + (bx - ax) * trail} ${ay + (by - ay) * trail}L${ax + (bx - ax) * lead} ${ay + (by - ay) * lead}`} strokeWidth={C.blob} strokeLinecap="round" />
        {drain > 0 && <circle cx={ax} cy={ay} r={(C.blob / 2 + 1) * drain} stroke="none" />}
      </g>
    );
  }
  return (
    <g shapeRendering="auto">
      <defs>
        {rows.flatMap((y) => [rowLight(`${id}-r${y}`, ramp, y, size), rowLight(`${id}-s${y}`, signal, y, size)])}
        {blob && gooFilter(`${id}-goo`, plot.x - size, plot.y - size, plot.width + 2 * size, plot.height + 2 * size)}
      </defs>
      {blob}
      {marks.map((mark, i) => {
        const selected = i === g.selected;
        const amount = selected ? fill : g.drain?.index === i ? drain : 0;
        return vessel(mark.id, mark.x, mark.y, size, mark.level ?? 0, (s) => `url(#${id}-${s ? 's' : 'r'}${mark.y})`, ramp, signal, selected && fill > 0.99, amount, tweenValue(memories[i].hover));
      })}
    </g>
  );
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
    shapes: new Set(['column', 'area', 'stroke', 'cell']),
    motion: {travel: DATA_TRAVEL, clock: 'frame'},

    legend(levels, ctx) {
      const id = `${ctx.id}-liquid-key`;
      return (
        <g shapeRendering="auto">
          <defs>{rowLight(id, ctx.ramp, 0, SWATCH.size)}</defs>
          {levels.map((l, i) => vessel(i, i * SWATCH.step, 0, SWATCH.size, l, () => `url(#${id})`, ctx.ramp, ctx.signal, false, 0, 0))}
        </g>
      );
    },

    init: (mark) => ({last: mark.y, amp: 0, phase: 0, hover: tween(0)}),

    step(mark, state, m, ctx) {
      if (mark.kind !== 'column' && mark.kind !== 'cell') return false;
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

    initGroup: () => ({selected: null, blob: null, drain: null, fill: tween(1), primed: false, line: {amp: 0, phase: 0, prev: null, time: 0, glow: tween(0), at: 0, day: null, ripple: null}}),

    stepGroup(marks, states, _memories, g, ctx) {
      const area = marks.find((mk) => mk.kind === 'area' && mk.points);
      if (area) {
        // Lines: slosh with the level's speed; hover glow in direct, out softer; one ripple per new day.
        const L = g.line;
        const ys = area.points!.map((p) => p[1]);
        let moving = false;
        L.time += ctx.dt;
        if (!ctx.reduced && ctx.dt > 0 && L.prev && L.prev.length === ys.length) {
          const speed = Math.max(...ys.map((y, i) => Math.abs(y - L.prev![i]))) / ctx.dt;
          const target = Math.min(1, speed / GOOEY.slosh.speed) * sloshMax;
          L.amp += (target - L.amp) * (1 - Math.exp(-ctx.dt / calm));
          L.phase += GOOEY.slosh.rate * ctx.dt;
          if (L.amp > 0.05) moving = true;
          else L.amp = 0;
        }
        L.prev = ys;
        const day = ctx.cursor?.active ?? null;
        const on = day !== null && hover && !ctx.reduced;
        retarget(L.glow, on ? 1 : 0, on ? {duration: 200, ease: EASE.smooth} : {duration: DURATION.medium, ease: EASE.smooth});
        L.glow.t += ctx.dt;
        if (!tweenDone(L.glow)) moving = true;
        if (day !== null) L.at = area.points![day][0];
        if (on && day !== L.day) L.ripple = {x: area.points![day][0], t: L.time};
        L.day = day;
        if (L.ripple && L.time - L.ripple.t > GOOEY.line.ripple.life) L.ripple = null;
        if (L.ripple) moving = true;
        return moving;
      }
      const {dt, reduced} = ctx;
      let moving = false;
      const sel = states.findIndex((s) => s.selected);
      const now = sel < 0 ? null : sel;
      if (now !== g.selected) {
        const from = g.selected === null ? null : marks[g.selected];
        const to = now === null ? null : marks[now];
        if (g.primed && melt && !reduced && from && to) {
          const trail = GOOEY.blob.trail / 1000;
          if (to.kind === 'cell') {
            // Lead and trail run 0 → 1 from the old day's centre to the new one's.
            const l = tween(0);
            const r = tween(0);
            retarget(l, 1, blobTiming);
            retarget(r, 1, blobTiming, trail);
            g.blob = {l, r, a: g.selected!, b: now!};
          } else {
            const right = to.x > from.x;
            const l = tween(from.x);
            const r = tween(from.x + from.width);
            retarget(l, to.x, blobTiming, right ? trail : 0);
            retarget(r, to.x + to.width, blobTiming, right ? 0 : trail);
            g.blob = {l, r};
          }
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
      const area = marks.find((mk) => mk.kind === 'area' && mk.points && mk.points.length > 1);
      if (area) return liquidLine(area, ctx, g.line);
      if (marks[0]?.kind === 'cell') return vessels(marks, memories, ctx, g);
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
      return (
        <g shapeRendering="auto">
          <defs>
            {gradient('face', ramp)}
            {gradient('signal', signal)}
            {goo.length > 0 && gooFilter(`${id}-goo`, plot.x - 30, base - 20, plot.width + 60, 40)}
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

/** A line's area as liquid: the surface is the line, lit from above. */
function liquidLine(mark: Mark, ctx: PaintContext, L: GroupMemory['line']): ReactNode {
  const {ramp, plot} = ctx;
  const id = `${ctx.id}-liquid`;
  const pts = mark.points!;
  const ys = pts.map((p) => p[1]);
  const step = pts[1][0] - pts[0][0];
  const m = tangents(ys, step);
  const left = pts[0][0];
  const right = pts[pts.length - 1][0];
  const base = plot.y + plot.height;
  const R = GOOEY.line.ripple;
  const surfaceAt = (x: number) => {
    let y = hermite(ys, m, step, (x - left) / step);
    const u = (x - left) / Math.max(1, right - left);
    // The slosh is pinned at the walls.
    y += L.amp * Math.sin(Math.PI * u) * Math.sin(2 * Math.PI * 2.5 * u - L.phase);
    if (L.ripple) {
      const age = L.time - L.ripple.t;
      const dist = Math.abs(x - L.ripple.x);
      const front = R.speed * age;
      if (dist < front && dist < R.reach) y += R.amp * (1 - age / R.life) * Math.sin(R.k * (front - dist)) * (1 - dist / R.reach);
    }
    return Math.min(base, y);
  };
  const surface: [number, number][] = [];
  for (let x = left; x <= right + 0.01; x += 2) surface.push([Math.min(x, right), surfaceAt(Math.min(x, right))]);
  const r = Math.min(GOOEY.radius, (right - left) / 2);
  const line = (dy: number) => surface.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(2)} ${(y + dy).toFixed(2)}`).join('');
  const body = `${line(0)}L${right} ${base - r}A${r} ${r} 0 0 1 ${right - r} ${base}L${left + r} ${base}A${r} ${r} 0 0 1 ${left} ${base - r}Z`;
  const glow = tweenValue(L.glow) * GOOEY.line.lift;
  return (
    <g shapeRendering="auto">
      <defs>
        <linearGradient id={`${id}-body`} gradientUnits="userSpaceOnUse" x1="0" y1={plot.y} x2="0" y2={base}>
          <stop offset="0" stopColor={ramp.light} />
          <stop offset=".45" stopColor={ramp.body} />
          <stop offset="1" stopColor={ramp.shadow} />
        </linearGradient>
        <radialGradient id={`${id}-spot`}>
          <stop offset="0" stopColor={ramp.light} stopOpacity=".9" />
          <stop offset="1" stopColor={ramp.light} stopOpacity="0" />
        </radialGradient>
        <filter id={`${id}-soft`} x="-5%" y="-20%" width="110%" height="140%">
          <feGaussianBlur stdDeviation="2.5" />
        </filter>
        <clipPath id={`${id}-clip`}>
          <path d={body} />
        </clipPath>
      </defs>
      <path d={body} fill={`url(#${id}-body)`} />
      <g clipPath={`url(#${id}-clip)`}>
        <path d={line(4)} fill="none" stroke={ramp.light} strokeWidth={10} opacity={GOOEY.line.band} filter={`url(#${id}-soft)`} />
        {glow > 0.01 && <ellipse cx={L.at} cy={surfaceAt(L.at) + 4} rx={step * 1.6} ry={step * 1.4} fill={`url(#${id}-spot)`} opacity={glow} />}
      </g>
      <path d={line(1.25)} fill="none" stroke={ramp.highlight} strokeWidth={1.25} strokeLinecap="round" opacity={GOOEY.line.glint} />
    </g>
  );
}

/** The default gooey material: every behaviour on. */
export const goo = /* @__PURE__ */ gooey();
