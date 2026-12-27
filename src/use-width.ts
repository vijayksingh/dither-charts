import {useEffect, useLayoutEffect, useRef, useState} from 'react';

const useBeforePaint = typeof document === 'undefined' ? useEffect : useLayoutEffect;

/** The width a chart has been given, measured before paint. `fallback` is used on the server and before the first read. */
export function useWidth<E extends HTMLElement>(fallback: number) {
  const ref = useRef<E>(null);
  const [width, setWidth] = useState(fallback);
  useBeforePaint(() => {
    const el = ref.current;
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
  }, []);
  return [ref, width] as const;
}
