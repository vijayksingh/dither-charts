import type {ReactNode} from 'react';
import {createDitherScale, type DitherScale} from '../dither';
import {DATA_TRAVEL} from '../engine/travel';
import {SWATCH, WELL, type Material, type Mark, type MarkState, type PaintContext, type Ramp} from './types';

/* ─────────────────────────────────────────────────────────
 * DITHER MATERIAL (BEHAVIOUR.md C-1…C-6)
 *
 * Paint
 *   field    one light field per plot, lit from above, clipped by the
 *            bodies of the marks that share a look: marks are windows
 *            onto it (C-1). Benchmarked: 4ms vs 25ms for per-bar strips
 *            at 500 bars (docs/bench/2026-11-04-travel-500.md).
 *   form     a highlight cap with fine texture (the value edge) and a
 *            shadow side: a short oblique extrusion (C-2)
 *
 * Personality (ticks at 15fps)
 *   arrive   rows a growing mark reveals start sparse and fill in over
 *            DITHER.fillTicks, in Bayer order
 *   glow     an active mark's field lifts at once; on release it falls
 *            back through DITHER.decay, leaving a trail across marks
 *
 * Lines (demo/prototypes/line.html): the area is a window onto the same
 * field; its lit edge is a cap band INSIDE the window (a stroke on top read
 * as a double outline); the shadow side extrudes at the right end. Afterglow
 * is per day: the active day's slice of the field lifts and falls back, so
 * a sweep leaves a trail that switches off in Bayer order.
 *
 * Cells (demo/prototypes/heatmap.html, round 3): density is the value, one
 * flat tone per day. ONE form cue: a lit cap (the day's own tone lifted
 * DITHER.cell.cap, one pitch tall), no shadow side, no shared field (a field
 * across the calendar would make Mondays read "more", rejected #9). The
 * ceiling sits below near-white so 8+ never glares. An empty day is a well.
 * Hover is the same afterglow as columns: lift at once, decay per tick.
 * ───────────────────────────────────────────────────────── */

export const DITHER = {
  floor: 0.34,             // field tone at the plot floor
  ceiling: 0.95,           // field tone at the plot top
  depth: 6,                // px oblique extrusion
  freshFrom: 0.25,         // fraction of its tone a revealed row starts at
  fillTicks: 4,            // ticks to fill in
  lift: 0.22,              // tone added at full glow
  decay: [1, 0.6, 0.3, 0.1, 0], // glow by ticks since release
  dim: -0.18,              // tone offset for dimmed marks
  cap: 3,                  // px the lit edge band reaches inside a line's window
  cell: {
    floor: 0.1,            // tone of the lowest non-empty day
    ceiling: 0.74,         // tone at the top of the scale: between light and highlight, never glaring
    cap: 0.16,             // tone the lit cap adds over its day
    well: 0.5,             // share of the glow an empty day's well shows
    wellOpacity: 0.45,
  },
};

/** Line afterglow: tick each day was released at; -1 while active. */
export interface DitherGroup {
  slices: Map<number, number>;
}

export interface DitherMemory {
  rows: number;
  /** Tick each row was revealed at, by row index from the base. */
  revealed: number[];
  /** Tick the mark was released at; -1 while active; undefined at rest. */
  releasedAt?: number;
}

const scales = new Map<string, DitherScale>();
function scaleFor(prefix: string, ramp: Ramp, pitch: number) {
  let s = scales.get(prefix);
  if (!s) {
    s = createDitherScale(prefix, [ramp.shadow, ramp.body, ramp.light, ramp.highlight], pitch);
    scales.set(prefix, s);
  }
  return s;
}

function glowOf(memory: DitherMemory, tick: number) {
  if (memory.releasedAt === undefined) return 0;
  if (memory.releasedAt < 0) return 1;
  return DITHER.decay[Math.min(DITHER.decay.length - 1, tick - memory.releasedAt)];
}

/** Rows still filling in: the lowest fresh row and above. */
function firstFresh(memory: DitherMemory, tick: number) {
  for (let r = 0; r < memory.rows; r++) if (tick - memory.revealed[r] < DITHER.fillTicks) return r;
  return memory.rows;
}

/** What a mark looks like: which ramp and how far its field is lifted. */
function lookOf(state: MarkState, memory: DitherMemory, ctx: PaintContext) {
  const ramp = state.selected ? ctx.signal : ctx.ramp;
  const lift = state.dimmed && !state.active ? DITHER.dim : glowOf(memory, ctx.tick) * DITHER.lift;
  return {ramp, lift: Math.round(lift * 20) / 20};
}

