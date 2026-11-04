/** Tiny scales: band and linear with nice ticks. No d3 (ARCHITECTURE.md, size). */

export interface BandScale {
  (index: number): number;
  bandwidth: number;
  step: number;
}

/** `count` bands across [start, end]; `padding` is the gap as a fraction of a step. */
export function bandScale(count: number, [start, end]: [number, number], padding = 0.33): BandScale {
  const step = (end - start) / Math.max(1, count - padding);
  const bandwidth = step * (1 - padding);
  const scale = ((i: number) => start + i * step) as BandScale;
  scale.bandwidth = bandwidth;
  scale.step = step;
  return scale;
}

/** A tick step of 1, 2 or 5 × 10^k giving about `count` intervals over `span`. */
function tickStep(span: number, count: number) {
  const raw = span / Math.max(1, count);
  const power = 10 ** Math.floor(Math.log10(raw));
  const unit = raw / power;
  return (unit >= 5 ? 10 : unit >= 2 ? 5 : unit >= 1 ? 2 : 1) * power;
}

export interface LinearScale {
  (value: number): number;
  domain: [number, number];
  ticks: number[];
}

/**
 * Linear scale from a value domain onto a pixel range. With `nice`, the domain
 * extends to whole tick steps so the top gridline is a round number.
 */
export function linearScale([d0, d1]: [number, number], [r0, r1]: [number, number], {nice = true, count = 3} = {}): LinearScale {
  let lo = d0;
  let hi = d1 === d0 ? d0 + 1 : d1;
  const step = tickStep(hi - lo, count);
  if (nice) {
    lo = Math.floor(lo / step) * step;
    hi = Math.ceil(hi / step) * step;
  }
  const ticks: number[] = [];
  for (let t = Math.ceil(lo / step) * step; t <= hi + step / 1e6; t += step) ticks.push(Number(t.toPrecision(12)));
  const k = (r1 - r0) / (hi - lo);
  const scale = ((v: number) => r0 + (v - lo) * k) as LinearScale;
  scale.domain = [lo, hi];
  scale.ticks = ticks;
  return scale;
}
