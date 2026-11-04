import type {ReactElement} from 'react';

/**
 * The chart material: ordered dither drawn as SVG cells.
 * Same Bayer 8x8 matrix and row order as dither-icons (M-1), whole-CSS-px
 * pitch (M-2), and dots only ever mix two neighbouring palette stops (M-3).
 * Patterns use userSpaceOnUse from the SVG origin, so every mark in a chart
 * shares one cell grid and neighbouring bars never show a seam (M-5).
 */
export const BAYER = [
  0, 32, 8, 40, 2, 34, 10, 42, 48, 16, 56, 24, 50, 18, 58, 26, 12, 44, 4, 36, 14, 46, 6, 38, 60, 28, 52, 20, 62, 30, 54, 22,
  3, 35, 11, 43, 1, 33, 9, 41, 51, 19, 59, 27, 49, 17, 57, 25, 15, 47, 7, 39, 13, 45, 5, 37, 63, 31, 55, 23, 61, 29, 53, 21,
] as const;

/** 65 coverage levels: level n turns on the n cells with the lowest thresholds. */
export const LEVELS = 64;

/** The icons' ink on real gaps: the default for accents and single series. */
export const INK = ['transparent', 'currentColor'] as const;

export interface Tone {
  /** Lower stop index. */
  lo: number;
  /** Cells drawn in stop lo + 1, 0..64. */
  level: number;
}

/** Map a value in 0..1 onto a palette of `stops` colors (M-3). */
export function toTone(value: number, stops: number): Tone {
  const v = Math.min(1, Math.max(0, value)) * (stops - 1);
  const lo = Math.min(stops - 2, Math.floor(v));
  return {lo, level: Math.round((v - lo) * LEVELS)};
}

/** Round to the cell grid, so mark edges never cut a cell. */
export const snap = (x: number, pitch: number) => Math.round(x / pitch) * pitch;

/** Horizontal runs of on-cells in one 8x8 tile, as [x, y, width] in cells. */
function runs(level: number): [number, number, number][] {
  const out: [number, number, number][] = [];
  for (let y = 0; y < 8; y++) {
    let start = -1;
    for (let x = 0; x <= 8; x++) {
      const on = x < 8 && BAYER[y * 8 + x] < level;
      if (on && start < 0) start = x;
      if (!on && start >= 0) {
        out.push([start, y, x - start]);
        start = -1;
      }
    }
  }
  return out;
}

export interface DitherScale {
  /** A fill for a value in 0..1; registers its pattern. */
  fill(value: number): string;
  /** The <pattern> defs for every fill requested so far. Render after marks are computed. */
  defs(): ReactElement;
}

/**
 * One per chart. Call fill() while computing marks, then render defs()
 * inside the same <svg>. Solid ends of the ramp skip the pattern entirely.
 */
export function createDitherScale(id: string, palette: readonly string[], pitch = 2): DitherScale {
  const used = new Map<string, Tone>();
  const key = (t: Tone) => `${id}-${t.lo}-${t.level}`;
  return {
    fill(value) {
      const t = toTone(value, palette.length);
      if (t.level === 0) return palette[t.lo];
      if (t.level === LEVELS) return palette[t.lo + 1];
      used.set(key(t), t);
      return `url(#${key(t)})`;
    },
    defs() {
      const size = 8 * pitch;
      return (
        <defs>
          {[...used].map(([k, t]) => (
            <pattern key={k} id={k} width={size} height={size} patternUnits="userSpaceOnUse">
              {palette[t.lo] !== 'transparent' && <rect width={size} height={size} fill={palette[t.lo]} />}
              <path
                fill={palette[t.lo + 1]}
                d={runs(t.level)
                  .map(([x, y, w]) => `M${x * pitch} ${y * pitch}h${w * pitch}v${pitch}h${-w * pitch}z`)
                  .join('')}
              />
            </pattern>
          ))}
        </defs>
      );
    },
  };
}
