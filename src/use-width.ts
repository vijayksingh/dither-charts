import {useEffect, useLayoutEffect, useState} from 'react';

const useBeforePaint = typeof document === 'undefined' ? useEffect : useLayoutEffect;

/**
 * The width an element has been given, measured before paint. Pass the first
 * item as its `ref`: a plot may mount late, after loading. `fallback` is used
 * on the server and before the first read.
 */
export function useWidth<E extends HTMLElement>(fallback: number) {
  const [el, ref] = useState<E | null>(null);
  const [width, setWidth] = useState(fallback);
  useBeforePaint(() => {
    if (!el) return;
    const read = () => {
      const w = el.clientWidth;
      if (w) setWidth(w);
    };
    read();
    if (typeof ResizeObserver === 'undefined') return;
    const watch = new ResizeObserver(read);
    watch.observe(el);
    return () => watch.disconnect();
  }, [el]);
  return [ref, width] as const;
}
