/**
 * The forecast behind ForecastChart: a random walk with drift, computed only
 * from the days up to `day`.
 *
 *   drift     the average daily change over the last WINDOW known days,
 *             weekdays and weekends apart
 *   spread    s²h(1 + h/n): daily noise adding up over h days, plus doubt
 *             about the drift itself, which was learned from n days
 */
const WINDOW = 28;
/** Fewer known days than this say too little about the daily noise. */
export const MIN_HISTORY = 14;
/** The 10th and 90th percentiles of a normal, in standard deviations. */
export const Z80 = 1.2816;

export interface Forecast {
  /** The middle and the standard deviation for each day, by index from the first datum. */
  mean: Float64Array;
  sd: Float64Array;
}

export function forecastFrom(values: readonly number[], day: number, end: number, isWeekend: (i: number) => boolean): Forecast {
  const from = Math.max(1, day - WINDOW + 1);
  const n = Math.max(1, day - from + 1);
  const sum = [0, 0];
  const count = [0, 0];
  for (let i = from; i <= day; i++) {
    const k = +isWeekend(i);
    sum[k] += values[i] - values[i - 1];
    count[k]++;
  }
  const overall = (sum[0] + sum[1]) / n;
  const drift = sum.map((s, k) => (count[k] ? s / count[k] : overall));
  let ss = 0;
  for (let i = from; i <= day; i++) ss += (values[i] - values[i - 1] - drift[+isWeekend(i)]) ** 2;
  const s2 = ss / Math.max(1, n - 2);
  const mean = new Float64Array(end + 1);
  const sd = new Float64Array(end + 1);
  let m = values[day] ?? 0;
  for (let i = 0; i <= end; i++) {
    if (i <= day) {
      mean[i] = values[i];
      continue;
    }
    const h = i - day;
    m += drift[+isWeekend(i)];
    mean[i] = m;
    sd[i] = Math.sqrt(s2 * h * (1 + h / n));
  }
  return {mean, sd};
}

/** A normal's upper tail at z >= 0, without its exp(-z²/2) factor (Abramowitz & Stegun 26.2.17). */
function tail(z: number) {
  const t = 1 / (1 + 0.2316419 * z);
  return 0.3989423 * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274))));
}

function cdf(z: number) {
  const p = Math.exp((-z * z) / 2) * tail(Math.abs(z));
  return z > 0 ? 1 - p : p;
}

/** The chance that day `i` itself is at `limit` or past it. */
export const chanceAt = (f: Forecast, i: number, limit: number) => (f.sd[i] ? 1 - cdf((limit - f.mean[i]) / f.sd[i]) : +(f.mean[i] >= limit));

/**
 * The chance of having reached `limit` on any day up to `i`: higher than
 * `chanceAt`, because a value can touch the limit and fall back. It is the
 * reflection formula for a random walk with drift, taking the forecast's own
 * spread on day `i` as the walk's. The formula watches the value all the time
 * and these are daily readings, so the limit moves out by 0.5826 of a day's
 * noise (Broadie, Glasserman and Kou, 1997).
 */
export function chanceBy(f: Forecast, day: number, i: number, limit: number) {
  if (f.mean[day] >= limit) return 1;
  const watched = limit + 0.5826 * f.sd[day + 1];
  const gap = watched - f.mean[day];
  const s = f.sd[i];
  const move = f.mean[i] - f.mean[day];
  if (!s) return +(f.mean[i] >= limit);
  // Paths that touched the limit and came back under it. Written so that no exponent can overflow.
  const z = (gap + move) / s;
  const back = z >= 0 ? Math.exp(-((gap - move) ** 2) / (2 * s * s)) * tail(z) : Math.exp((2 * move * gap) / (s * s)) * cdf(-z);
  return Math.min(1, Math.max(chanceAt(f, i, limit), chanceAt(f, i, watched) + back));
}

/** The first day after `day` by which `limit` has been reached with at least a `p` chance; null within the horizon. */
export function firstDayBy(f: Forecast, day: number, limit: number, p: number) {
  for (let i = day + 1; i < f.mean.length; i++) if (chanceBy(f, day, i, limit) >= p) return i;
  return null;
}

/** Read an array at a fractional index. */
export function lerpAt(a: ArrayLike<number>, i: number) {
  if (a.length < 2) return a[0] ?? 0;
  const k = Math.min(a.length - 2, Math.max(0, Math.floor(i)));
  return a[k] + (a[k + 1] - a[k]) * (i - k);
}
