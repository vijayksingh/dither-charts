import {useEffect, useRef, useSyncExternalStore} from 'react';
import {onFrame} from '../clock';
import {MOTION, retarget, staggerOf, tween, tweenDone, tweenValue, type Timing, type Tween} from './motion';
import {useMotionMode} from './motion-mode';

/**
 * One travel store per chart: every animated channel of every mark (a bar's
 * height, a point's y) advances together on the page clock, and subscribers
 * get one snapshot per frame, so React commits the chart once per frame
 * instead of once per mark (review §3).
 *
 * Channels move on the motion roles (engine/motion.ts): a rising value takes
 * `grow`, a falling one the faster `shrink`; neither overshoots, because data
 * never draws past its value. Channels at rest start `stagger` apart, capped
 * in total; a channel already moving retargets from where it is, no wait.
 */
export interface TravelConfig {
  grow: Timing;
  shrink: Timing;
  /** Stagger channels that start from rest (MOTION.stagger, capped). */
  stagger: boolean;
  /** Ms each channel waits, by index; it replaces `stagger` and applies in both directions. */
  delay?: (index: number) => number;
}

export const DATA_TRAVEL: TravelConfig = {grow: MOTION.grow, shrink: MOTION.shrink, stagger: true};

export interface Travel {
  /** Current values; read after a snapshot change. */
  readonly x: Float64Array;
  /**
   * Set targets. New channels start at `enter`; `cut` jumps without travel.
   * `rising` says which direction is growth (default: larger is growth).
   */
  set(targets: ArrayLike<number>, options?: {enter?: number; cut?: boolean; rising?: (from: number, to: number) => boolean}): void;
  /** Swap the timing, e.g. when the chart's material changes. */
  configure(config: TravelConfig): void;
  /** Advance by dt seconds; returns true while moving. The page clock calls this; benchmarks may too. */
  step(dt: number): boolean;
  subscribe(listener: () => void): () => void;
  version(): number;
}

export function createTravel(config: TravelConfig = DATA_TRAVEL, clock = true): Travel {
  let x = new Float64Array(0);
  let tweens: Tween[] = [];
  let timing = config;
  let version = 0;
  let off: (() => void) | null = null;
  const listeners = new Set<() => void>();
  const emit = () => {
    version++;
    for (const l of listeners) l();
  };

  const travel: Travel = {
    get x() {
      return x;
    },
    set(targets, {enter = 0, cut = false, rising = (a: number, b: number) => b > a} = {}) {
      const n = targets.length;
      if (n !== tweens.length) {
        tweens = Array.from({length: n}, (_, i) => tweens[i] ?? tween(enter));
        const nx = new Float64Array(n);
        tweens.forEach((w, i) => (nx[i] = tweenValue(w)));
        x = nx;
      }
      if (cut) {
        tweens.forEach((w, i) => {
          w.from = w.to = targets[i];
          w.t = 1e9;
          x[i] = targets[i];
        });
        emit();
        return;
      }
      const gap = timing.stagger ? staggerOf(n) / 1000 : 0;
      let changed = false;
      tweens.forEach((w, i) => {
        if (w.to === targets[i]) return;
        const up = rising(tweenValue(w), targets[i]);
        // Opens stagger; closes go together and faster (transitions.dev §3.2).
        retarget(w, targets[i], up ? timing.grow : timing.shrink, timing.delay ? timing.delay(i) / 1000 : up ? i * gap : 0);
        changed = true;
      });
      if (changed && clock && !off) off = onFrame((dt) => travel.step(dt));
    },
    configure(next) {
      timing = next;
    },
    step(dt) {
      let moving = false;
      tweens.forEach((w, i) => {
        w.t += dt;
        x[i] = tweenValue(w);
        if (!tweenDone(w)) moving = true;
      });
      emit();
      if (!moving && off) {
        off();
        off = null;
      }
      return moving;
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
        if (listeners.size === 0 && off) {
          off();
          off = null;
        }
      };
    },
    version: () => version,
  };
  return travel;
}

/**
 * Animate `targets` for one chart and re-render it once per frame while they
 * travel. The first render shows the targets themselves, so SSR and the rest
 * frame need no clock. Under reduced motion every change is a cut.
 */
export function useTravel(
  targets: ArrayLike<number>,
  {config = DATA_TRAVEL, enter = 0, rising}: {config?: TravelConfig; enter?: number; rising?: (from: number, to: number) => boolean} = {},
): Float64Array {
  const ref = useRef<Travel | null>(null);
  if (!ref.current) {
    ref.current = createTravel(config);
    ref.current.set(targets, {cut: true});
  }
  const travel = ref.current;
  travel.configure(config);
  const reduced = useMotionMode() === 'reduced';
  const key = Array.prototype.join.call(targets, ',');
  useEffect(() => {
    travel.set(targets, {enter, cut: reduced, rising});
    // `key` stands for the target values.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, reduced, enter, travel]);
  useSyncExternalStore(travel.subscribe, travel.version, travel.version);
  return travel.x;
}
