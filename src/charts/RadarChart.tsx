import {forwardRef, memo, type ReactElement, type Ref, type RefAttributes} from 'react';
import {amount, decimalsOf, read, type Accessor, type Amount, type Label} from '../accessor';
import {ChartRoot, useChartId, useRamps, useSelection, writer, type ChartProps, type SelectionProps} from '../chart';
import {useOnLight} from '../appearance';
import {MotionModeContext} from '../engine/motion-mode';
import {DATA_TRAVEL, useTravel} from '../engine/travel';
import {JellyLight, type Wobble} from '../material/gooey/jelly';
import {angleAt, TAU} from '../material/sector';
import type {Ramp} from '../material/types';
import {linearScale} from '../scales';
import {Jelly} from './jelly';
import {blockSize, f, HALFTONE, inkAt, pixelSide, Inks, mix} from './looks';

/* ─────────────────────────────────────────────────────────
 * RADAR
 *
 * Several values of one thing, each on its own spoke, all on one scale. The
 * shape is the profile. A second value for each spoke is an outline over it:
 * last month, a goal, another person.
 *
 *   halftone  dots swell from the centre to the value's edge
 *   counted   one ring for each unit, a bright one at every tenth
 *
 * The area of a radar grows with the square of its values, so the edge is
 * what is drawn strongest, and each value is read on its own spoke.
 * ───────────────────────────────────────────────────────── */

const RADAR = {width: 380, height: 296, radius: 114, label: 14};
const C = {x: RADAR.width / 2, y: RADAR.height / 2 + 4};

export type RadarVariant = 'halftone' | 'counted';

export interface RadarChartProps<T> extends ChartProps<T>, SelectionProps<T> {
  /** Each spoke's name. Names are the selection's keys, so they should be unique. A radar needs three or more. */
  x: Accessor<T, Label>;
  /** Each spoke's value. */
  y: Accessor<T, Amount>;
  /** A second value for each spoke, drawn as an outline to compare with. */
  against?: Accessor<T, Amount>;
  /** What the outline is, such as "Last month". */
  againstName?: string;
  /** How the shape is filled. `counted` suits whole numbers. */
  variant?: RadarVariant;
  /** The least the scale reaches. */
  max?: number;
}

type Point = readonly [number, number];
const spoke = (i: number, count: number, r: number): Point => [f(r * Math.sin((i / count) * TAU)), f(-r * Math.cos((i / count) * TAU))];
const outline = (points: readonly Point[]) => (points.length ? `M${points.map((p) => p.join(' ')).join('L')}Z` : '');

/** The shape as jelly: corners rounded inside the points, sides that swell and sink between two spokes. */
function jellied(points: readonly Point[], {sway}: Wobble) {
  const n = points.length;
  const near = 0.03; // how far along a side its corner begins
  const along = (a: Point, b: Point, t: number) => `${f(a[0] + (b[0] - a[0]) * t)} ${f(a[1] + (b[1] - a[1]) * t)}`;
  return points
    .map((p, i) => {
      const next = points[(i + 1) % n];
      // Every other side goes the other way, so it shakes instead of growing.
      const swell = 1 + sway * 0.09 * (i % 2 ? -1 : 1);
      const mid: Point = [((p[0] + next[0]) / 2) * swell, ((p[1] + next[1]) / 2) * swell];
      return `${i ? 'L' : 'M'}${along(p, next, near)}Q${f(mid[0])} ${f(mid[1])} ${along(p, next, 1 - near)}Q${next[0]} ${next[1]} ${along(next, points[(i + 2) % n], near)}`;
    })
    .join('') + 'Z';
}

/** How far the shape's edge is from the centre at angle `a`: where the ray meets the side between two spokes. */
function edgeAt(points: readonly Point[], a: number) {
  const turn = (a / TAU) * points.length;
  const i = Math.floor(turn) % points.length;
  const [x0, y0] = points[i];
  const [x1, y1] = points[(i + 1) % points.length];
  const dx = Math.sin(a);
  const dy = -Math.cos(a);
  const across = dx * (y1 - y0) - dy * (x1 - x0);
  return Math.abs(across) < 1e-6 ? 0 : (x0 * (y1 - y0) - y0 * (x1 - x0)) / across;
}

