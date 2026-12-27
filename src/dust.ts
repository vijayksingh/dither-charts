import {lerpAt, type Forecast} from './forecast';

/* ─────────────────────────────────────────────────────────
 * DUST: uncertainty as dither (demo/prototypes/forecast.html, owner's pick)
 *
 *   wisps   the cloud is WISPS.count strands of different weight and width,
 *           curling tightly near the day and in longer sweeps far from it.
 *           The curls are drawn, not simulated. On every day the strands'
 *           centres are scaled to the forecast's own middle and spread, so the
 *           cloud sits where the numbers say; one curl means nothing.
 *   grain   a cell is lit when the density there passes its blue-noise rank.
 *           The ranks never move, so a cell switches only when its own chance
 *           changes (M-5: the grain never swims). Error diffusion would boil.
 *   weight  a guess is always lighter than what is known. Even the densest
 *           dust leaves gaps, and its ink thins where a value is less likely
 *           and as the days get further away.
 *   motion  only when disturbed: `stir` billows the strands and dies away, and
 *           `lag` lets far columns trail the near ones.
 * ───────────────────────────────────────────────────────── */
export const DUST = {
  count: 30,      // strands
  cover: 0.64,     // the most cells dust may fill: past this it reads as a solid shape
  faint: 0.44,    // ink's strength where a value is barely likely
  strong: 0.94,   // and where it is most likely
  fade: 0.25,     // how much of that strength the last day loses
  ink: 0.2,       // a day's dust as a share of the plot's height: the same amount, spread over more values
  strand: 0.145,  // a strand's width, in standard deviations
  billow: 0.6,    // how far a full stir pushes the strands
  settle: 0.55,   // seconds for a stir to die to a third
  trail: 0.55,    // seconds the far end trails the near end
  arrive: 0.7,    // seconds for the first cloud to spread out
};

const TAU = 6.283;
const TILE = 64;

interface Wisp {
  /** [frequency, size, phase] over log time: tight near the day, long far from it. */
  bends: readonly (readonly [number, number, number])[];
  weight: number;
  width: number;
  puff: readonly [number, number, number, number];
  sway: readonly [number, number, number];
}

function mulberry(a: number) {
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Made on first use: a chart that never draws dust never pays for it. */
let made: {ranks: Float32Array; wisps: Wisp[]} | null = null;
function grain() {
  if (made) return made;
  const rand = mulberry(11);
  // Blue-noise ranks: each next cell takes the emptiest place left on a tile that wraps.
  const N = TILE;
  const R = 7;
  const energy = new Float32Array(N * N);
  const ranks = new Float32Array(N * N).fill(-1);
  const kernel: [number, number, number][] = [];
  for (let i = 0; i < energy.length; i++) energy[i] = rand() * 1e-3;
  for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) kernel.push([dx, dy, Math.exp(-(dx * dx + dy * dy) / 4.5)]);
  for (let k = 0; k < N * N; k++) {
    let best = -1;
    let low = Infinity;
    for (let i = 0; i < energy.length; i++) if (ranks[i] < 0 && energy[i] < low) {
      low = energy[i];
      best = i;
    }
    ranks[best] = (k + 0.5) / (N * N);
    const bx = best % N;
    const by = Math.floor(best / N);
    for (const [dx, dy, e] of kernel) energy[((by + dy + N) % N) * N + ((bx + dx + N) % N)] += e;
  }
  const wisps = Array.from({length: DUST.count}, (): Wisp => ({
    bends: [[0.7, 1], [1.5, 0.85], [2.9, 0.5], [5.1, 0.2], [8.3, 0.08]].map(([w, a]) => [w * (0.8 + rand() * 0.4), a * (0.7 + rand() * 0.6), rand() * TAU] as const),
    weight: 0.25 + rand() ** 3 * 3.6, // a few heavy plumes, many faint threads
    width: 0.55 + rand() * 0.9,
    puff: [2 + rand() * 3, rand() * TAU, 7 + rand() * 6, rand() * TAU],
    sway: [(3 + rand() * 3) * 0.6, rand() * TAU, (2 + rand() * 3) * 2],
  }));
  return (made = {ranks, wisps});
}

export type Rgb = readonly [number, number, number];
export const rgbOf = (hex: string): Rgb => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as unknown as Rgb;

