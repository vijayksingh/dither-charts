import type {ReactNode} from 'react';
import {DURATION, EASE, MOTION, staggerOf} from '../engine/motion';
import {DATA_TRAVEL} from '../engine/travel';
import type {Mark, Material} from './types';

/* ─────────────────────────────────────────────────────────
 * LED MATRIX MATERIAL
 *
 * The plot is a fixed panel of dots. Every dot is always there: unlit dots
 * glow faintly, so the panel shows even between bars. A bar is the dots
 * lit in its column; the value is how many rows are lit, and a part row
 * lights dimmer in proportion, so the value is never rounded away.
 *
 * DATA CHANGE (Tetris drops)
 *   grow     each new row falls from the top of the panel, stepping down
 *            row by row like an LED display, rows LED.dropGap apart (capped
 *            by MOTION.staggerTotal); it lights the stack as it lands
 *   shrink   the top rows fade out together over MOTION.shrink, like LEDs
 *            cooling: closes are faster and plain
 *
 * hover     the column brightens, its unlit dots too
 * select    the column lights in the signal palette
 * ───────────────────────────────────────────────────────── */

export const LED = {
  pitch: 6,           // px between dot centres
  dot: 4,             // px dot diameter
  unlit: 0.18,        // opacity of an unlit dot
  halo: 0.35,         // opacity of a lit dot's glow
  fall: 260,          // ms for a row to fall the full panel height (gravity)
  dropGap: DURATION.stagger, // ms between falling rows, before the cap
  fade: MOTION.shrink.duration, // ms for rows to cool when the value drops
  hover: 0.35,        // how much a hovered column brightens
};

interface ColumnMemory {
  /** Rows lit and settled; the stack the next drop lands on. */
  rows: number;
  /** Fraction lighting the part row above the stack, 0..1. */
  part: number;
  /** Rows falling: the row they land on and seconds since they set off (negative while waiting). */
  falling: {row: number; t: number}[];
  /** Rows cooling: the row and seconds since they started fading. */
  cooling: {row: number; t: number}[];
  target: number;
  primed: boolean;
}

