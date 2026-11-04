import {useEffect, useRef, useSyncExternalStore} from 'react';
import {onFrame} from '../clock';
import {stepSprings, TRAVEL, type SpringConfig} from './spring';
import {useMotionMode} from './motion-mode';

/**
 * One travel store per chart: every animated channel of every mark (a bar's
 * height, a point's y) lives in flat arrays and advances together on the page
 * clock. Subscribers get one snapshot per frame, so React commits the chart
 * once per frame instead of once per mark (review §3).
 */
export interface Travel {
  /** Current values; read after a snapshot change. */
  readonly x: Float64Array;
  /** Set targets. New channels start at `enter`; `cut` jumps without travel. */
  set(targets: ArrayLike<number>, options?: {enter?: number; cut?: boolean}): void;
  /** Swap the spring, e.g. when the chart's material changes. Takes effect next frame. */
  configure(spring: SpringConfig): void;
  /** Advance by dt seconds; returns true while moving. The page clock calls this; benchmarks may too. */
  step(dt: number): boolean;
  subscribe(listener: () => void): () => void;
  version(): number;
}

export function createTravel(spring: SpringConfig = TRAVEL, clock = true): Travel {
  let x = new Float64Array(0);
  let v = new Float64Array(0);
  let to = new Float64Array(0);
  let config = spring;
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
    set(targets, {enter = 0, cut = false} = {}) {
      const n = targets.length;
      if (n !== x.length) {
        const nx = new Float64Array(n).fill(enter);
        const nv = new Float64Array(n);
        nx.set(x.subarray(0, Math.min(n, x.length)));
        nv.set(v.subarray(0, Math.min(n, v.length)));
        x = nx;
        v = nv;
        to = new Float64Array(n);
      }
      let changed = false;
      for (let i = 0; i < n; i++) {
        if (to[i] !== targets[i]) changed = true;
        to[i] = targets[i];
      }
      if (cut) {
        x.set(to);
        v.fill(0);
        emit();
        return;
      }
      if (changed && clock && !off) off = onFrame((dt) => travel.step(dt));
    },
    configure(next) {
      config = next;
    },
    step(dt) {
      const moving = stepSprings(x, v, to, dt, config);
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
export function useTravel(targets: ArrayLike<number>, {spring = TRAVEL, enter = 0}: {spring?: SpringConfig; enter?: number} = {}): Float64Array {
  const ref = useRef<Travel | null>(null);
  if (!ref.current) {
    ref.current = createTravel(spring);
    ref.current.set(targets, {cut: true});
  }
  const travel = ref.current;
  travel.configure(spring);
  const reduced = useMotionMode() === 'reduced';
  const key = Array.prototype.join.call(targets, ',');
  useEffect(() => {
    travel.set(targets, {enter, cut: reduced});
    // `key` stands for the target values.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, reduced, enter, travel]);
  useSyncExternalStore(travel.subscribe, travel.version, travel.version);
  return travel.x;
}
