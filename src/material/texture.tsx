import {BAYER} from '../dither';
import type {Ramp} from './types';

/* ─────────────────────────────────────────────────────────
 * TEXTURES (demo/prototypes/donut-r2.html, 5 · Raised textures)
 *
 * Patterns that tell marks apart inside one ramp: dots, stripes, blocks,
 * lines, a grid and checks. Each mixes two of the ramp's stops, and no two
 * share both a pattern and a pair. Drawn as SVG patterns on the page's cell
 * grid. The coarse set repeats every few cells, for materials whose cells are
 * too large for the fine one.
 * ───────────────────────────────────────────────────────── */

interface Texture {
  w: number; // tile size, cells
  h: number;
  lo: number; // ramp stop under the pattern
  hi: number; // ramp stop of the pattern
  on: (x: number, y: number) => boolean;
}

const FINE: readonly Texture[] = [
  {w: 8, h: 8, lo: 2, hi: 3, on: (x, y) => BAYER[y * 8 + x] < 51},
  {w: 6, h: 6, lo: 1, hi: 3, on: (x, y) => (x + y) % 6 < 3},
  {w: 12, h: 6, lo: 1, hi: 4, on: (x, y) => Math.hypot((x % 6) - 2.5, ((y + (x < 6 ? 0 : 3)) % 6) - 2.5) < 1.9},
  {w: 1, h: 4, lo: 0, hi: 2, on: (_x, y) => y < 2},
  {w: 6, h: 6, lo: 1, hi: 2, on: (x, y) => x < 2 || y < 2},
  {w: 8, h: 8, lo: 1, hi: 3, on: (x, y) => x < 4 === y < 4},
];
const COARSE: readonly Texture[] = [
  {w: 2, h: 2, lo: 2, hi: 3, on: (x, y) => x + y > 0},
  {w: 3, h: 3, lo: 1, hi: 3, on: (x, y) => (x + y) % 3 === 0},
  {w: 2, h: 2, lo: 2, hi: 4, on: (x, y) => x === y},
  {w: 1, h: 2, lo: 1, hi: 2, on: (_x, y) => y === 0},
  {w: 2, h: 2, lo: 0, hi: 2, on: (x, y) => x === y},
  {w: 2, h: 1, lo: 1, hi: 3, on: (x) => x === 0},
];

export const TEXTURE_COUNT = FINE.length;
export const textureFill = (id: string, index: number) => `url(#${id}-texture-${index % TEXTURE_COUNT})`;

/** One texture in one ramp. `tones` replaces the pattern's own two stops, for marks that also have a palette each. */
export function texturePattern(id: string, ramp: Ramp, cell: number, index: number, tones?: readonly [number, number]) {
  const set = cell > 4 ? COARSE : FINE;
  const {w, h, lo, hi, on} = set[index % set.length];
  let d = '';
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (on(x, y)) d += `M${x} ${y}h1v1h-1z`;
  return (
    <pattern key={index} id={`${id}-texture-${index}`} width={w} height={h} patternUnits="userSpaceOnUse" patternTransform={`scale(${cell})`} shapeRendering="crispEdges">
      <rect width={w} height={h} fill={ramp.stops[tones?.[0] ?? lo]} />
      <path d={d} fill={ramp.stops[tones?.[1] ?? hi]} />
    </pattern>
  );
}

/** The first `count` textures of a ramp, for one chart. `cell` is px per cell. */
export function textureDefs(id: string, ramp: Ramp, cell: number, count: number) {
  return <defs>{Array.from({length: Math.min(count, TEXTURE_COUNT)}, (_, i) => texturePattern(id, ramp, cell, i))}</defs>;
}
