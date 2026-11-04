/**
 * The library's spring: a damped harmonic oscillator integrated with
 * semi-implicit Euler, sub-stepped so stiff springs stay stable at 30fps.
 * Replaces motion's useSpring (ARCHITECTURE.md, revised plan step 1).
 */
export interface SpringConfig {
  stiffness: number;
  damping: number;
  mass: number;
}

/** Settles within ~0.5s with a small overshoot: the default travel. */
export const TRAVEL: SpringConfig = {stiffness: 170, damping: 22, mass: 1};

/** Distance and speed below which a spring is at rest, in the value's own units. */
const REST = 0.01;
const SUBSTEP = 1 / 240;

/**
 * Advance every channel of a spring set in place. `x` positions, `v`
 * velocities, `to` targets. Returns true while any channel still moves.
 */
export function stepSprings(x: Float64Array, v: Float64Array, to: Float64Array, dt: number, {stiffness, damping, mass}: SpringConfig): boolean {
  let moving = false;
  const steps = Math.max(1, Math.ceil(dt / SUBSTEP));
  const h = dt / steps;
  for (let i = 0; i < x.length; i++) {
    let xi = x[i];
    let vi = v[i];
    const target = to[i];
    if (Math.abs(target - xi) < REST && Math.abs(vi) < REST) {
      x[i] = target;
      v[i] = 0;
      continue;
    }
    for (let s = 0; s < steps; s++) {
      const a = (-stiffness * (xi - target) - damping * vi) / mass;
      vi += a * h;
      xi += vi * h;
    }
    x[i] = xi;
    v[i] = vi;
    moving = true;
  }
  return moving;
}
