import type {ReactNode} from 'react';
import {MOTION, staggerOf} from '../engine/motion';
import {DATA_TRAVEL} from '../engine/travel';
import {stepOf, SWATCH, type Mark, type MarkState, type Material, type PaintContext, type Ramp} from './types';

/* ─────────────────────────────────────────────────────────
 * PIXEL MATERIAL: pixel-art bars (demo/prototypes/pixel.html, owner's pick)
 *
 * Every bar is drawn in visible 8px pixels, shaded the way a pixel artist
 * shades a sprite, with one light from the top-left (M-4):
 *   left column a step lighter, right column a step darker, a lit top
 *   row whose corner pixels are softened to read round, a darker foot.
 * Values are whole pixels; the remainder is a shorter pixel on top, so
 * nothing is rounded away.
 *
 * LIGHT: the pointer is a light. Pixels near it glow, and each new pixel it
 *   enters sends a slow, soft ripple through the grid of every bar. Keyboard
 *   focus lights the focused bar the same way. Brightness is quantised, so
 *   the light is pixelated too. Reduced motion: the glow only, no ripples.
 *
 * LINES (demo/prototypes/line.html): the line is a stair-stepped pixel path,
 *   one column per 8px between days, interpolated; vertical runs split
 *   between neighbouring columns; falling runs take one step of shade (they
 *   face away from the light). The area fills whole pixels below the line,
 *   shaded relative to the form, never in global bands. The line rounds to
 *   whole pixels; the label states the exact value.
 *
 * CELLS (demo/prototypes/heatmap.html, round 3): each day a sprite of 3×3
 *   visible pixels in one flat tone, four steps; from step 2 up ONE lit
 *   pixel at the top-left, where the light lands (it also shows the pixel
 *   scale on every tile). An empty day is one dim socket pixel. The pointer
 *   light crosses the calendar, multiplied by each surface's ALBEDO, so a
 *   ripple never lifts a low day to a high day's tone.
 *
 * DATA CHANGE (Tetris drops)
 *   grow     new rows fall in from the top of the plot, stepping down the
 *            grid with gravity, PIXEL.dropGap apart (capped), landing on
 *            the stack
 *   shrink   the rows above the new top fade out together on MOTION.shrink
 * ───────────────────────────────────────────────────────── */

export const PIXEL = {
  size: 8,            // px per pixel
  fall: 260,          // ms for a row to fall the plot's full height
  dropGap: 40,        // ms between falling rows, before the stagger cap
  light: {
    radius: 26,       // px the pointer's own glow reaches
    near: 0.5,        // brightness at the pointer
    speed: 140,       // px/s a ripple travels
    ring: 12,         // px a ripple's width
    wave: 0.22,       // a ripple's brightness
    life: 900,        // ms a ripple lasts
    every: 160,       // ms between ripples, at most
    steps: 8,         // brightness levels
    ceiling: 0.5,     // the brightest a lit pixel gets
  },
  sprite: 3,          // pixels across a cell
  albedo: [0.45, 0.7, 0.8, 0.9, 1], // how much light a cell reflects, by step (empty first)
  socket: 'color-mix(in oklab, currentColor 9%, transparent)',
  litPixel: 30,       // % highlight in a cell's lit pixel
};

interface BarMemory {
  rows: number;                         // settled whole rows
  falling: {row: number; t: number}[];  // rows falling; t seconds (negative while waiting)
  cooling: {row: number; t: number}[];  // rows fading out
  target: number;
  primed: boolean;
}

interface GroupMemory {
  time: number;
  cell: string;
  last: number;
  waves: {x: number; y: number; t: number}[];
}

const mix = (a: string, b: string, pct: number) => `color-mix(in oklab, ${a}, ${b} ${pct}%)`;
const tones = (r: Ramp) => ({lit: mix(r.body, r.light, 60), left: mix(r.body, r.light, 30), mid: r.body, right: mix(r.body, r.shadow, 45), foot: mix(r.body, r.shadow, 55)});
/** A cell's flat tone by step: lifted off the ground at step 1, so low days stay crisp. */
const cellTone = (k: number, r: Ramp) => [PIXEL.socket, mix(r.shadow, r.body, 40), r.body, mix(r.body, r.light, 50), r.light][k];
const lineTones = (r: Ramp) => ({line: r.light, lineShade: mix(r.light, r.body, 40), body: mix(r.body, r.shadow, 30), left: mix(r.body, r.light, 15), right: mix(r.body, r.shadow, 60), foot: mix(r.body, r.shadow, 65)});

