import {useEffect, useRef, useState, type SVGProps} from 'react';
import {onFrame} from '../clock';
import {useMotionMode} from '../engine/motion-mode';
import {JellyLight, push, still, wobble, type Wobble} from '../material/gooey/jelly';
import type {Ramp} from '../material/types';

/* ─────────────────────────────────────────────────────────
 * JELLY for the charts that draw their own marks: radar, gauge, scatter,
 * intervals, matrix and several lines. Bars, ranked bars and lines get theirs
 * from the gooey material.
 *
 * `shape` draws the body for a wobble. A change of `touch` pushes it.
 * ───────────────────────────────────────────────────────── */

export function Jelly({shape, touch, arrives = false, ...path}: {shape: (w: Wobble) => string; touch: unknown; /** It is only drawn while it is touched, so being drawn is the first push. */ arrives?: boolean} & Omit<SVGProps<SVGPathElement>, 'd'>) {
  const ref = useRef<SVGPathElement>(null);
  const w = useState(still)[0];
  const reduced = useMotionMode() === 'reduced';
  const latest = useRef(shape);
  latest.current = shape;
  const before = useRef<unknown>(arrives ? null : touch);
  useEffect(() => {
    if (reduced) {
      // Motion can be turned off in the middle of a wobble.
      Object.assign(w, still());
      ref.current?.setAttribute('d', latest.current(w));
    }
    const pushed = before.current !== touch;
    before.current = touch;
    if (reduced || !pushed) return;
    // Leaving gives a little of the push back.
    push(w, touch !== null && touch !== false);
    const off = onFrame((dt) => {
      const moving = wobble(w, dt);
      ref.current?.setAttribute('d', latest.current(w));
      if (!moving) off();
    });
    return off;
  }, [touch, reduced, w]);
  return <path ref={ref} d={shape(w)} shapeRendering="auto" {...path} />;
}

const f = (n: number) => +n.toFixed(2);

/** The body under a line. Its skin jiggles between the points and holds still at each one. */
export function JellyArea({id, points, base, ramp, touch}: {id: string; points: readonly (readonly [number, number])[]; base: number; ramp: Ramp; touch: unknown}) {
  const [x0, x1] = [points[0][0], points[points.length - 1][0]];
  const step = points[1][0] - points[0][0];
  const top = Math.min(...points.map((p) => p[1]));
  const shape = ({sway}: Wobble) => {
    let d = '';
    for (let x = x0; ; x = Math.min(x1, x + 3)) {
      const u = (x - x0) / step;
      const i = Math.min(points.length - 2, Math.floor(u));
      const y = points[i][1] + (points[i + 1][1] - points[i][1]) * (u - i);
      d += `${d ? 'L' : 'M'}${f(x)} ${f(Math.min(base, y + 4 * sway * Math.sin(Math.PI * u)))}`;
      if (x >= x1) break;
    }
    const r = Math.min(6, (x1 - x0) / 2);
    return `${d}L${x1} ${base - r}Q${x1} ${base} ${f(x1 - r)} ${base}L${f(x0 + r)} ${base}Q${x0} ${base} ${x0} ${base - r}Z`;
  };
  return (
    <g>
      <defs>
        <linearGradient id={`${id}-fill`} gradientUnits="userSpaceOnUse" x1="0" y1={top} x2="0" y2={base}>
          <stop stopColor={ramp.light} />
          <stop offset="1" stopColor={ramp.body} />
        </linearGradient>
        <JellyLight id={`${id}-jelly`} ramp={ramp} shine={0.5} />
      </defs>
      <Jelly shape={shape} touch={touch} arrives fill={`url(#${id}-fill)`} filter={`url(#${id}-jelly)`} />
    </g>
  );
}
