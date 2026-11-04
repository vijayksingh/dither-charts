import {useRef, useState} from 'react';
import {prefersReducedMotion, useTicks} from './clock';

/* ─────────────────────────────────────────────────────────
 * DISSOLVE STORYBOARD (B-1)
 *
 * Read top-to-bottom. Time is in clock ticks (15fps, 66.7ms).
 * Example: a bar grows from 10 to 30 cells.
 *
 *  tick 0   the solid value edge leaves row 10
 *  tick 1   edge at row 12; rows 10-11 show their sparsest cells
 *           (lowest Bayer thresholds) and nothing else
 *  tick n   edge advances DISSOLVE.speed rows per tick; each row it
 *           passed fills in, one threshold band per tick, over
 *           DISSOLVE.spread ticks, so the material fills in behind
 *  tick 10  edge arrives at row 30 and stops
 *  tick 14  the last rows reach full density; the clock is released
 *
 * Shrinking plays the same film backwards. The edge retreats first, and
 * cells leave highest-threshold first, so the bar thins out before it
 * empties. Travel time scales with distance, which reads as mass.
 * ───────────────────────────────────────────────────────── */

export const DISSOLVE = {
  speed: 2,   // rows the edge travels per tick
  spread: 4,  // ticks a passed row takes to reach full density
};

export interface DissolveOptions {
  speed?: number;
  spread?: number;
}

/** A run of rows [start, end) at the same fill progress (0 empty .. 1 settled). */
export interface Band {
  start: number;
  end: number;
  progress: number;
}

export interface DissolveFrame {
  /** Row where the solid value edge sits. */
  edge: number;
  /** Rows with any cells drawn, bottom-up, run-length grouped. */
  bands: Band[];
  done: boolean;
}

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));

/**
 * The frame at `tick` of a dissolve from extent `from` to `to` (whole rows).
 * Pure: the same change always draws the same frames (B-3).
 */
export function dissolveFrame(from: number, to: number, tick: number, options: DissolveOptions = {}): DissolveFrame {
  const {speed, spread} = {...DISSOLVE, ...options};
  const grow = to >= from;
  const travel = Math.abs(to - from);
  const moved = Math.min(travel, Math.floor(tick * speed));
  const edge = grow ? from + moved : from - moved;

  const rows: number[] = [];
  const low = Math.min(from, to);
  const high = Math.max(from, to);
  for (let r = low; r < high; r++) {
    // Ticks until the edge passes row r.
    const passed = grow ? (r - from) / speed : (from - 1 - r) / speed;
    const p = clamp01((tick - Math.ceil(passed)) / spread);
    rows.push(grow ? p : 1 - p);
  }

  const bands: Band[] = low > 0 ? [{start: 0, end: low, progress: 1}] : [];
  rows.forEach((progress, i) => {
    if (progress === 0) return;
    const r = low + i;
    const prev = bands[bands.length - 1];
    if (prev && prev.end === r && prev.progress === progress) prev.end = r + 1;
    else bands.push({start: r, end: r + 1, progress});
  });

  return {edge, bands, done: tick >= Math.ceil(travel / speed) + spread};
}

/**
 * Steps a dissolve on the shared clock whenever `target` changes.
 * A change mid-dissolve retargets from the edge's current row.
 * Under reduced motion the change is a single cut (B-4).
 */
export function useDissolve(target: number, options: DissolveOptions = {}): DissolveFrame {
  const run = useRef({from: target, to: target, start: 0, tick: 0});
  const [frame, setFrame] = useState(() => dissolveFrame(target, target, 0, options));

  if (run.current.to !== target) {
    const cut = prefersReducedMotion();
    run.current = {from: cut ? target : frame.edge, to: target, start: run.current.tick, tick: run.current.tick};
  }

  const {from, to, start} = run.current;
  const current = dissolveFrame(from, to, run.current.tick - start, options);

  useTicks(!current.done, () => {
    run.current.tick++;
    const next = dissolveFrame(run.current.from, run.current.to, run.current.tick - run.current.start, options);
    setFrame(next);
    return !next.done;
  });

  return current;
}