type Source = {x: number; y: number} | null;

/** Where the light comes from: the pointer, else the keyboard-focused datum. */
function sourceOf(marks: readonly Mark[], states: readonly MarkState[], ctx: PaintContext): Source {
  if (ctx.pointer) return ctx.pointer;
  const focused = states.findIndex((s) => s.focused);
  const f = marks[focused];
  if (f) return {x: f.x + f.width / 2, y: f.kind === 'cell' ? f.y + f.height / 2 : f.y};
  const line = marks.find((m) => m.kind === 'area' && m.points);
  const day = ctx.cursor?.focused ? ctx.cursor.active : null;
  if (line && day !== null && day !== undefined && line.points![day]) return {x: line.points![day][0], y: line.points![day][1]};
  return null;
}

/** How far a falling row has come, 0..1: gravity, so it speeds up as it drops. */
function fallen(t: number, row: number, plotRows: number) {
  if (t <= 0) return 0;
  const distance = Math.max(1, plotRows - 1 - row) / Math.max(1, plotRows - 1);
  const p = t / ((PIXEL.fall / 1000) * Math.sqrt(distance));
  return p >= 1 ? 1 : p * p;
}

export function pixel(): Material<BarMemory, GroupMemory> {
  const P = PIXEL.size;
  const L = PIXEL.light;

  /** One row of a bar, shaded by its place: foot, body, or the lit top. */
  function row(mark: Mark, y: number, r: number, top: boolean, part: number, t: ReturnType<typeof tones>, key: string, opacity = 1): ReactNode[] {
    const cols = Math.max(1, Math.floor(mark.width / P));
    const x0 = mark.x + (mark.width - cols * P) / 2;
    const out: ReactNode[] = [];
    const h = part > 0 ? Math.max(2, Math.round((P * part) / 2) * 2) : P;
    for (let c = 0; c < cols; c++) {
      const x = x0 + c * P;
      const edge = c === 0 || c === cols - 1;
      if (top) {
        // The lit top row; corners softened so the bar reads round.
        out.push(<rect key={`${key}${c}`} x={x} y={y + P - h} width={P} height={h} fill={t.lit} opacity={(edge && cols > 2 ? 0.5 : 1) * opacity} />);
        continue;
      }
      const fill = r === 0 ? t.foot : c === 0 ? t.left : c === cols - 1 && cols > 1 ? t.right : t.mid;
      out.push(<rect key={`${key}${c}`} x={x} y={y} width={P} height={P} fill={fill} opacity={opacity === 1 ? undefined : opacity} />);
    }
    return out;
  }

  return {
    name: 'pixel',
    shapes: new Set(['column', 'area', 'stroke', 'cell']),
    motion: {travel: DATA_TRAVEL, clock: 'frame'},

    // One pixel per step, centred in its slot.
    legend: (levels, {ramp}) =>
      levels.map((l, i) => <rect key={i} x={i * SWATCH.step + (SWATCH.size - P) / 2} y={(SWATCH.size - P) / 2} width={P} height={P} fill={cellTone(stepOf(l), ramp)} />),

    init: () => ({rows: 0, falling: [], cooling: [], target: -1, primed: false}),

    step(mark, _state, m, ctx) {
      if (mark.kind !== 'column') return false;
      const exact = Math.max(0, (mark.base - (mark.edge ?? mark.y)) / P);
      const whole = Math.floor(exact + 1e-6);
      const plotRows = Math.floor(ctx.plot.height / P);
      if (exact !== m.target) {
        const shown = m.rows + m.falling.length;
        if (!m.primed || ctx.reduced) {
          m.rows = whole;
          m.falling = [];
          m.cooling = [];
        } else if (whole > shown) {
          const n = whole - shown;
          const gap = Math.min(PIXEL.dropGap, staggerOf(n + 1)) / 1000;
          for (let k = 0; k < n; k++) m.falling.push({row: shown + k, t: -k * gap});
        } else if (whole < shown) {
          m.falling = m.falling.filter((f) => f.row < whole);
          for (let r = whole; r < m.rows; r++) m.cooling.push({row: r, t: 0});
          m.rows = Math.min(m.rows, whole);
        }
        m.target = exact;
        m.primed = true;
      }
      for (const f of m.falling) f.t += ctx.dt;
      m.falling.sort((a, b) => a.row - b.row);
      while (m.falling.length && m.falling[0].row === m.rows && fallen(m.falling[0].t, m.falling[0].row, plotRows) >= 1) {
        m.falling.shift();
        m.rows++;
      }
      m.cooling = m.cooling.filter((c) => (c.t += ctx.dt) < MOTION.shrink.duration / 1000);
      return m.falling.length > 0 || m.cooling.length > 0;
    },

    initGroup: () => ({time: 0, cell: '', last: -1, waves: []}),

    stepGroup(marks, states, _memories, g, ctx) {
      g.time += ctx.dt;
      const source = sourceOf(marks, states, ctx);
      if (source && !ctx.reduced) {
        const cell = `${Math.floor(source.x / P)},${Math.floor(source.y / P)}`;
        if (cell !== g.cell && g.time - g.last > L.every / 1000) {
          g.waves.push({x: source.x, y: source.y, t: g.time});
          g.last = g.time;
        }
        g.cell = cell;
      } else g.cell = '';
      g.waves = g.waves.filter((w) => g.time - w.t < L.life / 1000);
      return g.waves.length > 0;
    },

    // Bars are drawn as a group, with the light over them.
    paint: () => null,

    paintGroup(marks, states, memories, _nodes, ctx: PaintContext, g) {
      const base = ctx.plot.y + ctx.plot.height;
      const plotRows = Math.floor(ctx.plot.height / P);
      const source = sourceOf(marks, states, ctx);
      const bars: ReactNode[] = [];
      const light: ReactNode[] = [];
      /** The pointer's glow plus the ripples, quantised, at one pixel's centre, times its albedo. */
      const lit = (cx: number, cy: number, key: string, albedo = 1) => {
        let v = 0;
        if (source) {
          const d = Math.hypot(cx - source.x, cy - source.y);
          if (d < L.radius) v = L.near * (0.5 + 0.5 * Math.cos((Math.PI * d) / L.radius));
        }
        for (const w of g.waves) {
          const age = g.time - w.t;
          const off = Math.abs(Math.hypot(cx - w.x, cy - w.y) - L.speed * age);
          if (off < L.ring) v += L.wave * (0.5 + 0.5 * Math.cos((Math.PI * off) / L.ring)) * (1 - (age / (L.life / 1000)) ** 2);
        }
        const q = (Math.round(Math.min(1, v) * L.steps) / L.steps) * L.ceiling * albedo;
        if (q > 0) light.push(<rect key={key} x={cx - P / 2} y={cy - P / 2} width={P} height={P} fill={ctx.ramp.highlight} opacity={q} />);
      };
      const glowing = !!source || g.waves.length > 0;

      // Lines: a stair-stepped pixel path over whole-pixel columns.
      for (const mark of marks) {
        if (mark.kind !== 'area' || !mark.points || mark.points.length < 2) continue;
        const pts = mark.points;
        const t = lineTones(ctx.ramp);
        const per = Math.max(1, Math.round((pts[1][0] - pts[0][0]) / P));
        const cols = (pts.length - 1) * per + 1;
        const heights = Array.from({length: cols}, (_, c) => {
          const i = Math.min(pts.length - 2, Math.floor(c / per));
          const u = c / per - i;
          const y = pts[i][1] + (pts[i + 1][1] - pts[i][1]) * u;
          return Math.max(1, Math.round((base - y) / P));
        });
        const lo = heights.map((h) => h - 1);
        const hi = heights.map((h) => h - 1);
        const shade = heights.map(() => new Set<number>());
        // Vertical runs between columns, split between the two neighbours.
        for (let c = 0; c < cols - 1; c++) {
          const a = heights[c];
          const b = heights[c + 1];
          const gap = Math.abs(b - a) - 1;
          if (gap <= 0) continue;
          if (b > a) {
            hi[c] = Math.max(hi[c], a - 1 + Math.ceil(gap / 2));
            lo[c + 1] = Math.min(lo[c + 1], b - 1 - Math.floor(gap / 2));
          } else {
            lo[c] = Math.min(lo[c], a - 1 - Math.floor(gap / 2));
            hi[c + 1] = Math.max(hi[c + 1], b - 1 + Math.ceil(gap / 2));
            for (let r = lo[c]; r < a - 1; r++) shade[c].add(r);
            for (let r = b; r <= hi[c + 1]; r++) shade[c + 1].add(r);
          }
        }
        const left = pts[0][0] - P / 2;
        for (let c = 0; c < cols; c++) {
          const x = left + c * P;
          for (let r = 0; r <= hi[c]; r++) {
            const y = base - (r + 1) * P;
            const fill = r >= lo[c] ? (shade[c].has(r) ? t.lineShade : t.line) : c === 0 ? t.left : c === cols - 1 ? t.right : t.body;
            bars.push(<rect key={`${mark.id}${c}-${r}`} x={x} y={y} width={P} height={P} fill={fill} />);
            if (r === 0 && r < lo[c]) bars.push(<rect key={`${mark.id}${c}f`} x={x} y={y + P / 2} width={P} height={P / 2} fill={t.foot} />);
            if (glowing) lit(x + P / 2, y + P / 2, `${mark.id}l${c}-${r}`);
          }
        }
      }

      marks.forEach((mark, i) => {
        if (mark.kind === 'cell') {
          const k = stepOf(mark.level ?? 0);
          const hue = states[i].selected ? ctx.signal : ctx.ramp;
          const {x, y, id} = mark;
          const n = PIXEL.sprite;
          if (!k) {
            const at = ((n - 1) / 2) * P; // the middle pixel
            bars.push(<rect key={id} x={x + at} y={y + at} width={P} height={P} fill={states[i].selected ? hue.body : PIXEL.socket} />);
            if (glowing) lit(x + at + P / 2, y + at + P / 2, `${id}l`, PIXEL.albedo[0]);
            return;
          }
          const tone = cellTone(k, hue);
          bars.push(<rect key={id} x={x} y={y} width={n * P} height={n * P} fill={tone} />);
          if (k > 1) bars.push(<rect key={`${id}t`} x={x} y={y} width={P} height={P} fill={mix(tone, hue.highlight, PIXEL.litPixel)} />);
          if (glowing) for (let c = 0; c < n * n; c++) lit(x + ((c % n) + 0.5) * P, y + (((c / n) | 0) + 0.5) * P, `${id}l${c}`, PIXEL.albedo[k]);
          return;
        }
        if (mark.kind !== 'column') return;
        const m = memories[i];
        const hue = states[i].selected ? ctx.signal : ctx.ramp;
        const t = tones(hue);
        const exact = Math.max(0, m.target);
        const part = m.falling.length ? 0 : exact - Math.floor(exact + 1e-6);
        const settled = m.rows;
        const hasPart = part > 0.05;
        const topRow = hasPart ? settled : settled - 1;
        for (let r = 0; r < settled; r++) bars.push(...row(mark, base - (r + 1) * P, r, r === topRow, 0, t, `${mark.id}r${r}`));
        if (hasPart) bars.push(...row(mark, base - (settled + 1) * P, settled, true, part, t, `${mark.id}p`));
        // Falling rows, snapped to the grid as they drop.
        m.falling.forEach((f, k) => {
          const p = fallen(f.t, f.row, plotRows);
          if (p <= 0) return;
          const at = Math.round(plotRows - 1 - (plotRows - 1 - f.row) * p);
          bars.push(...row(mark, base - (at + 1) * P, f.row, false, 0, t, `${mark.id}f${k}`));
        });
        m.cooling.forEach((c, k) => {
          const o = 1 - c.t / (MOTION.shrink.duration / 1000);
          bars.push(...row(mark, base - (c.row + 1) * P, c.row, false, 0, t, `${mark.id}c${k}`, o));
        });

        // The light over this bar's pixels.
        if (!glowing) return;
        const cols = Math.max(1, Math.floor(mark.width / P));
        const x0 = mark.x + (mark.width - cols * P) / 2;
        const rows = settled + (hasPart ? 1 : 0);
        for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) lit(x0 + c * P + P / 2, base - r * P - P / 2, `${mark.id}l${r}-${c}`);
      });

      return (
        <g>
          {bars}
          <g pointerEvents="none">{light}</g>
        </g>
      );
    },
  };
}
