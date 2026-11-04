import {useCallback, useState} from 'react';
import {prefersReducedMotion, useTicks} from './clock';
import {BANDS} from './dither';

/* ─────────────────────────────────────────────────────────
 * AFTERGLOW STORYBOARD (Attention layer, CRT phosphor)
 *
 * The pointer or keyboard focus is the beam; a mark's cells are phosphor.
 * Time is in clock ticks (15fps).
 *
 *  enter    the mark lights at once: tone + GLOW.lift (no ramp in)
 *  held     stays lit; that is the bloom
 *  leave+1  glow 0.6   } one step per tick, so the tone
 *  leave+2  glow 0.3   } falls through threshold bands
 *  leave+3  glow 0.1   } and cells switch off in Bayer order
 *  leave+4  back to rest; the clock is released
 *
 * Sweeping across marks leaves a decaying trail behind the pointer.
 * Value, edge and grid never change; only density does.
 * ───────────────────────────────────────────────────────── */

// A pure call, not a bare literal: it reads another module's tokens, which would keep it in every bundle.
export const GLOW = /* @__PURE__ */ (() => ({
  lift: 0.3,                      // tone added at full glow
  decay: [1, 0.6, 0.3, 0.1, 0],   // glow by ticks since release
  ceiling: 1 - 1 / BANDS,         // lit never turns solid: solid fill belongs to selection
}))();

export interface Afterglow {
  /** 0..1 glow of a mark. */
  glow(key: string | number): number;
  /** Tone with glow applied, for a mark at rest tone `tone`. */
  lit(key: string | number, tone: number): number;
  /** Light a mark and keep it lit (pointer over it, or keyboard-active). */
  hold(key: string | number): void;
  /** Let a held mark decay. */
  release(key: string | number): void;
  /** Pointer and focus handlers that make a mark a phosphor target. Spread onto the mark with data-glow={key}. */
  bind(key: string | number): {
    'data-glow': string;
    onPointerEnter(): void;
    onPointerLeave(): void;
    onFocus(): void;
    onBlur(): void;
  };
}

/**
 * Afterglow for a set of marks. Held marks stay at full glow; released marks
 * step down GLOW.decay on the shared clock. Under reduced motion a release is
 * a cut, so the held highlight is static and leaves no trail (B-4).
 */
export function useAfterglow(): Afterglow {
  // Ticks since release per key; -1 while held. Missing = at rest.
  const [since, setSince] = useState<ReadonlyMap<string, number>>(new Map());

  const update = useCallback((fn: (next: Map<string, number>) => void) => {
    setSince((prev) => {
      const next = new Map(prev);
      fn(next);
      return next;
    });
  }, []);

  const hold = useCallback((k: string) => {
    update((m) => m.set(k, -1));
  }, [update]);

  const release = useCallback((k: string) => {
    update((m) => (prefersReducedMotion() ? m.delete(k) : m.set(k, 0)));
  }, [update]);

  const decaying = [...since.values()].some((t) => t >= 0);
  useTicks(decaying, () => {
    update((m) => {
      for (const [k, t] of m) {
        if (t < 0) continue;
        if (t + 1 >= GLOW.decay.length - 1) m.delete(k);
        else m.set(k, t + 1);
      }
    });
  });

  const glow = (key: string | number) => {
    const t = since.get(String(key));
    if (t === undefined) return 0;
    return GLOW.decay[Math.max(0, t)];
  };

  return {
    glow,
    hold: (key) => hold(String(key)),
    release: (key) => release(String(key)),
    lit: (key, tone) => Math.min(Math.max(tone, GLOW.ceiling), tone + glow(key) * GLOW.lift),
    bind: (key) => {
      const k = String(key);
      return {
        'data-glow': k,
        onPointerEnter: () => hold(k),
        onPointerLeave: () => !document.activeElement?.matches(`[data-glow="${k}"]`) && release(k),
        onFocus: () => hold(k),
        onBlur: () => release(k),
      };
    },
  };
}
