import type {ReactNode} from 'react';
import {retarget, tween, tweenValue} from '../../engine/motion';
import type {Mark, Painter} from '../types';
import {blobTiming, GOOEY, gooFilter, initLiquid, initSelection, stepLiquid, stepSelection, type LiquidMemory, type Selection, type Tuned} from './base';
import {footOf, jellyBar, JellyLight} from './jelly';

/* ─────────────────────────────────────────────────────────
 * GOOEY · COLUMNS
 *
 * Each column is a body of jelly (jelly.tsx) standing on the baseline, and its
 * top is the value. The shoulders are soft, the top is flat between them.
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
  const {radius} = t;
  const select = stepSelection(t, spanBlob);

  /** One column's body. The free end ripples while the level moves, and rests flat on the value. */
  function liquid(mark: Mark, top: number, m: Pick<LiquidMemory, 'sway' | 'bulge' | 'amp' | 'phase'>) {
    const {x, width: w, base} = mark;
    const h = base - top;
    if (h <= 0.5) return null;
    return jellyBar(h, w, radius, m, (along, across) => [x + across, base - along], (u) => -m.amp * Math.sin(Math.PI * u) * Math.sin(2 * Math.PI * GOOEY.slosh.wave * u - m.phase));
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
          <stop offset="1" stopColor={footOf(r)} />
        </linearGradient>
      );

      const light = (key: string) => `url(#${id}-light-${key})`;
      const columns: ReactNode[] = [];
      marks.forEach((mark, i) => {
        const m = memories[i];
        const selected = i === g.selected;
        const lift = tweenValue(m.hover) * GOOEY.hoverLift;
        const shape = liquid(mark, mark.y, m);
        if (!shape) return;
        const lifted = lift > 0.01;
        const full = selected && fill > 0.99;
        const rising = selected && !full && fill > 0 ? liquid(mark, base - (base - mark.y) * fill, m) : null;
        const drainLevel = g.drain?.index === i ? tweenValue(g.drain.level) : 0;
        const draining = drainLevel > 0.01 ? liquid(mark, base - (base - mark.y) * drainLevel, m) : null;
        columns.push(
          <g key={mark.id}>
            {lifted && gradient(`lift${i}`, full ? signal : ramp, lift)}
            <path d={shape} fill={`url(#${id}-${lifted ? `lift${i}` : full ? 'signal' : 'face'})`} filter={light(full ? 'signal' : 'face')} />
            {rising && <path d={rising} fill={`url(#${id}-signal)`} filter={light('signal')} />}
            {draining && <path d={draining} fill={`url(#${id}-signal)`} filter={light('signal')} />}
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
            <JellyLight id={`${id}-light-face`} ramp={ramp} />
            <JellyLight id={`${id}-light-signal`} ramp={signal} />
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
