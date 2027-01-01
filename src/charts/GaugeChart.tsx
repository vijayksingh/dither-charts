import {forwardRef, useState, type ReactNode, type Ref} from 'react';
import {ChartRoot, useChartId, useRamps, writer, type ChartProps} from '../chart';
import {useOnLight} from '../appearance';
import {MotionModeContext} from '../engine/motion-mode';
import {DATA_TRAVEL, useTravel} from '../engine/travel';
import {JellyLight} from '../material/gooey/jelly';
import {Jelly} from './jelly';
import {f, HALFTONE, inkAt, pixelSide, Inks, mix} from './looks';

/* ─────────────────────────────────────────────────────────
 * GAUGE
 *
 * One value between two ends. The arc fills clockwise and ends on the exact
 * value; what is left of it stays as faint dots. A target is a mark across
 * the arc, in the contrasting color.
 *
 *   halftone  dots swell along the arc toward the value
 *   ticks     one tick for each step, longer toward the value
 * ───────────────────────────────────────────────────────── */

const GAUGE = {
  width: 356,
  height: 214,
  inner: 88,
  outer: 124,
  sweep: (Math.PI * 4) / 3, // 240 degrees
  ticks: 60,
  near: 30,                 // px round the pointer where dots swell
};
const C = {x: GAUGE.width / 2, y: GAUGE.outer + 12};
/** The arc from 0 to `to` as a tube with soft ends, both inside the value. A wobble changes its thickness. */
function tube(to: number, sway: number) {
  const inner = GAUGE.inner + 4 - 2 * sway;
  const outer = GAUGE.outer - 4 + 2 * sway;
  const round = Math.min((outer - inner) / 2, (to * GAUGE.sweep * inner) / 2);
  // A corner's share of the sweep, at each radius.
  const cut = (r: number) => round / r / GAUGE.sweep;
  const p = (s: number, r: number) => at(s, r).join(' ');
  const large = (r: number) => ((to - 2 * cut(r)) * GAUGE.sweep > Math.PI ? 1 : 0);
  return `M${p(cut(outer), outer)}A${outer} ${outer} 0 ${large(outer)} 1 ${p(to - cut(outer), outer)}Q${p(to, outer)} ${p(to, outer - round)}L${p(to, inner + round)}Q${p(to, inner)} ${p(to - cut(inner), inner)}A${inner} ${inner} 0 ${large(inner)} 0 ${p(cut(inner), inner)}Q${p(0, inner)} ${p(0, inner + round)}L${p(0, outer - round)}Q${p(0, outer)} ${p(cut(outer), outer)}Z`;
}
/** What is left of the arc: ink on the page, not a dark value. */
const REST = 'color-mix(in oklab, currentColor 22%, transparent)';

export type GaugeVariant = 'halftone' | 'ticks';

export interface GaugeChartProps extends Omit<ChartProps<never>, 'data'> {
  /** Null when it isn't known, which is not the same as 0. */
  value: number | null | undefined;
  min?: number;
  max?: number;
  /** A value to reach, marked on the arc. */
  target?: number;
  /** What the target is. */
  targetName?: string;
  variant?: GaugeVariant;
}

/** A point `r` px from the centre, at a share of the sweep. */
const at = (share: number, r: number) => {
  const a = (share - 0.5) * GAUGE.sweep;
  return [f(r * Math.sin(a)), f(-r * Math.cos(a))] as const;
};

