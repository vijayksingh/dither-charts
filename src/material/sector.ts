import type {Mark, MarkState, Ramp} from './types';

/* Ring geometry and tones shared by every material's donut (demo/prototypes/donut.html). */

export const TAU = 2 * Math.PI;
/** A segment's tone on its own ramp: between body and light, where the palettes differ most. */
export const FACE = 0.66;
/** Tone added to the segment under the pointer, and taken from the others. */
export const LIFT = 0.08;
export const DIM = -0.16;

/** What is laid over a textured segment, which has no tone to change: light when active, dark when dimmed. */
export function veil(ramp: Ramp, state: MarkState) {
  if (state.active) return {fill: ramp.highlight, opacity: 0.16};
  return state.dimmed ? {fill: ramp.deep, opacity: 0.45} : null;
}

export type Arc = NonNullable<Mark['arc']>;

const f = (n: number) => +n.toFixed(2);
/** A point at angle `a` (clockwise from 12 o'clock), `r` px from the centre. */
export const polar = ({cx, cy}: Arc, a: number, r: number) => [f(cx + r * Math.sin(a)), f(cy - r * Math.cos(a))] as const;

/** The angle of a point around the centre, 0..TAU clockwise from 12 o'clock. */
export function angleAt(dx: number, dy: number) {
  const a = Math.atan2(dx, -dy);
  return a < 0 ? a + TAU : a;
}

/** A ring segment with `gap / 2` px cut from each end, the same width all the way across. Null when the gap leaves nothing. */
export function sectorPath(arc: Arc, gap: number, inner = arc.inner, outer = arc.outer) {
  const from = arc.from;
  const to = Math.min(arc.to, arc.from + TAU - 1e-4); // a full ring would start and end on one point
  const o = Math.asin(gap / 2 / outer);
  const i = Math.asin(gap / 2 / inner);
  if (to - from <= 2 * i + 1e-4) return null;
  const at = (a: number, r: number) => polar(arc, a, r).join(' ');
  const large = to - from - 2 * o > Math.PI ? 1 : 0;
  const largeIn = to - from - 2 * i > Math.PI ? 1 : 0;
  return `M${at(from + o, outer)}A${f(outer)} ${f(outer)} 0 ${large} 1 ${at(to - o, outer)}L${at(to - i, inner)}A${f(inner)} ${f(inner)} 0 ${largeIn} 0 ${at(from + i, inner)}Z`;
}

/** Any tone on a ramp, 0 = deepest stop, 1 = brightest, mixed between its two neighbours. */
export function toneOf({stops}: Ramp, tone: number) {
  const v = Math.min(1, Math.max(0, tone)) * (stops.length - 1);
  const lo = Math.min(stops.length - 2, Math.floor(v));
  return `color-mix(in oklab, ${stops[lo]}, ${stops[lo + 1]} ${Math.round((v - lo) * 100)}%)`;
}
