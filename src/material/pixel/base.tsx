import type {ReactNode} from 'react';
import {DATA_TRAVEL} from '../../engine/travel';
import type {Mark, MarkState, MaterialBase, PaintContext} from '../types';

/* ─────────────────────────────────────────────────────────
 * PIXEL MATERIAL: pixel art (demo/prototypes/pixel.html, owner's pick)
 *
 * Every mark is drawn in visible 4px pixels, shaded the way a pixel artist
 * shades a sprite, with one light from the top-left (M-4).
 *
 * LIGHT: the pointer is a light. Pixels near it glow, and each new pixel it
 *   enters sends a slow, soft ripple through the grid of every mark. Keyboard
 *   focus lights the focused mark the same way. Brightness is quantised, so
 *   the light is pixelated too. Reduced motion: the glow only, no ripples.
 *   Each painter keeps its own ripples; the light itself (`lighter`) is shared.
 * ───────────────────────────────────────────────────────── */

/** px per pixel. Painters read this, not PIXEL.size: a property read at module level would not tree-shake. */
export const SIZE = 4;
const LIGHT = {
  radius: 26,         // px the pointer's own glow reaches
  near: 0.5,          // brightness at the pointer
  speed: 140,         // px/s a ripple travels
  ring: 12,           // px a ripple's width
  wave: 0.22,         // a ripple's brightness
  life: 900,          // ms a ripple lasts
  every: 160,         // ms between ripples, at most
  steps: 8,           // brightness levels
  ceiling: 0.5,       // the brightest a lit pixel gets
};

export const PIXEL = {
  size: SIZE,
  fall: 260,          // ms for a row to fall the plot's full height
  dropGap: 40,        // ms between falling rows, before the stagger cap
  light: LIGHT,
  sprite: 6,          // pixels across a cell
  albedo: [0.45, 0.7, 0.8, 0.9, 1], // how much light a cell reflects, by step (empty first)
  socket: 'color-mix(in oklab, currentColor 9%, transparent)',
  litPixel: 30,       // % highlight in a cell's lit pixel
};

const P = SIZE;
const L = LIGHT;

/** One painter's ripples, on its own clock. */
export interface Waves {
  time: number;
  cell: string;
  last: number;
  waves: {x: number; y: number; t: number}[];
}

export type Source = {x: number; y: number} | null;

export const mix = (a: string, b: string, pct: number) => `color-mix(in oklab, ${a}, ${b} ${pct}%)`;

export const initWaves = (): Waves => ({time: 0, cell: '', last: -1, waves: []});

/** Where the light comes from: the pointer, else the keyboard-focused mark. */
export function sourceOf(marks: readonly Mark[], states: readonly MarkState[], ctx: PaintContext): Source {
  if (ctx.pointer) return ctx.pointer;
  const focused = states.findIndex((s) => s.focused);
  const f = marks[focused];
  if (f?.kind === 'bar') return {x: f.x + f.width, y: f.y + f.height / 2};
  if (f) return {x: f.x + f.width / 2, y: f.kind === 'cell' || f.kind === 'sector' ? f.y + f.height / 2 : f.y};
  return null;
}

/** Each new pixel the light enters sends a ripple; true while any ripple lives. */
export function stepWaves(g: Waves, source: Source, ctx: PaintContext) {
  g.time += ctx.dt;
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
}

/**
 * The light over one painter's pixels: `lit` adds the pointer's glow plus the
 * ripples, quantised, at one pixel's centre, times its albedo, to `light`.
 */
export function lighter(source: Source, g: Waves, ctx: PaintContext) {
  const light: ReactNode[] = [];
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
  return {lit, light, glowing: !!source || g.waves.length > 0};
}

/** The sprites with the light over them. */
export const lightOver = (sprites: ReactNode, light: ReactNode) => (
  <g>
    {sprites}
    <g pointerEvents="none">{light}</g>
  </g>
);

export const base: MaterialBase = {motion: {travel: DATA_TRAVEL, clock: 'frame'}, grain: SIZE};