/** One day: a flat dither tone under a lit cap, or a well when empty. */
function tile(x: number, y: number, size: number, level: number, ramp: Ramp, lift: number, ring: string | null, ctx: PaintContext, key: string | number) {
  const C = DITHER.cell;
  const fill = scaleFor(ctx.defs(ramp), ramp, ctx.pitch).fill;
  const cap = ctx.pitch;
  if (level <= 0)
    return (
      <g key={key}>
        <rect x={x} y={y} width={size} height={size} fill={WELL} />
        {lift > 0 && <rect x={x} y={y} width={size} height={size} fill={fill(lift * C.well)} opacity={C.wellOpacity} />}
        {ring && <rect x={x + 0.5} y={y + 0.5} width={size - 1} height={size - 1} fill="none" stroke={ring} />}
      </g>
    );
  const t = C.floor + (C.ceiling - C.floor) * level + lift;
  return (
    <g key={key}>
      <rect x={x} y={y + cap} width={size} height={size - cap} fill={fill(clamp(t))} />
      <rect x={x} y={y} width={size} height={cap} fill={fill(clamp(Math.min(C.ceiling + C.cap, t + C.cap)))} />
    </g>
  );
}

const toneAt = (row: number, rows: number) => DITHER.floor + (DITHER.ceiling - DITHER.floor) * (row / rows);
const clamp = (v: number) => Math.min(1, Math.max(0, v));