export function led(): Material<ColumnMemory> {
  const {pitch, dot} = LED;
  return {
    name: 'led',
    shapes: new Set(['column']),
    // The geometry is the lit rows; the chart's travel is not drawn.
    motion: {travel: DATA_TRAVEL, clock: 'frame'},

    init: () => ({rows: 0, part: 0, falling: [], cooling: [], target: -1, primed: false}),

    step(mark, _state, m, ctx) {
      const height = mark.base - (mark.edge ?? mark.y);
      const exact = Math.max(0, height / pitch);
      const whole = Math.floor(exact + 1e-6);
      const panelRows = Math.floor(ctx.plot.height / pitch);
      if (exact !== m.target) {
        // Rows above the stack and any still falling count as the old height.
        const shown = m.rows + m.falling.length;
        if (!m.primed || ctx.reduced) {
          m.rows = whole;
          m.falling = [];
          m.cooling = [];
        } else if (whole > shown) {
          const n = whole - shown;
          const gap = Math.min(LED.dropGap / 1000, staggerOf(n + 1) / 1000);
          for (let k = 0; k < n; k++) m.falling.push({row: shown + k, t: -k * gap});
        } else if (whole < shown) {
          // Cancel falls above the new top; cool the lit rows above it.
          m.falling = m.falling.filter((f) => f.row < whole);
          for (let r = whole; r < m.rows; r++) m.cooling.push({row: r, t: 0});
          m.rows = Math.min(m.rows, whole);
        }
        m.part = exact - whole;
        m.target = exact;
        m.primed = true;
      }
      // Advance falls; a row lands when it reaches its place on the stack.
      const fallSecs = LED.fall / 1000;
      m.falling.forEach((f) => (f.t += ctx.dt));
      m.falling.sort((a, b) => a.row - b.row);
      while (m.falling.length && m.falling[0].row === m.rows && progress(m.falling[0], panelRows, fallSecs) >= 1) {
        m.falling.shift();
        m.rows++;
      }
      m.cooling = m.cooling.filter((c) => (c.t += ctx.dt) < LED.fade / 1000);
      return m.falling.length > 0 || m.cooling.length > 0;
    },

    // Columns are drawn as a group over one panel.
    paint: () => null,

    paintGroup(marks, states, memories, _nodes, ctx) {
      const {plot, ramp, signal} = ctx;
      const id = `${ctx.id}-led`;
      const base = plot.y + plot.height;
      const panelRows = Math.floor(plot.height / pitch);
      const top = base - panelRows * pitch;
      const fallSecs = LED.fall / 1000;
      // The panel grid starts at the plot's left edge and the base.
      const snap = (x: number, up: boolean) => plot.x + (up ? Math.ceil : Math.floor)((x - plot.x) / pitch - 1e-6) * pitch;
      // A coloured LED: a soft halo in the body colour, the dot in the light stop, a small hot core.
      const ledDot = (cx: number, cy: number, hue: typeof ramp) => (
        <>
          <circle cx={cx} cy={cy} r={dot / 2 + 1.5} fill={hue.body} opacity={LED.halo} />
          <circle cx={cx} cy={cy} r={dot / 2} fill={hue.light} />
          <circle cx={cx - 0.5} cy={cy - 0.5} r={dot / 5} fill={hue.highlight} opacity={0.9} />
        </>
      );

      const lit: ReactNode[] = [];
      marks.forEach((mark: Mark, i) => {
        const m = memories[i];
        const s = states[i];
        const x0 = snap(mark.x, true);
        const x1 = snap(mark.x + mark.width, false);
        if (x1 <= x0) return;
        const pat = `${id}-${s.selected ? 'sig' : 'on'}`;
        const boost = s.active ? LED.hover : 0;
        // The settled stack: one rect, filled with lit dots.
        if (m.rows > 0) lit.push(<rect key={`${mark.id}s`} x={x0} y={base - m.rows * pitch} width={x1 - x0} height={m.rows * pitch} fill={`url(#${pat})`} />);
        // The part row, dimmer in proportion to the fraction.
        if (m.part > 0.02 && m.falling.length === 0) lit.push(<rect key={`${mark.id}p`} x={x0} y={base - (m.rows + 1) * pitch} width={x1 - x0} height={pitch} fill={`url(#${pat})`} opacity={0.25 + 0.75 * m.part} />);
        // Hover: the column's unlit dots warm up too.
        if (boost) lit.push(<rect key={`${mark.id}h`} x={x0} y={top} width={x1 - x0} height={base - top} fill={`url(#${id}-off)`} opacity={boost * 2.5} />);
        // Falling rows, stepped onto the grid.
        m.falling.forEach((f, k) => {
          const p = progress(f, panelRows, fallSecs);
          if (p <= 0) return;
          const fromRow = panelRows - 1;
          const row = Math.round(fromRow - (fromRow - f.row) * p);
          lit.push(<rect key={`${mark.id}f${k}`} x={x0} y={base - (row + 1) * pitch} width={x1 - x0} height={pitch} fill={`url(#${pat})`} />);
        });
        // Cooling rows.
        m.cooling.forEach((c, k) => {
          const o = 1 - EASE.smooth(c.t / (LED.fade / 1000));
          lit.push(<rect key={`${mark.id}c${k}`} x={x0} y={base - (c.row + 1) * pitch} width={x1 - x0} height={pitch} fill={`url(#${pat})`} opacity={o} />);
        });
      });

      const cx = pitch / 2;
      const pattern = (key: string, hue: typeof ramp, glow: boolean) => (
        <pattern key={key} id={`${id}-${key}`} x={plot.x} y={base} width={pitch} height={pitch} patternUnits="userSpaceOnUse">
          {glow ? ledDot(cx, cx, hue) : <circle cx={cx} cy={cx} r={dot / 2} fill={hue.light} />}
        </pattern>
      );
      return (
        <g shapeRendering="auto">
          <defs>
            {pattern('off', ramp, false)}
            {pattern('on', ramp, true)}
            {pattern('sig', signal, true)}
          </defs>
          {/* The panel: every dot, unlit. */}
          <rect x={plot.x} y={top} width={snap(plot.x + plot.width, true) - plot.x} height={base - top} fill={`url(#${id}-off)`} opacity={LED.unlit} />
          {lit}
        </g>
      );
    },
  };
}

/** How far a falling row has come, 0..1: gravity, so it speeds up as it drops. */
function progress(f: {row: number; t: number}, panelRows: number, fallSecs: number) {
  if (f.t <= 0) return 0;
  const distance = Math.max(1, panelRows - 1 - f.row) / Math.max(1, panelRows - 1);
  const duration = fallSecs * Math.sqrt(distance); // a shorter drop lands sooner
  const p = f.t / duration;
  return p >= 1 ? 1 : p * p;
}