export interface DustScene {
  image: ImageData;
  /** The day at a column's centre, by index from the first datum. */
  dayAt: (col: number) => number;
  /** Rows from the plot's top for a value. */
  rowAt: (value: number) => number;
  /** The first column that isn't known yet. */
  from: number;
  day: number;
  end: number;
  /** Rows to move the cloud by while the last known value travels. */
  offset: number;
  forecast: (day: number) => Forecast;
  first: number;
  last: number;
  /** Rows above this are past the limit; -1 without one. */
  limitRow: number;
  /** [sparse, dense] tones on this side of the limit and past it. */
  tones: readonly [Rgb, Rgb];
  past: readonly [Rgb, Rgb];
  reveal: number;
  stir: number;
  clock: number;
  lag: Float32Array;
}

export function paintDust(s: DustScene) {
  const {ranks, wisps} = grain();
  const {data, width: cols, height: rows} = s.image;
  data.fill(0);
  const put = (c: number, r: number, [red, green, blue]: Rgb, alpha: number) => {
    const k = (r * cols + c) * 4;
    data[k] = red;
    data[k + 1] = green;
    data[k + 2] = blue;
    data[k + 3] = Math.round(255 * alpha);
  };
  const z = new Float32Array(wisps.length);
  const density = new Float32Array(rows);
  const perUnit = s.rowAt(0) - s.rowAt(1);
  const ink = DUST.ink * rows * 0.3989;

  for (let c = Math.max(0, s.from); c < cols; c++) {
    const day = s.dayAt(c);
    const arrive = Math.min(1, Math.max(0, s.reveal * 1.7 - ((day - s.day) / Math.max(1, s.end - s.day)) * 0.7));
    if (!arrive) continue;
    // This column still believes in a slightly older day while it catches up.
    const at = Math.min(s.lag[c], day - 0.01);
    const a = Math.max(s.first, Math.min(s.last, Math.floor(at)));
    const t = Math.min(1, Math.max(0, at - a));
    const A = s.forecast(a);
    const B = s.forecast(Math.min(s.last, a + 1));
    const mean = s.rowAt(lerpAt(A.mean, day) * (1 - t) + lerpAt(B.mean, day) * t) + s.offset;
    const sd = Math.max(0.4, (lerpAt(A.sd, day) * (1 - t) + lerpAt(B.sd, day) * t) * perUnit);
    const u = Math.log2(1 + (day - at) / 2.5) + (day - at) / 38;

    let sum = 0;
    let squares = 0;
    let total = 0;
    wisps.forEach((w, k) => {
      let v = 0;
      for (const [f, size, phase] of w.bends) v += size * Math.sin(f * u + phase);
      v += s.stir * DUST.billow * Math.sin(w.sway[0] * u - w.sway[2] * s.clock + w.sway[1]);
      z[k] = v;
      total += w.weight;
      sum += v * w.weight;
      squares += v * v * w.weight;
    });
    // Together the strands keep the forecast's own middle and spread on this day.
    const mid = sum / total;
    const scale = sd / Math.sqrt(Math.max(1e-6, squares / total - mid * mid));

    let top = rows;
    let bottom = 0;
    density.fill(0);
    wisps.forEach((w, k) => {
      const y = mean + (z[k] - mid) * scale;
      const wide = 0.5 + w.width * sd * DUST.strand;
      const puff = Math.max(0.12, 1 + 0.55 * Math.sin(w.puff[0] * u + w.puff[1]) + 0.35 * Math.sin(w.puff[2] * u + w.puff[3]));
      const r0 = Math.max(0, Math.floor(y - 3 * wide));
      const r1 = Math.min(rows, Math.ceil(y + 3 * wide));
      for (let r = r0; r < r1; r++) {
        const q = (r + 0.5 - y) / wide;
        density[r] += ((w.weight * puff) / total / wide) * Math.exp((-q * q) / 2);
      }
      top = Math.min(top, r0);
      bottom = Math.max(bottom, r1);
    });

    const near = 1 - DUST.fade * Math.min(1, Math.max(0, (day - s.day) / Math.max(1, s.end - s.day)));
    for (let r = top; r < bottom; r++) {
      const v = (1 - Math.exp(-ink * density[r])) * arrive;
      const rank = ranks[(r % TILE) * TILE + (c % TILE)];
      if (v * DUST.cover <= rank) continue;
      const [sparse, dense] = r < s.limitRow ? s.past : s.tones;
      // The rank picks which of the lit cells take the stronger ink, so the two mix evenly.
      put(c, r, v * v * DUST.cover > rank ? dense : sparse, (DUST.faint + (DUST.strong - DUST.faint) * v) * near);
    }
  }
}
