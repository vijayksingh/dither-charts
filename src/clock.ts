import {useEffect, useRef} from 'react';

/**
 * stepClock: the one clock every kit motion runs on (BEHAVIOUR.md, Time layer).
 * A shared 15fps tick, so every chart on a page steps in phase, like sprites
 * on a handheld. One requestAnimationFrame loop serves all subscribers and
 * runs only while someone listens.
 *
 * A slow or hidden frame never bursts to catch up: at most one tick fires per
 * animation frame, so a dropped frame makes motion slower, never jumpier.
 * Browsers pause rAF in hidden tabs, which pauses the clock with them (M-7).
 */
export const FPS = 15;
export const TICK_MS = 1000 / FPS;

type Listener = (tick: number) => void;

const listeners = new Set<Listener>();
let frame = 0;
let last = 0;
let carry = 0;
let tick = 0;

function loop(now: number) {
  carry += Math.min(now - last, TICK_MS);
  last = now;
  if (carry >= TICK_MS) {
    carry -= TICK_MS;
    tick++;
    for (const listener of [...listeners]) listener(tick);
  }
  frame = requestAnimationFrame(loop);
}

/** Listen to ticks; returns the unsubscribe. The loop stops with the last listener. */
export function onTick(listener: Listener): () => void {
  listeners.add(listener);
  if (listeners.size === 1) {
    last = performance.now();
    carry = 0;
    frame = requestAnimationFrame(loop);
  }
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) cancelAnimationFrame(frame);
  };
}

/**
 * Run `step` on each tick while `active`. `step` returns false when its motion
 * has finished, which releases the clock. Always reads the latest `step`.
 */
export function useTicks(active: boolean, step: (tick: number) => boolean | void) {
  const ref = useRef(step);
  ref.current = step;
  useEffect(() => {
    if (!active) return;
    let off = () => {};
    off = onTick((t) => {
      if (ref.current(t) === false) off();
    });
    return () => off();
  }, [active]);
}

/** prefers-reduced-motion, read live. Kit motion becomes a single cut when true (B-4). */
export function prefersReducedMotion() {
  return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
}
