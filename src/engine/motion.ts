/**
 * The library's motion system: timing ROLES, not per-component numbers.
 * Every material maps its personality onto these roles, and a test keeps
 * every interaction inside the budget. Tokens and rules after transitions.dev
 * (docs/research/TRANSITIONS.md §2–3):
 *
 *   - data never overshoots: a bar at 100 never draws 108
 *   - closes are faster and quieter than opens
 *   - hover in is direct; hover out may be springier
 *   - stagger is 40ms per item, never more than 280ms in total
 *   - data arrives within MOTION.budget; decoration may add MOTION.tail
 *   - a retarget continues from where things are, with no new wait
 */

/** Cubic-bezier easing, solved for x with Newton's method plus bisection. */
export type Ease = (t: number) => number;

export function bezier(x1: number, y1: number, x2: number, y2: number): Ease {
  const a = (p1: number, p2: number) => 1 - 3 * p2 + 3 * p1;
  const b = (p1: number, p2: number) => 3 * p2 - 6 * p1;
  const c = (p1: number) => 3 * p1;
  const at = (t: number, p1: number, p2: number) => ((a(p1, p2) * t + b(p1, p2)) * t + c(p1)) * t;
  const slope = (t: number, p1: number, p2: number) => 3 * a(p1, p2) * t * t + 2 * b(p1, p2) * t + c(p1);
  return (x) => {
    if (x <= 0) return 0;
    if (x >= 1) return 1;
    let t = x;
    for (let i = 0; i < 8; i++) {
      const dx = at(t, x1, x2) - x;
      const d = slope(t, x1, x2);
      if (Math.abs(dx) < 1e-6) break;
      if (Math.abs(d) < 1e-6) break;
      t -= dx / d;
    }
    if (t < 0 || t > 1 || Math.abs(at(t, x1, x2) - x) > 1e-4) {
      let lo = 0;
      let hi = 1;
      for (let i = 0; i < 24; i++) {
        t = (lo + hi) / 2;
        if (at(t, x1, x2) < x) lo = t;
        else hi = t;
      }
    }
    return at(t, y1, y2);
  };
}

export const EASE = {
  /** The default: settles softly, no overshoot. */
  smooth: /* @__PURE__ */ bezier(0.22, 1, 0.36, 1),
  inOut: /* @__PURE__ */ bezier(0.42, 0, 0.58, 1),
  /** About 4% overshoot: entrances and decoration only, never data. */
  bounce: /* @__PURE__ */ bezier(0.34, 1.36, 0.64, 1),
};

/** Durations in ms, by role. */
export const DURATION = {
  stagger: 40,
  micro: 80,
  quick: 150,
  fast: 250,
  medium: 350,
  slow: 400,
  emphasis: 500,
};

export interface Timing {
  duration: number; // ms
  ease: Ease;
}

/** The roles every material maps onto. */
export const MOTION = {
  /** A value grows (or a mark enters): the open. */
  grow: {duration: DURATION.slow, ease: EASE.smooth} as Timing,
  /** A value shrinks (or a mark leaves): the close, faster and plain. */
  shrink: {duration: DURATION.fast, ease: EASE.smooth} as Timing,
  hoverIn: {duration: 200, ease: EASE.smooth} as Timing,
  hoverOut: {duration: DURATION.medium, ease: EASE.bounce} as Timing,
  /** Selection moving between marks. */
  select: {duration: DURATION.medium, ease: EASE.smooth} as Timing,
  /** Ms between items; the total is capped by staggerTotal. */
  stagger: DURATION.stagger,
  staggerTotal: 280,
  /** Data is readable within this, stagger included. */
  budget: 700,
  /** Decoration (a landing beat) may run this much past the budget, never data. */
  tail: 200,
};

/** Per-item stagger for `count` items, capped so the total stays within MOTION.staggerTotal. */
export const staggerOf = (count: number) => (count > 1 ? Math.min(MOTION.stagger, MOTION.staggerTotal / (count - 1)) : 0);

/** A timed value: from → to over a Timing, after a delay. Seconds throughout. */
export interface Tween {
  from: number;
  to: number;
  t: number; // seconds elapsed since set, including delay
  delay: number;
  timing: Timing;
}

export const tween = (value: number): Tween => ({from: value, to: value, t: 1e9, delay: 0, timing: MOTION.grow});

export function tweenValue(w: Tween): number {
  const p = (w.t - w.delay) / (w.timing.duration / 1000);
  if (p <= 0) return w.from;
  if (p >= 1) return w.to;
  return w.from + (w.to - w.from) * w.timing.ease(p);
}

export const tweenDone = (w: Tween) => w.t >= w.delay + w.timing.duration / 1000;

/**
 * Retarget a tween from wherever it is now. A tween already moving keeps
 * going with no new wait; one at rest may wait `delay` (stagger).
 */
export function retarget(w: Tween, to: number, timing: Timing, delay = 0) {
  if (w.to === to) return;
  const moving = !tweenDone(w);
  w.from = tweenValue(w);
  w.to = to;
  w.t = 0;
  w.delay = moving ? 0 : delay;
  w.timing = timing;
}
