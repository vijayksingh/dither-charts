import type {ReactNode} from 'react';
import {tweenValue} from '../../engine/motion';
import {DIM, FACE, LIFT, polar, TAU, toneOf, veil, type Arc} from '../sector';
import type {Painter} from '../types';
import {initLiquid, stepLiquid, type LiquidMemory, type Tuned} from './base';

/* ─────────────────────────────────────────────────────────
 * GOOEY · DONUT (demo/prototypes/donut-r2.html, 3 · Raised)
 *
 * Liquid in a deep ring-shaped tube: one slug per segment, each its own
 * colour, both ends free surfaces whose walls meet the value while the middle
 * dips back. Lit from the top-left and deeper toward the hole, with a glint
 * only on the free surfaces. Under the pointer a slug swells a little.
 * ───────────────────────────────────────────────────────── */

const RING = {gap: 6, meniscus: 1.4, swell: 2, glint: 0.55};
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

export function donut(t: Tuned): Painter<LiquidMemory> {
  return {
    shapes: ['sector'],
    init: initLiquid,
    // The slugs don't slosh: their level is an angle, and hover is the only thing this step moves.
    step: stepLiquid({...t, slosh: false}),

    paintGroup(marks, states, memories, _nodes, ctx) {
      const id = `${ctx.id}-ring`;
      const {cx, cy, inner} = marks[0].arc!;
      const outer = Math.max(...marks.map((m) => m.arc!.outer));
      const reach = outer + RING.swell;
      const light = {gradientUnits: 'userSpaceOnUse' as const, x1: cx - outer, y1: cy - outer, x2: cx + outer, y2: cy + outer};
      const defs: ReactNode[] = [];
      const walls: ReactNode[] = [];
      const faces: ReactNode[] = [];
      marks.forEach((mark, i) => {
        const arc = mark.arc!;
        const hue = mark.ramp ?? ctx.ramp;
        const hover = tweenValue(memories[i].hover);
        // It wobbles in thickness: its angle is the value.
        const jiggle = memories[i].sway * 1.5;
        const shape = slug(arc, inner - hover * RING.swell + jiggle, arc.outer + hover * RING.swell + jiggle);
        if (!shape) return;
        const tone = FACE + (states[i].dimmed && !states[i].active ? DIM : hover * LIFT);
        defs.push(
          <linearGradient key={i} id={`${id}-${i}`} {...light}>
            <stop offset="0" stopColor={toneOf(hue, tone + 0.16)} />
            <stop offset=".5" stopColor={toneOf(hue, tone)} />
            <stop offset="1" stopColor={toneOf(hue, tone - 0.1)} />
          </linearGradient>,
        );
        const over = mark.texture ? veil(hue, states[i]) : null;
        const steps = Math.ceil(arc.depth);
        for (let s = 0; s < steps; s++) walls.push(<path key={`${i}w${s}`} d={shape.d} transform={`translate(${f(arc.dx)} ${f(arc.dy + arc.depth - s)})`} fill={toneOf(hue, 0.18 + (0.16 * s) / steps)} />);
        faces.push(
          <g key={mark.id} transform={`translate(${f(arc.dx)} ${f(arc.dy)})`}>
            <path d={shape.d} fill={mark.texture ?? `url(#${id}-${i})`} />
            {over && <path d={shape.d} {...over} />}
            <path d={shape.d} fill={`url(#${id}-depth)`} />
            <path d={shape.surfaces} fill="none" stroke={hue.highlight} strokeWidth={1} strokeLinecap="round" strokeOpacity={RING.glint * (0.6 + 0.2 * hover)} />
          </g>,
        );
      });
      return (
        <g shapeRendering="auto">
          <defs>
            {defs}
            <radialGradient id={`${id}-depth`} gradientUnits="userSpaceOnUse" cx={cx} cy={cy} r={reach}>
              <stop offset={(inner - RING.swell) / reach} stopColor="#000" stopOpacity=".26" />
              <stop offset={(inner + outer) / 2 / reach} stopColor="#000" stopOpacity=".04" />
              <stop offset="1" stopColor="#fff" stopOpacity=".1" />
            </radialGradient>
          </defs>
          {walls}
          {faces}
        </g>
      );
    },
  };
}
