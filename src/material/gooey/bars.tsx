import type {ReactNode} from 'react';
import {retarget, tween, tweenValue} from '../../engine/motion';
import type {Mark, Painter} from '../types';
import {blobTiming, GOOEY, gooFilter, initLiquid, initSelection, stepLiquid, stepSelection, type LiquidMemory, type Selection, type Tuned} from './base';

/* ─────────────────────────────────────────────────────────
 * GOOEY · COLUMNS: liquid level in a vessel
 *
 * Each column is a vessel; the liquid's level is the value. No round heads:
 * the surface is flat between square shoulders, with a slight concave
 * meniscus. The walls meet the surface exactly at the value; the middle dips
 * below it, so the drawing never claims more than the value. A faint wall
 * glint runs down the inside.
 *
 * Selection: the blob runs as goo through a pipe under the baseline, from
 * the old column's span to the new one's, its trailing edge behind.
 * ───────────────────────────────────────────────────────── */

const pill = (key: string, x: number, y: number, w: number, h: number) =>
  w > 0 && h > 0 ? <rect key={key} x={x} y={y} width={w} height={h} rx={Math.min(w, h) / 2} /> : null;

/** The pipe blob runs from the old column's span to the new one's. */
function spanBlob(from: Mark, to: Mark, _a: number, _b: number, trail: number) {
  const right = to.x > from.x;
  const timing = blobTiming();
  const l = tween(from.x);
  const r = tween(from.x + from.width);
  retarget(l, to.x, timing, right ? trail : 0);
  retarget(r, to.x + to.width, timing, right ? 0 : trail);
  return {l, r};
}

export function bars(t: Tuned): Painter<LiquidMemory, Selection> {
  const {radius, meniscus, glint} = t;
  const select = stepSelection(t, spanBlob);

  /** The surface line from left wall to right wall, at level `top`. */
  function surface(x: number, w: number, top: number, amp: number, phase: number): [number, number][] {
    const points: [number, number][] = [];
    const steps = 10;
    for (let k = 0; k <= steps; k++) {
      const u = k / steps;
      // A gentle dip, zero at the walls: no horns at the corners.
      const dip = meniscus * Math.sin(Math.PI * u);
      // The wave is pinned at the walls, so they stay exactly on the value.
      const wave = amp * Math.sin(Math.PI * u) * Math.sin(2 * Math.PI * GOOEY.slosh.wave * u - phase);
      points.push([x + w * u, top + dip + wave]);
    }
    return points;
  }

  /** The liquid in one column: a square-shouldered body under its surface. */
  function liquid(mark: Mark, top: number, amp: number, phase: number) {
    const {x, width: w, base} = mark;
    const h = base - top;
    if (h <= 0.5) return null;
    const r = Math.min(radius, w / 2, h / 2);
    const line = surface(x, w, top, amp, phase);
    const d =
      `M${x + r} ${base}A${r} ${r} 0 0 1 ${x} ${base - r}` +
      line.map(([px, py]) => `L${px} ${py}`).join('') +
      `L${x + w} ${base - r}A${r} ${r} 0 0 1 ${x + w - r} ${base}Z`;
    const glintLine = line.map(([px, py], i) => `${i ? 'L' : 'M'}${px} ${py + 0.75}`).join('');
    return {d, glintLine};
  }

  return {
    shapes: ['column'],
    init: initLiquid,
    step: stepLiquid(t),
    initGroup: initSelection,
    stepGroup: (marks, states, _memories, g, ctx) => select(marks, states, g, ctx),

    // The liquid is drawn as a group; the readout and tooltip state the value.
    paintGroup(marks, _states, memories, _nodes, ctx, g) {
      const {ramp, signal, plot} = ctx;
      const id = `${ctx.id}-liquid`;
      const base = plot.y + plot.height;
      const fill = Math.min(1, Math.max(0, tweenValue(g.fill)));

      // Light from above: bright under the surface, deeper toward the base.
      const gradient = (key: string, r: typeof ramp, lift = 0) => (
        <linearGradient key={key} id={`${id}-${key}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={r.light} />
          <stop offset={0.3 + lift * 0.4} stopColor={r.body} />
          <stop offset="1" stopColor={r.shadow} />
        </linearGradient>
      );

      const columns: ReactNode[] = [];
      marks.forEach((mark, i) => {
        const m = memories[i];
        const selected = i === g.selected;
        const lift = tweenValue(m.hover) * GOOEY.hoverLift;
        const shape = liquid(mark, mark.y, m.amp, m.phase);
        if (!shape) return;
        const lifted = lift > 0.01;
        const full = selected && fill > 0.99;
        const rising = selected && !full && fill > 0 ? liquid(mark, base - (base - mark.y) * fill, 0, 0) : null;
        const drainLevel = g.drain?.index === i ? tweenValue(g.drain.level) : 0;
        const draining = drainLevel > 0.01 ? liquid(mark, base - (base - mark.y) * drainLevel, 0, 0) : null;
        columns.push(
          <g key={mark.id}>
            {lifted && gradient(`lift${i}`, full ? signal : ramp, lift)}
            <path d={shape.d} fill={`url(#${id}-${lifted ? `lift${i}` : full ? 'signal' : 'face'})`} />
            {rising && <path d={rising.d} fill={`url(#${id}-signal)`} />}
            {draining && <path d={draining.d} fill={`url(#${id}-signal)`} />}
            <rect x={mark.x + 1.5} y={mark.y + meniscus + 2} width={1} height={Math.max(0, mark.base - mark.y - meniscus - radius - 4)} fill={(full ? signal : ramp).highlight} opacity={GOOEY.wall} />
            <path d={shape.glintLine} fill="none" stroke={(full ? signal : ramp).highlight} strokeWidth={1.25} strokeOpacity={Math.min(1, glint * (0.8 + lift))} strokeLinecap="round" />
          </g>,
        );
      });

      // The selection blob in the pipe under the baseline: the one place liquid merges, in goo.
      const goo: ReactNode[] = [];
      if (g.blob) {
        const l = tweenValue(g.blob.l);
        const r = tweenValue(g.blob.r);
        goo.push(pill('blob', Math.min(l, r), base + GOOEY.blob.top, Math.abs(r - l), GOOEY.blob.height));
      }
      return (
        <g shapeRendering="auto">
          <defs>
            {gradient('face', ramp)}
            {gradient('signal', signal)}
            {goo.length > 0 && gooFilter(`${id}-goo`, plot.x - 30, base - 20, plot.width + 60, 40)}
          </defs>
          {columns}
          {goo.length > 0 && (
            <g fill={signal.body} filter={ctx.reduced ? undefined : `url(#${id}-goo)`}>
              {goo}
            </g>
          )}
        </g>
      );
    },
  };
}
