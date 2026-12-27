import type {ReactNode} from 'react';
import {retarget, tween, tweenValue} from '../../engine/motion';
import {DIM, LIFT, polar, SIGNAL_TONE, TAU, toneOf, type Arc} from '../sector';
import type {Mark, Painter} from '../types';
import {blobTiming, GOOEY, gooFilter, initLiquid, initSelection, stepLiquid, stepSelection, type LiquidMemory, type Selection, type Tuned} from './base';

/* ─────────────────────────────────────────────────────────
 * GOOEY · DONUT (demo/prototypes/donut.html)
 *
 * Liquid in a ring-shaped tube: one slug per segment, both ends free
 * surfaces whose walls meet the value while the middle dips back. Lit from
 * the top-left and deeper toward the hole; a glint only on the free surfaces.
 *
 *   hover    the slug swells a little, the others darken a step
 *   select   the old slug drains into a pipe just outside the ring, a goo
 *            blob runs the short way round, and the new slug fills
 * ───────────────────────────────────────────────────────── */

const RING = {gap: 6, meniscus: 1.4, swell: 2.5, pipe: 9, half: 0.1, glint: 0.55};
const f = (n: number) => +n.toFixed(2);

function slug(arc: Arc, inner: number, outer: number) {
  const mid = (inner + outer) / 2;
  const to = Math.min(arc.to, arc.from + TAU - 1e-4);
  const {from} = arc;
  const cut = (r: number) => Math.asin(RING.gap / 2 / r);
  if (to - from <= 2 * cut(inner) + 1e-3) return null;
  const at = (a: number, r: number) => polar(arc, a, r).join(' ');
  const dip = Math.min((2 * RING.meniscus) / mid, (to - from) / 4);
  const large = (r: number) => (to - from - 2 * cut(r) > Math.PI ? 1 : 0);
  const end = `Q${at(to - cut(mid) - dip, mid)} ${at(to - cut(inner), inner)}`;
  const start = `Q${at(from + cut(mid) + dip, mid)} ${at(from + cut(outer), outer)}`;
  const outerEnd = at(to - cut(outer), outer);
  const innerStart = at(from + cut(inner), inner);
  return {
    d: `M${at(from + cut(outer), outer)}A${f(outer)} ${f(outer)} 0 ${large(outer)} 1 ${outerEnd}${end}A${f(inner)} ${f(inner)} 0 ${large(inner)} 0 ${innerStart}${start}Z`,
    surfaces: `M${outerEnd}${end}M${innerStart}${start}`,
  };
}

const middle = (mark: Mark) => (mark.arc!.from + mark.arc!.to) / 2;

/** The blob runs the short way round the pipe; `l` and `r` are its two ends, in radians. */
function ringBlob(from: Mark, to: Mark, _a: number, _b: number, trail: number) {
  const a = middle(from);
  let b = middle(to);
  if (b - a > Math.PI) b -= TAU;
  else if (a - b > Math.PI) b += TAU;
  const clockwise = b > a;
  const timing = blobTiming();
  const l = tween(a - RING.half);
  const r = tween(a + RING.half);
  retarget(l, b - RING.half, timing, clockwise ? trail : 0);
  retarget(r, b + RING.half, timing, clockwise ? 0 : trail);
  return {l, r};
}

