import {useEffect, useRef} from 'react';

/**
 * The page clock: one requestAnimationFrame loop for every chart on a page.
 * Two kinds of listener share it:
 *   onFrame  every animation frame, with dt in seconds: spring travel
 *   onTick   a 15fps step, like sprites on a handheld: retro payoffs
 * The loop runs only while someone listens, and browsers pause it in hidden
 * tabs (M-7). A slow frame never bursts to catch up: dt is capped and at most
 * one tick fires per frame, so a stall makes motion slower, never jumpier.
 */
export const FPS = 15;
export const TICK_MS = 1000 / FPS;
/** Longest frame step springs integrate over, in seconds. */
const MAX_DT = 1 / 30;

type TickListener = (tick: number) => void;
type FrameListener = (dt: number, now: number) => void;

const ticks = new Set<TickListener>();
const frames = new Set<FrameListener>();
let raf = 0;
let running = false;
let last = 0;
let carry = 0;
let tick = 0;

function loop(now: number) {
  const elapsed = now - last;
  last = now;
  const dt = Math.min(elapsed / 1000, MAX_DT);
  for (const listener of [...frames]) listener(dt, now);
  carry += Math.min(elapsed, TICK_MS);
  if (carry >= TICK_MS) {
    carry -= TICK_MS;
    tick++;
    for (const listener of [...ticks]) listener(tick);
  }
  raf = requestAnimationFrame(loop);
}

function start() {
  if (running) return;
  running = true;
  last = performance.now();
  carry = 0;
  raf = requestAnimationFrame(loop);
}

function stopIfIdle() {
  if (running && ticks.size === 0 && frames.size === 0) {
    running = false;
    cancelAnimationFrame(raf);
  }
}

/** The page clock's tick count; materials time their payoffs against it. */
export const currentTick = () => tick;

/** Listen to 15fps ticks; returns the unsubscribe. */
export function onTick(listener: TickListener): () => void {
  ticks.add(listener);
  start();
  return () => {
    ticks.delete(listener);
    stopIfIdle();
  };
}

/** Listen to every animation frame (dt in seconds, capped); returns the unsubscribe. */
export function onFrame(listener: FrameListener): () => void {
  frames.add(listener);
  start();
  return () => {
    frames.delete(listener);
    stopIfIdle();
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

/** prefers-reduced-motion, read now. Charts use the reactive `useMotionMode` instead. */
export function prefersReducedMotion() {
  return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
}