interface FillProps {
  points: readonly Point[];
  hue: Ramp;
  signal: Ramp;
  material: string;
  active: number | null;
  selected: number | null;
}
const Dots = /* @__PURE__ */ memo(function Dots({points, hue, signal, material, active, selected}: FillProps) {
  const square = material === 'pixel';
  const p = square ? HALFTONE.pixel : HALFTONE.pitch;
  const inks = new Inks();
  const n = Math.ceil(RADAR.radius / p);
  for (let row = -n; row <= n; row++) {
    for (let column = -n; column <= n; column++) {
      const x = (column + (!square && row & 1 ? 0.5 : 0)) * p;
      const y = row * p;
      const a = angleAt(x, y);
      const edge = edgeAt(points, a);
      const away = Math.hypot(x, y);
      if (away > edge - 1) continue;
      const g = away / edge;
      // The dots nearest a spoke answer for it.
      const near = Math.round((a / TAU) * points.length) % points.length;
      const r = p * (HALFTONE.from + (HALFTONE.to - HALFTONE.from) * g ** HALFTONE.curve + (near === active ? HALFTONE.swell : 0));
      const ink = inkAt(near === selected ? signal : hue, g);
      if (square) {
        const side = pixelSide(r, column, row);
        inks.add(ink, `M${x - side / 2} ${y - side / 2}h${side}v${side}h${-side}z`);
        continue;
      }
      const dot = `M${f(x - r)} ${y}a${f(r)} ${f(r)} 0 1 0 ${f(2 * r)} 0a${f(r)} ${f(r)} 0 1 0 ${f(-2 * r)} 0`;
      inks.add(ink, dot);
    }
  }
  return (
    <g shapeRendering={square ? 'crispEdges' : 'auto'}>
      {inks.nodes()}
    </g>
  );
});

