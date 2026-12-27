import {useCallback, useEffect, useLayoutEffect, useState, useSyncExternalStore} from 'react';

/** 'inherit' looks at the text color around the chart: dark text means a light page. */
export type Appearance = 'inherit' | 'light' | 'dark';

const useBeforePaint = typeof document === 'undefined' ? useEffect : useLayoutEffect;

/** Is this text color dark, so the page behind it is light? Any CSS color, read back as pixels. */
const inkIsDark = /* @__PURE__ */ (() => {
  const known = new Map<string, boolean>();
  return (color: string) => {
    let dark = known.get(color);
    if (dark === undefined) {
      const c = document.createElement('canvas').getContext('2d');
      if (!c) return false;
      c.fillStyle = color;
      c.fillRect(0, 0, 1, 1);
      const [r, g, b] = c.getImageData(0, 0, 1, 1).data;
      known.set(color, (dark = 0.299 * r + 0.587 * g + 0.114 * b < 128));
    }
    return dark;
  };
})();

/* One watcher for the page, however many charts are on it: themes change a class, a style or data-theme, or the system's scheme. */
const listeners = /* @__PURE__ */ new Set<() => void>();
let changes = 0;
let stop: (() => void) | null = null;
function watch() {
  const tell = () => {
    changes++;
    for (const l of listeners) l();
  };
  const observer = new MutationObserver(tell);
  for (const el of [document.documentElement, document.body]) observer.observe(el, {attributes: true, attributeFilter: ['class', 'style', 'data-theme']});
  const scheme = typeof matchMedia === 'function' ? matchMedia('(prefers-color-scheme: dark)') : null;
  scheme?.addEventListener('change', tell);
  return () => {
    observer.disconnect();
    scheme?.removeEventListener('change', tell);
  };
}
function subscribe(listener: () => void) {
  if (typeof MutationObserver === 'undefined') return () => {};
  listeners.add(listener);
  stop ??= watch();
  return () => {
    listeners.delete(listener);
    if (!listeners.size) {
      stop?.();
      stop = null;
    }
  };
}

/** Whether a chart is on a light page. The server draws for a dark one; the browser corrects it before paint. */
export function useOnLight(appearance: Appearance = 'inherit') {
  const [el, setEl] = useState<HTMLElement | null>(null);
  const [light, setLight] = useState(false);
  const change = useSyncExternalStore(subscribe, () => changes, () => 0);
  useBeforePaint(() => {
    if (el && appearance === 'inherit') setLight(inkIsDark(getComputedStyle(el).color));
  }, [el, appearance, change]);
  return [appearance === 'inherit' ? light : appearance === 'light', useCallback((node: HTMLElement | null) => setEl(node), [])] as const;
}
