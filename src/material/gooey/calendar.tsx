import type {ReactNode} from 'react';
import {retarget, tween, tweenValue} from '../../engine/motion';
import {SWATCH, WELL, type Mark, type Painter, type PaintContext, type Ramp} from '../types';
import {blobTiming, GOOEY, gooFilter, initLiquid, initSelection, stepLiquid, stepSelection, type LiquidMemory, type Selection, type Tuned} from './base';

/* ─────────────────────────────────────────────────────────
 * GOOEY · CELLS (demo/prototypes/heatmap.html)
 *
 * Each day is a small vessel; the liquid level is the value (a full vessel
 * is the scale's top). One FIXED light field per row of vessels, lit from
 * above: a full vessel shows the field's bright top, a low one only its deep
 * bottom, so level and light agree (the bars' window idea, not a second
 * encoding). The meniscus scales with depth and shallow liquids get no glint
 * (no smiles at low levels). Hover lifts the liquid toward the light.
 * Selection drains the old day, a blob runs between the tiles beneath the
 * vessels (the only goo merge), and fills the new day from below.
 * ───────────────────────────────────────────────────────── */

/** One fixed light field for a row of vessels from y to y + size, lit from above. */
const rowLight = (id: string, r: Ramp, y: number, size: number) => (
  <linearGradient key={id} id={id} gradientUnits="userSpaceOnUse" x1="0" y1={y} x2="0" y2={y + size}>
    <stop offset=".08" stopColor={r.light} />
    <stop offset=".55" stopColor={r.body} />
    <stop offset="1" stopColor={r.shadow} />
  </linearGradient>
);

/**
 * One day's vessel at `level`: the well, the liquid in its row's light field,
 * the signal liquid rising or draining (`amount`), the hover lift and a glint.
 */
function vessel(key: string | number, x: number, y: number, size: number, level: number, field: (signal: boolean) => string, ramp: Ramp, signal: Ramp, full: boolean, amount: number, lift: number) {
  const C = GOOEY.cell;
  const small = size <= SWATCH.size;
  const {pad, radius, rim} = small ? C.swatch : C;
  const liquid = (share: number) => {
    const ix = x + pad;
    const iw = size - 2 * pad;
    const base = y + size - pad;
    const h = iw * share;
    if (h < 0.5) return null;
    const r = Math.min(radius, h / 2);
    const men = Math.min(C.meniscus, h / 10);
    const pts = Array.from({length: 9}, (_, k) => [ix + (iw * k) / 8, base - h + men * Math.sin((Math.PI * k) / 8)]);
    const d = `M${ix + r} ${base}A${r} ${r} 0 0 1 ${ix} ${base - r}${pts.map(([a, b]) => `L${a.toFixed(2)} ${b.toFixed(2)}`).join('')}L${ix + iw} ${base - r}A${r} ${r} 0 0 1 ${ix + iw - r} ${base}Z`;
    return {d, h, glint: pts.slice(1, -1).map(([a, b], i) => `${i ? 'L' : 'M'}${a.toFixed(2)} ${(b + 0.75).toFixed(2)}`).join('')};
  };
  const body = liquid(level);
  const hue = full ? signal : ramp;
  const rising = amount > 0.01 && !full && body ? liquid(level * amount) : null;
  return (
    <g key={key}>
      <rect x={x + 0.5} y={y + 0.5} width={size - 1} height={size - 1} rx={rim} fill={WELL} stroke={full ? signal.body : `color-mix(in oklab, currentColor ${C.wall}%, transparent)`} />
      {body && <path d={body.d} fill={field(full)} />}
      {rising && <path d={rising.d} fill={field(true)} />}
      {body && lift > 0.01 && <path d={body.d} fill={hue.highlight} opacity={lift * C.lift} />}
      {body && !small && body.h > C.glintFrom && <path d={body.glint} fill="none" stroke={hue.highlight} strokeLinecap="round" opacity={Math.min(1, C.glint + C.glintLift * lift)} />}
    </g>
  );
}

/** Lead and trail run 0 → 1 from the old day's centre to the new one's. */
function dayBlob(_from: Mark, _to: Mark, a: number, b: number, trail: number) {
  const timing = blobTiming();
  const l = tween(0);
  const r = tween(0);
  retarget(l, 1, timing);
  retarget(r, 1, timing, trail);
  return {l, r, a, b};
}

/** Vessels in per-row light fields, with the selection blob running beneath them. */
function vessels(marks: readonly Mark[], memories: readonly LiquidMemory[], ctx: PaintContext, g: Selection) {
  const {ramp, signal, plot} = ctx;
  const id = `${ctx.id}-liquid`;
  const size = marks[0].height;
  const fill = Math.min(1, Math.max(0, tweenValue(g.fill)));
  const drain = g.drain ? tweenValue(g.drain.level) : 0;
  const rows = [...new Set(marks.map((m) => m.y))];
  const centre = (m: Mark) => [m.x + m.width / 2, m.y + m.height / 2];
  let blob: ReactNode = null;
  if (g.blob && g.blob.a !== undefined) {
    const [ax, ay] = centre(marks[g.blob.a]);
    const [bx, by] = centre(marks[g.blob.b!]);
    const lead = tweenValue(g.blob.l);
    const trail = tweenValue(g.blob.r);
    const C = GOOEY.cell;
    blob = (
      <g fill={signal.body} stroke={signal.body} filter={`url(#${id}-goo)`}>
        <path d={`M${ax + (bx - ax) * trail} ${ay + (by - ay) * trail}L${ax + (bx - ax) * lead} ${ay + (by - ay) * lead}`} strokeWidth={C.blob} strokeLinecap="round" />
        {drain > 0 && <circle cx={ax} cy={ay} r={(C.blob / 2 + 1) * drain} stroke="none" />}
      </g>
    );
  }
  return (
    <g shapeRendering="auto">
      <defs>
        {rows.flatMap((y) => [rowLight(`${id}-r${y}`, ramp, y, size), rowLight(`${id}-s${y}`, signal, y, size)])}
        {blob && gooFilter(`${id}-goo`, plot.x - size, plot.y - size, plot.width + 2 * size, plot.height + 2 * size)}
      </defs>
      {blob}
      {marks.map((mark, i) => {
        const selected = i === g.selected;
        const amount = selected ? fill : g.drain?.index === i ? drain : 0;
        return vessel(mark.id, mark.x, mark.y, size, mark.level ?? 0, (s) => `url(#${id}-${s ? 's' : 'r'}${mark.y})`, ramp, signal, selected && fill > 0.99, amount, tweenValue(memories[i].hover));
      })}
    </g>
  );
}

export function calendar(t: Tuned): Painter<LiquidMemory, Selection> {
  const select = stepSelection(t, dayBlob);
  return {
    shapes: ['cell'],
    legend(levels, ctx) {
      const id = `${ctx.id}-liquid-key`;
      return (
        <g shapeRendering="auto">
          <defs>{rowLight(id, ctx.ramp, 0, SWATCH.size)}</defs>
          {levels.map((l, i) => vessel(i, i * SWATCH.step, 0, SWATCH.size, l, () => `url(#${id})`, ctx.ramp, ctx.signal, false, 0, 0))}
        </g>
      );
    },
    init: initLiquid,
    step: stepLiquid(t),
    initGroup: initSelection,
    stepGroup: (marks, states, _memories, g, ctx) => select(marks, states, g, ctx),
    paintGroup: (marks, _states, memories, _nodes, ctx, g) => vessels(marks, memories, ctx, g),
  };
}
