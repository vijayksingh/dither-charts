import type {ReactElement} from 'react';

/**
 * The chart material: ordered dither drawn as SVG cells.
 * Same Bayer 8x8 matrix and row order as dither-icons (M-1), whole-CSS-px
 * pitch (M-2), and dots only ever mix two neighbouring palette stops (M-3).
 * Patterns use userSpaceOnUse from the SVG origin, so every mark in a chart
 * shares one cell grid and neighbouring bars never show a seam (M-5).
 */
/**
 * The icons' Bayer 8x8 matrix (M-1), generated instead of stored: bits of
 * (x XOR y) and y interleaved from the most significant end. A test pins it
 * to dither-icons' literal matrix.
 */
export const BAYER: readonly number[] = Array.from({length: 64}, (_, i) => {
  const x = i & 7;
  const y = i >> 3;
  let v = 0;
  for (let b = 0; b < 3; b++) v |= (((x ^ y) >> b) & 1) << (5 - 2 * b) | ((y >> b) & 1) << (4 - 2 * b);
  return v;
});

/** 65 coverage levels: level n turns on the n cells with the lowest thresholds. */
export const LEVELS = 64;

/**
 * Charts quantise tone to 16 threshold bands (every 4th level) between two
 * stops. A band is the unit of every tone change (B-1), and a palette has a
 * small fixed set of patterns, so a scale can always render all of them.
 */
export const BANDS = 16;
const STEP = LEVELS / BANDS;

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
  return {lo, level: Math.round((v - lo) * BANDS) * STEP};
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
  /** A fill for a value in 0..1. Pure: any value maps to a pattern defs() renders. */
  fill(value: number): string;
  /** Every band's <pattern>, (stops - 1) x 15 of them. Render once per page or chart. */
  defs(): ReactElement;
}

/**
 * Fills for one palette at one pitch. Solid ends of each segment use the
 * stop color itself, so only the 15 partial bands per segment need patterns.
 */
export function createDitherScale(id: string, palette: readonly string[], pitch = 2): DitherScale {
  const key = (t: Tone) => `${id}-${t.lo}-${t.level}`;
  const tones: Tone[] = [];
  for (let lo = 0; lo < palette.length - 1; lo++) for (let b = 1; b < BANDS; b++) tones.push({lo, level: b * STEP});
  return {
    fill(value) {
      const t = toTone(value, palette.length);
      if (t.level === 0) return palette[t.lo];
      if (t.level === LEVELS) return palette[t.lo + 1];
      return `url(#${key(t)})`;
    },
    // Drawn in cells and scaled by the pitch, so cells stay whole CSS px (M-2).
    defs() {
      return (
        <defs>
          {tones.map((t) => (
            <pattern key={key(t)} id={key(t)} width={8} height={8} patternUnits="userSpaceOnUse" patternTransform={`scale(${pitch})`}>
              {palette[t.lo] !== 'transparent' && <rect width={8} height={8} fill={palette[t.lo]} />}
              <path fill={palette[t.lo + 1]} d={runs(t.level).map(([x, y, w]) => `M${x} ${y}h${w}v1h${-w}z`).join('')} />
            </pattern>
          ))}
        </defs>
      );
    },
  };
}