export const dither: Material<DitherMemory, DitherGroup> = {
  name: 'dither',
  // Columns are windows onto the light field; so is the area under a line, whose stroke is the lit edge.
  shapes: new Set(['column', 'area', 'stroke', 'cell']),
  motion: {travel: DATA_TRAVEL},

  defs(ramp, pitch, prefix) {
    return (
      <>
        {scaleFor(prefix, ramp, pitch).defs()}
        {/* Fine texture on lit caps, after the craftingattention 4x4 mark. */}
        <pattern id={`${prefix}-fine`} width={4} height={4} patternUnits="userSpaceOnUse" patternTransform={`scale(${pitch})`}>
          <path d="M0 0h1v1H0ZM2 2h1v1H2Z" fill={ramp.shadow} opacity=".3" />
        </pattern>
      </>
    );
  },

  legend: (levels, ctx) => levels.map((l, i) => tile(i * SWATCH.step, 0, SWATCH.size, l, ctx.ramp, 0, null, ctx, i)),

  // rows -1: not yet stepped. The first step settles the mark, so the first frame is the rest frame (SSR).
  init: () => ({rows: -1, revealed: []}),

  step(mark, state, memory, ctx) {
    let filling = false;
    if (mark.kind === 'column') {
      const rows = Math.max(0, Math.floor(mark.height / ctx.pitch));
      const settle = memory.rows < 0 || ctx.reduced;
      for (let r = Math.max(0, memory.rows); r < rows; r++) memory.revealed[r] = settle ? -Infinity : ctx.tick;
      memory.revealed.length = Math.max(rows, 0);
      memory.rows = rows;
      filling = firstFresh(memory, ctx.tick) < rows;
    } else if (mark.kind !== 'cell') return false;

    if (state.active) memory.releasedAt = -1;
    else if (memory.releasedAt === -1) memory.releasedAt = ctx.reduced ? undefined : ctx.tick;
    // Decaying: released at a tick. At rest once the glow reaches zero.
    let glowing = (memory.releasedAt ?? -1) >= 0;
    if (glowing && glowOf(memory, ctx.tick) === 0) {
      memory.releasedAt = undefined;
      glowing = false;
    }

    return filling || glowing;
  },

  paint(mark, state, memory, ctx) {
    if (mark.kind === 'area') return null; // drawn by the field in paintGroup
    const {ramp, lift} = lookOf(state, memory, ctx);
    if (mark.kind === 'stroke') return null; // the lit edge is the cap band, drawn inside the area's window
    if (mark.kind === 'cell') return tile(mark.x, mark.y, mark.width, mark.level ?? 0, ramp, lift, state.selected ? ctx.signal.body : null, ctx, mark.id);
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

  initGroup: () => ({slices: new Map()}),

  stepGroup(marks, _states, _memories, g, ctx) {
    if (!marks.some((m) => m.kind === 'area')) return false;
    const active = ctx.cursor?.active ?? null;
    for (const [day, at] of g.slices) {
      if (day === active) continue;
      if (at < 0) {
        if (ctx.reduced) g.slices.delete(day);
        else g.slices.set(day, ctx.tick);
      } else if (ctx.tick - at >= DITHER.decay.length - 1) g.slices.delete(day);
    }
    if (active !== null && !ctx.reduced) g.slices.set(active, -1);
    for (const at of g.slices.values()) if (at >= 0) return true;
    return false;
  },

  paintGroup(marks, states, memories, nodes, ctx, group) {
    const {pitch, plot} = ctx;
    const plotRows = plot.height / pitch;
    const floor = plot.y + plot.height;
    /** The field as horizontal strips over [x, x + w], lifted by `lift`. */
    const field = (scale: DitherScale, lift: number, x: number, w: number, key: string) => {
      const strips: {row: number; rows: number; fill: string}[] = [];
      for (let r = 0; r < plotRows; r++) {
        const fill = scale.fill(clamp(toneAt(r, plotRows) + lift));
        const last = strips[strips.length - 1];
        if (last && last.fill === fill) last.rows++;
        else strips.push({row: r, rows: 1, fill});
      }
      return strips.map((s) => <rect key={`${key}${s.row}`} x={x} y={floor - (s.row + s.rows) * pitch} width={w} height={s.rows * pitch} fill={s.fill} />);
    };
    // Marks that look alike share one clipped field.
    const groups = new Map<string, {ramp: Ramp; lift: number; bodies: ReactNode[]}>();
    marks.forEach((mark, i) => {
      if (mark.kind === 'stroke' || mark.kind === 'cell') return;
      const memory = memories[i];
      const settled = mark.kind === 'column' ? firstFresh(memory, ctx.tick) * pitch : 0;
      if (mark.kind === 'column' && settled <= 0) return;
      const look = lookOf(states[i], memory, ctx);
      const key = `${look.ramp.stops.join()}|${look.lift}`;
      let g = groups.get(key);
      if (!g) groups.set(key, (g = {...look, bodies: []}));
      g.bodies.push(mark.kind === 'area' ? <path key={mark.id} d={mark.path} /> : <rect key={mark.id} x={mark.x} y={mark.base - settled} width={mark.width} height={settled} />);
    });

    const fields = [...groups.values()].map((g, gi) => {
      const scale = scaleFor(ctx.defs(g.ramp), g.ramp, pitch);
      const clip = `${ctx.id}-field-${gi}`;
      return (
        <g key={clip}>
          <clipPath id={clip}>{g.bodies}</clipPath>
          <g clipPath={`url(#${clip})`}>{field(scale, g.lift, plot.x, plot.width + DITHER.depth, 's')}</g>
        </g>
      );
    });

    // Lines: afterglow slices and the lit edge inside the window, the shadow side at the right end.
    const lines = marks
      .filter((m) => m.kind === 'area' && m.points && m.points.length > 1)
      .map((mark) => {
        const pts = mark.points!;
        const ramp = ctx.ramp;
        const scale = scaleFor(ctx.defs(ramp), ramp, pitch);
        const half = (pts[1][0] - pts[0][0]) / 2;
        const clip = `${ctx.id}-line`;
        const edge = pts.map(([x, y], i) => `${i ? 'L' : 'M'}${x} ${y}`).join('');
        const [rx, ry] = pts[pts.length - 1];
        const d = DITHER.depth;
        const glow = [...group.slices].map(([day, at]) => {
          const g = at < 0 ? 1 : DITHER.decay[Math.min(DITHER.decay.length - 1, ctx.tick - at)];
          const lift = Math.round(g * DITHER.lift * 20) / 20;
          if (lift <= 0 || !pts[day]) return null;
          const a = Math.max(pts[0][0], pts[day][0] - half);
          const b = Math.min(rx, pts[day][0] + half);
          return <g key={day}>{field(scale, lift, a, b - a, `g${day}-`)}</g>;
        });
        return (
          <g key={mark.id}>
            {floor - ry > 0.5 && <path d={`M${rx} ${ry}l${d} ${-d}V${floor - d}l${-d} ${d}Z`} fill={ramp.shadow} />}
            <clipPath id={clip}>
              <path d={mark.path} />
            </clipPath>
            <g clipPath={`url(#${clip})`}>
              {glow}
              <path d={edge} fill="none" stroke={ramp.highlight} strokeWidth={DITHER.cap * 2} strokeLinejoin="round" />
              <path d={edge} fill="none" stroke={`url(#${ctx.defs(ramp)}-fine)`} strokeWidth={DITHER.cap * 2} strokeLinejoin="round" />
            </g>
          </g>
        );
      });

    return (
      <>
        {fields}
        {lines}
        {nodes}
      </>
    );
  },
};