function Radar<T>({data, x, y, against, againstName = 'Compared with', title, caption, unit = '', format, locale = 'en-GB', variant = 'halftone', max = 0, material, palette = 'iris', selectedPalette, motion: _motion, appearance, loading = false, empty = 'No data', selected: selectedProp, defaultSelected, onSelectedChange, onActiveChange, figureRef, ...dom}: RadarChartProps<T> & {figureRef: Ref<HTMLElement>}) {
  const id = useChartId();
  const [onLight, look] = useOnLight(appearance);
  const [ramp, signal] = useRamps(onLight, palette, selectedPalette);
  const names = data.map((d, i) => String(read(x, d, i)));
  const values = data.map((d, i) => amount(y, d, i));
  const others = data.map((d, i) => (against ? amount(against, d, i) : null));
  const {active, found: selected, point, toggle, plotProps} = useSelection({data, keys: names, grid: {rows: 1}, selected: selectedProp, defaultSelected, onSelectedChange, onActiveChange});
  const {say, withUnit} = writer(format, locale, unit);

  const count = data.length;
  const R = RADAR.radius;
  const scale = linearScale([0, Math.max(max, ...values.map((v) => v ?? 0), ...others.map((v) => v ?? 0))], [0, R], {count: 4});
  const reach = (v: number | null) => scale(Math.max(0, v ?? 0)) / R;
  const now = useTravel([...values.map(reach), ...others.map(reach)], {config: DATA_TRAVEL});
  const shape = values.map((_, i) => spoke(i, count, (now[i] ?? 0) * R));
  const second = others.map((_, i) => spoke(i, count, (now[count + i] ?? 0) * R));
  const path = outline(shape);

  const kind = material?.name ?? 'dither';
  const known = values.filter((v): v is number => v !== null);
  const shown = active ?? selected;
  const mean = known.reduce((a, v) => a + v, 0) / Math.max(1, known.length);
  const decimals = decimalsOf(values);
  const block = blockSize(scale.domain[1], R, 4);
  const u = (R / scale.domain[1]) * block;
  const labelled = (i: number) => {
    const [px, py] = spoke(i, count, R + RADAR.label);
    return {x: px, y: py + (py > R / 2 ? 7 : py < -R / 2 ? -2 : 3), anchor: Math.abs(px) < 8 ? ('middle' as const) : px > 0 ? ('start' as const) : ('end' as const)};
  };

  return (
    <ChartRoot
      {...dom}
      figureRef={figureRef}
      kind="radar"
      variant={variant}
      material={kind}
      state={{
        id,
        look,
        title,
        caption,
        format,
        reading: {value: shown === null ? +mean.toFixed(decimals) : values[shown], decimals, digits: String(Math.floor(Math.max(0, ...known))).length + decimals, label: shown === null ? `average ${unit}`.trim() : names[shown]},
        keys: 'Use arrow keys to move around the spokes, Enter to select.',
        live: active === null ? '' : `${names[active]}: ${withUnit(values[active])}${against ? `. ${againstName}: ${withUnit(others[active])}` : ''}${selected === active ? ', selected' : ''}`,
        note: variant === 'counted' && block > 1 ? `1 ring = ${block} ${unit}`.trim() : undefined,
        height: RADAR.height,
        loading,
        nothing: count < 3 || !known.length ? empty : null,
        plotProps,
        plot: ({grid, axes, children}) => (
          <div className="dc-radar">
            <svg viewBox={`0 0 ${RADAR.width} ${RADAR.height}`} width={RADAR.width} height={RADAR.height} aria-hidden onPointerLeave={() => point(null)}>
              <defs>
                {kind === 'gooey' && (
                  <>
                    <radialGradient id={`${id}-fill`} gradientUnits="userSpaceOnUse" cx="0" cy="0" r={R}>
                      <stop stopColor={ramp.rise[0]} />
                      <stop offset="1" stopColor={ramp.rise[2]} />
                    </radialGradient>
                    <JellyLight id={`${id}-jelly`} ramp={ramp} />
                  </>
                )}
                <clipPath id={`${id}-shape`}>
                  <path d={path} />
                </clipPath>
              </defs>
              <g transform={`translate(${C.x} ${C.y})`}>
                {grid && scale.ticks.filter((t) => t > 0).map((t) => <path key={t} d={outline(names.map((_, i) => spoke(i, count, scale(t))))} fill="none" stroke={t === scale.domain[1] ? 'var(--dc-rule)' : 'var(--dc-grid)'} />)}
                {grid && names.map((name, i) => <path key={name} d={`M0 0L${spoke(i, count, R).join(' ')}`} stroke="var(--dc-grid)" />)}
                {variant === 'counted' ? (
                  <g clipPath={`url(#${id}-shape)`} strokeLinejoin={kind === 'gooey' ? 'round' : 'miter'}>
                    {Array.from({length: Math.ceil(R / u)}, (_, k) => {
                      const ink = inkAt(ramp, ((k + 1) * u) / R);
                      return <path key={k} d={outline(names.map((_, i) => spoke(i, count, (k + 0.5) * u)))} fill="none" stroke={(k + 1) % 10 === 0 ? ink : mix(ink, 'transparent', 35)} strokeWidth={Math.max(1, (u - 1) * Math.cos(Math.PI / count))} />;
                    })}
                  </g>
                ) : kind === 'solid' ? (
                  <path d={path} fill={mix(ramp.rise[1], 'transparent', 55)} />
                ) : kind === 'gooey' ? (
                  <Jelly shape={(w) => jellied(shape, w)} touch={active} fill={`url(#${id}-fill)`} filter={`url(#${id}-jelly)`} opacity={0.92} />
                ) : (
                  <Dots points={shape} hue={ramp} signal={signal} material={kind} active={active} selected={selected} />
                )}
                {!(kind === 'gooey' && variant === 'halftone') && <path d={path} fill="none" stroke={ramp.rise[2]} strokeWidth={kind === 'solid' || variant === 'counted' ? 2 : 1.5} strokeLinejoin="round" />}
                {against && <path d={outline(second)} fill="none" stroke="currentColor" strokeWidth={1.5} strokeDasharray="3 3" strokeLinejoin="round" />}
                {shape.map(([px, py], i) => {
                  const on = shown === i;
                  const side = on ? 9 : 5;
                  const fill = (selected === i ? signal : ramp).rise[2];
                  return values[i] === null ? null : kind === 'dither' || kind === 'gooey' ? <circle key={names[i]} cx={px} cy={py} r={side / 2} fill={fill} stroke="var(--page-ground, Canvas)" strokeWidth={1.5} /> : <rect key={names[i]} x={px - side / 2} y={py - side / 2} width={side} height={side} fill={fill} stroke="var(--page-ground, Canvas)" strokeWidth={1.5} />;
                })}
                {names.map((name, i) => {
                  const at = labelled(i);
                  const wedge = [spoke(i - 0.5, count, R + 40), spoke(i, count, R + 50), spoke(i + 0.5, count, R + 40)];
                  return (
                    <g key={name} data-dc-mark data-active={active === i || undefined} data-selected={selected === i || undefined}>
                      <path d={`M0 0L${wedge.map((p) => p.join(' ')).join('L')}Z`} fill="transparent" onPointerEnter={() => point(i)} onClick={() => toggle(i)} />
                      {axes && (
                        <text x={at.x} y={at.y} textAnchor={at.anchor} className="dc-label" pointerEvents="none">
                          {name}
                          {shown === i && <tspan className="dc-marker-value" dx={6}>{say(values[i])}</tspan>}
                        </text>
                      )}
                    </g>
                  );
                })}
                {children}
              </g>
            </svg>
            {against && (
              <p className="dc-key">
                <svg width={18} height={8} aria-hidden>
                  <path d="M0 4h18" stroke="currentColor" strokeWidth={1.5} strokeDasharray="3 3" />
                </svg>
                {againstName}
                {shown !== null && <span>{say(others[shown])}</span>}
              </p>
            )}
          </div>
        ),
      }}
    />
  );
}

/** Several values of one thing, each on its own spoke. */
export const RadarChart = /* @__PURE__ */ forwardRef(function RadarChart<T>(props: RadarChartProps<T>, ref: Ref<HTMLElement>) {
  return (
    <MotionModeContext.Provider value={props.motion ?? 'auto'}>
      <Radar {...props} figureRef={ref} />
    </MotionModeContext.Provider>
  );
}) as <T>(props: RadarChartProps<T> & RefAttributes<HTMLElement>) => ReactElement | null;