function Gauge({value, min = 0, max = 100, target, targetName = 'Target', title, caption, unit = '', format, locale = 'en-GB', variant = 'halftone', material, palette = 'tide', selectedPalette, motion: _motion, appearance, loading = false, empty = 'No data', figureRef, ...dom}: GaugeChartProps & {figureRef: Ref<HTMLElement>}) {
  const id = useChartId();
  const [onLight, look] = useOnLight(appearance);
  const [ramp, signal] = useRamps(onLight, palette, selectedPalette);
  const [pointer, setPointer] = useState<{x: number; y: number} | null>(null);
  const {say, withUnit} = writer(format, locale, unit);
  const known = typeof value === 'number' && Number.isFinite(value) ? value : null;
  const span = max - min || 1;
  const shareOf = (v: number) => Math.min(1, Math.max(0, (v - min) / span));
  const share = known === null ? 0 : shareOf(known);
  const now = Math.min(1, Math.max(0, useTravel([share], {config: DATA_TRAVEL})[0] ?? share));

  const kind = material?.name ?? 'dither';
  const square = kind === 'pixel';
  const inks = new Inks();
  if (variant === 'halftone' && kind !== 'solid' && kind !== 'gooey') {
    const p = square ? HALFTONE.pixel : HALFTONE.pitch;
    const rings = Math.floor((GAUGE.outer - GAUGE.inner) / p);
    const middle = (GAUGE.inner + GAUGE.outer) / 2;
    const columns = Math.round((GAUGE.sweep * middle) / p);
    for (let c = 0; c < columns; c++) {
      for (let ring = 0; ring < rings; ring++) {
        const s = (c + 0.5 + (!square && ring % 2 ? 0.5 : 0)) / columns;
        if (s > 1) continue;
        const [x, y] = at(s, GAUGE.inner + (ring + 0.5) * p);
        const lit = s <= now;
        const g = lit ? s / Math.max(now, 1e-6) : 0;
        const away = pointer ? Math.hypot(pointer.x - x, pointer.y - y) : GAUGE.near;
        const lift = lit ? Math.max(0, 1 - away / GAUGE.near) * 0.12 : 0;
        const r = lit ? p * (HALFTONE.from + (HALFTONE.to - HALFTONE.from) * g ** HALFTONE.curve + lift) : 0.8;
        const ink = lit ? inkAt(ramp, g) : REST;
        if (square) {
          const side = lit ? pixelSide(r, c, ring) : 1;
          inks.add(ink, `M${Math.round(x - side / 2)} ${Math.round(y - side / 2)}h${side}v${side}h${-side}z`);
          continue;
        }
        const dot = `M${f(x - r)} ${y}a${f(r)} ${f(r)} 0 1 0 ${f(2 * r)} 0a${f(r)} ${f(r)} 0 1 0 ${f(-2 * r)} 0`;
        inks.add(ink, dot);
      }
    }
  }
  const arc = (to: number, r: number) => {
    const [x0, y0] = at(0, r);
    const [x1, y1] = at(to, r);
    return `M${x0} ${y0}A${r} ${r} 0 ${to * GAUGE.sweep > Math.PI ? 1 : 0} 1 ${x1} ${y1}`;
  };
  const middle = (GAUGE.inner + GAUGE.outer) / 2;
  const thick = GAUGE.outer - GAUGE.inner;
  let body: ReactNode;
  if (variant === 'ticks') {
    const lit = Math.round(now * GAUGE.ticks);
    body = Array.from({length: GAUGE.ticks}, (_, i) => {
      const s = (i + 0.5) / GAUGE.ticks;
      const on = i < lit;
      const g = on ? (i + 1) / lit : 0;
      const [x0, y0] = at(s, GAUGE.outer - (on ? 12 + (thick - 12) * g : 8));
      const [x1, y1] = at(s, GAUGE.outer);
      return <path key={i} d={`M${x0} ${y0}L${x1} ${y1}`} stroke={on ? inkAt(ramp, g) : REST} strokeWidth={kind === 'pixel' ? 4 : 3} strokeLinecap={kind === 'gooey' ? 'round' : 'butt'} />;
    });
  } else if (kind === 'solid') {
    body = (
      <g fill="none" strokeWidth={thick - 8}>
        <path d={arc(1, middle)} stroke={mix('currentColor', 'transparent', 92)} />
        {now > 0.002 && <path d={arc(now, middle)} stroke={ramp.body} />}
      </g>
    );
  } else if (kind === 'gooey') {
    body = (
      <g>
        <path d={tube(1, 0)} fill={mix('currentColor', 'transparent', 92)} />
        {now > 0.002 && <Jelly shape={(w) => tube(now, w.sway)} touch={pointer !== null} fill={`url(#${id}-fill)`} filter={`url(#${id}-jelly)`} />}
      </g>
    );
  } else {
    body = (
      <g shapeRendering={square ? 'crispEdges' : 'auto'}>
        {inks.nodes()}
      </g>
    );
  }
  const mark = (s: number, from: number, to: number) => `M${at(s, from).join(' ')}L${at(s, to).join(' ')}`;
  const goal = target === undefined ? null : shareOf(target);
  const [left, leftY] = at(0, middle);

  return (
    <ChartRoot
      {...dom}
      figureRef={figureRef}
      kind="gauge"
      variant={variant}
      material={kind}
      state={{
        id,
        look,
        title,
        caption,
        format,
        reading: {value: known, decimals: Math.min(2, (String(known ?? 0).split('.')[1] ?? '').length), digits: String(Math.floor(Math.abs(known ?? 0))).length + Math.min(2, (String(known ?? 0).split('.')[1] ?? '').length), label: `of ${withUnit(max)}`},
        keys: goal === null ? '' : `${targetName}: ${withUnit(target!)}.`,
        live: '',
        height: GAUGE.height,
        loading,
        nothing: known === null ? empty : null,
        plotProps: {role: 'meter', 'aria-valuemin': min, 'aria-valuemax': max, 'aria-valuenow': known ?? undefined, 'aria-valuetext': withUnit(known), onPointerLeave: () => setPointer(null)},
        plot: ({axes, children}) => (
          <div className="dc-radar">
            <svg
              viewBox={`0 0 ${GAUGE.width} ${GAUGE.height}`}
              width={GAUGE.width}
              height={GAUGE.height}
              aria-hidden
              onPointerMove={(e) => {
                const r = e.currentTarget.getBoundingClientRect();
                const k = GAUGE.width / r.width;
                setPointer({x: (e.clientX - r.left) * k - C.x, y: (e.clientY - r.top) * k - C.y});
              }}
            >
              {kind === 'gooey' && (
                <defs>
                  <linearGradient id={`${id}-fill`} gradientUnits="userSpaceOnUse" x1={-GAUGE.outer} x2={GAUGE.outer} y1="0" y2="0">
                    <stop stopColor={ramp.rise[0]} />
                    <stop offset="1" stopColor={ramp.rise[2]} />
                  </linearGradient>
                  <JellyLight id={`${id}-jelly`} ramp={ramp} />
                </defs>
              )}
              <g transform={`translate(${C.x} ${C.y})`}>
                {body}
                {/* The exact value, as a crisp edge across the arc. */}
                <path d={mark(now, GAUGE.inner - 3, GAUGE.outer + 3)} stroke="currentColor" strokeWidth={2} />
                {goal !== null && (
                  <g style={{color: signal.rise[2]}}>
                    <path d={mark(goal, GAUGE.inner - 3, GAUGE.outer + 7)} stroke="currentColor" strokeWidth={2} strokeDasharray="3 2" />
                    {axes && (
                      <text x={at(goal, GAUGE.outer + 14)[0]} y={at(goal, GAUGE.outer + 14)[1] + 2} textAnchor={goal > 0.55 ? 'start' : goal < 0.45 ? 'end' : 'middle'} className="dc-gauge-target">
                        {say(target!)}
                      </text>
                    )}
                  </g>
                )}
                <text y={4} textAnchor="middle" className="dc-share">
                  {Math.round(share * 100)}%
                </text>
                {goal !== null && (
                  <text y={24} textAnchor="middle" className="dc-tick">
                    {known! >= target! ? `${targetName} met` : `${targetName} ${say(target!)}`}
                  </text>
                )}
                {axes && (
                  <>
                    <text x={left} y={leftY + 24} textAnchor="middle" className="dc-tick">
                      {say(min)}
                    </text>
                    <text x={-left} y={leftY + 24} textAnchor="middle" className="dc-tick">
                      {say(max)}
                    </text>
                  </>
                )}
                {children}
              </g>
            </svg>
          </div>
        ),
      }}
    />
  );
}

/** One value between two ends, and how far it is from a target. */
export const GaugeChart = /* @__PURE__ */ forwardRef<HTMLElement, GaugeChartProps>(function GaugeChart(props, ref) {
  return (
    <MotionModeContext.Provider value={props.motion ?? 'auto'}>
      <Gauge {...props} figureRef={ref} />
    </MotionModeContext.Provider>
  );
});