export function donut(t: Tuned): Painter<LiquidMemory, Selection> {
  const select = stepSelection(t, ringBlob);
  // The slugs don't slosh: their level is an angle, and hover is the only thing this step moves.
  const step = stepLiquid({...t, slosh: false});
  return {
    shapes: ['sector'],
    init: initLiquid,
    step,
    initGroup: initSelection,
    stepGroup: (marks, states, _memories, g, ctx) => select(marks, states, g, ctx),

    paintGroup(marks, states, memories, _nodes, ctx, g) {
      const {ramp, signal} = ctx;
      const id = `${ctx.id}-ring`;
      const {cx, cy, inner, outer} = marks[0].arc!;
      const reach = outer + RING.swell;
      const light = {gradientUnits: 'userSpaceOnUse' as const, x1: cx - outer, y1: cy - outer, x2: cx + outer, y2: cy + outer};
      const defs: ReactNode[] = [];
      const slugs: ReactNode[] = [];
      const fill = Math.min(1, Math.max(0, tweenValue(g.fill)));

      marks.forEach((mark, i) => {
        const hover = tweenValue(memories[i].hover);
        const swell = hover * RING.swell;
        const near = inner - swell;
        const far = outer + swell;
        const shape = slug(mark.arc!, near, far);
        if (!shape) return;
        const tone = (mark.tone ?? 0.6) + (states[i].dimmed && !states[i].active ? DIM : hover * LIFT);
        defs.push(
          <linearGradient key={i} id={`${id}-${i}`} {...light}>
            <stop offset="0" stopColor={toneOf(ramp, tone + 0.16)} />
            <stop offset=".5" stopColor={toneOf(ramp, tone)} />
            <stop offset="1" stopColor={toneOf(ramp, tone - 0.13)} />
          </linearGradient>,
        );
        // The signal liquid stands against the outer wall while it fills or drains.
        const level = i === g.selected ? fill : g.drain?.index === i ? tweenValue(g.drain.level) : 0;
        const poured = level > 0.01 ? slug(mark.arc!, far - (far - near) * level, far) : null;
        slugs.push(
          <g key={mark.id}>
            <path d={shape.d} fill={`url(#${id}-${i})`} />
            {poured && <path d={poured.d} fill={`url(#${id}-signal)`} />}
            <path d={shape.d} fill={`url(#${id}-depth)`} />
            <path d={shape.surfaces} fill="none" stroke={ramp.highlight} strokeWidth={1} strokeLinecap="round" strokeOpacity={RING.glint * (0.6 + 0.2 * hover)} />
          </g>,
        );
      });

      let blob: ReactNode = null;
      if (g.blob) {
        const ends = [tweenValue(g.blob.l), tweenValue(g.blob.r)];
        const lo = Math.min(...ends);
        const hi = Math.max(...ends);
        const pipe = outer + RING.pipe;
        const at = (a: number) => polar(marks[0].arc!, a, pipe).join(' ');
        blob = <path d={`M${at(lo)}A${pipe} ${pipe} 0 ${hi - lo > Math.PI ? 1 : 0} 1 ${at(hi)}`} fill="none" stroke={toneOf(signal, SIGNAL_TONE)} strokeWidth={GOOEY.blob.height} strokeLinecap="round" />;
      }
      const box = outer + 20;
      return (
        <g shapeRendering="auto">
          <defs>
            {defs}
            <linearGradient id={`${id}-signal`} {...light}>
              <stop offset="0" stopColor={toneOf(signal, SIGNAL_TONE + 0.14)} />
              <stop offset=".5" stopColor={toneOf(signal, SIGNAL_TONE)} />
              <stop offset="1" stopColor={toneOf(signal, SIGNAL_TONE - 0.14)} />
            </linearGradient>
            <radialGradient id={`${id}-depth`} gradientUnits="userSpaceOnUse" cx={cx} cy={cy} r={reach}>
              <stop offset={(inner - RING.swell) / reach} stopColor={ramp.deep} stopOpacity=".34" />
              <stop offset={(inner + outer) / 2 / reach} stopColor={ramp.deep} stopOpacity=".06" />
              <stop offset="1" stopColor={ramp.highlight} stopOpacity=".1" />
            </radialGradient>
            {blob && gooFilter(`${id}-goo`, cx - box, cy - box, 2 * box, 2 * box)}
          </defs>
          {slugs}
          {blob && <g filter={`url(#${id}-goo)`}>{blob}</g>}
        </g>
      );
    },
  };
}
