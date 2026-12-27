import {createContext, useContext, useSyncExternalStore} from 'react';

/**
 * Motion mode for a chart subtree: 'auto' follows prefers-reduced-motion and
 * updates when the setting changes; 'full' and 'reduced' override it.
 * Each payoff declares what it becomes when reduced (review §2).
 */
export type MotionMode = 'auto' | 'full' | 'reduced';

export const MotionModeContext = /* @__PURE__ */ createContext<MotionMode>('auto');

const QUERY = '(prefers-reduced-motion: reduce)';

function subscribe(onChange: () => void) {
  if (typeof matchMedia !== 'function') return () => {};
  const mq = matchMedia(QUERY);
  mq.addEventListener('change', onChange);
  return () => mq.removeEventListener('change', onChange);
}

const reducedNow = () => typeof matchMedia === 'function' && matchMedia(QUERY).matches;

/** The resolved mode: 'full' or 'reduced'. The server renders the rest frame, so it reports 'full'. */
export function useMotionMode(): 'full' | 'reduced' {
  const mode = useContext(MotionModeContext);
  const reduced = useSyncExternalStore(subscribe, reducedNow, () => false);
  if (mode === 'auto') return reduced ? 'reduced' : 'full';
  return mode;
}
