import {forwardRef, memo, useMemo, useState, type PointerEvent, type ReactElement, type Ref, type RefAttributes} from 'react';
import {amount, decimalsOf, read, type Accessor, type Amount, type Label} from '../accessor';
import {axisRoom, ChartRoot, PlotScaleProvider, useChartId, useRamps, useSelection, writer, YGrid, type ChartProps, type SelectionProps} from '../chart';
import {useOnLight} from '../appearance';
import {MOTION} from '../engine/motion';
import {MotionModeContext} from '../engine/motion-mode';
import {useTravel} from '../engine/travel';
import {gooFilter} from '../material/gooey/base';
import {rampFor, type Palette} from '../material/ramp';
import type {Ramp} from '../material/types';
import {linearScale} from '../scales';
import {useWidth} from '../use-width';
import {f, HALFTONE, inkAt, Inks, mix, pixelSide} from './looks';
import {Legend, seriesPalettes} from './series';

/* ─────────────────────────────────────────────────────────
 * SCATTER
 *
 * One point for each datum, placed by two numbers. Behind the points, dots on
 * a grid swell where points crowd together, so a cluster is seen before any
 * point is read. With groups, each dot takes the color of the group that
 * crowds it most.
 *
 *   cloud   the points over their density (the default)
 *   points  the points alone
 * ───────────────────────────────────────────────────────── */

const LAYOUT = {headroom: 14, labelHeight: 22, right: 14, inset: 10};
const POINT = {radius: 4.5, active: 6.5, reach: 44};
const CLOUD = {
  pitch: 6,
  spread: 24,  // px over which one point is felt
  least: 0.07, // of the densest place: below this there is no dot
  curve: 0.75,
  most: 0.5,   // the largest dot's radius, as a share of the pitch
  melt: 0.3,   // gooey: above this density the dots run together
  quiet: 48,   // % the ink gives way, so points stay in front
};
const MOVE = /* @__PURE__ */ (() => ({grow: MOTION.grow, shrink: MOTION.grow, stagger: false}))();

export type ScatterVariant = 'cloud' | 'points';

export interface ScatterChartProps<T> extends ChartProps<T>, SelectionProps<T> {
  /** The number that places a point from left to right. */
  x: Accessor<T, Amount>;
  /** The number that places a point from bottom to top. */
  y: Accessor<T, Amount>;
  /** Each point's name. Names are the selection's keys, so they should be unique. */
  name: Accessor<T, Label>;
  /** Which group a point belongs to. Each group has a palette of its own. */
  group?: Accessor<T, Label>;
  /** One palette per group, in the order the groups first appear. */
  palettes?: readonly Palette[];
  variant?: ScatterVariant;
  /** What `x` counts. `unit` is for `y`. */
  xUnit?: string;
  /** Writes an `x` value. The default follows `locale`. */
  xFormat?: (value: number) => string;
  /** The plot's height in px. */
  height?: number;
}

interface Spot {
  x: number;
  y: number;
  group: number;
}

/** Density on a grid, drawn as dots. It follows the data's places, not points on their way there. */
const Cloud = /* @__PURE__ */ memo(function Cloud({spots, groups, ramps, material, width, height, melt}: {spots: readonly Spot[]; groups: number; ramps: readonly Ramp[]; material: string; width: number; height: number; melt: string}) {
  const square = material === 'pixel' || material === 'solid';
  const p = material === 'pixel' ? HALFTONE.pixel : CLOUD.pitch;
  const columns = Math.floor(width / p);
  const rows = Math.floor(height / p);
  const field = Array.from({length: groups}, () => new Float32Array(columns * rows));
  const reach = CLOUD.spread * 2.5;
  // Each point only touches the cells near it, so a thousand points stay cheap.
  for (const spot of spots) {
    const cells = field[spot.group];
    for (let r = Math.max(0, Math.floor((spot.y - reach) / p)); r < Math.min(rows, (spot.y + reach) / p); r++) {
      for (let c = Math.max(0, Math.floor((spot.x - reach) / p)); c < Math.min(columns, (spot.x + reach) / p); c++) {
        const dx = (c + 0.5) * p - spot.x;
        const dy = (r + 0.5) * p - spot.y;
        cells[r * columns + c] += Math.exp(-(dx * dx + dy * dy) / (2 * CLOUD.spread * CLOUD.spread));
      }
    }
  }
  let most = 1e-9;
  for (let i = 0; i < columns * rows; i++) most = Math.max(most, field.reduce((a, cells) => a + cells[i], 0));
  const inks = new Inks();
  const melted = new Inks();
  for (let i = 0; i < columns * rows; i++) {
    let sum = 0;
    let first = 0;
    field.forEach((cells, g) => {
      sum += cells[i];
      if (cells[i] > field[first][i]) first = g;
    });
    const d = sum / most;
    if (d < CLOUD.least) continue;
    const row = Math.floor(i / columns);
    const cx = ((i % columns) + 0.5 + (!square && row % 2 ? 0.5 : 0)) * p;
    const cy = (row + 0.5) * p;
    const ramp = ramps[first];
    if (material === 'solid') {
      // Flat paper: three steps with hard edges, like contour lines.
      const layer = d > 0.66 ? 3 : d > 0.33 ? 2 : d > 0.12 ? 1 : 0;
      if (layer) inks.add(mix(ramp.rise[1], 'transparent', 94 - layer * 16), `M${cx - p / 2} ${cy - p / 2}h${p}v${p}h${-p}z`);
      continue;
    }
    const r = f(p * CLOUD.most * d ** CLOUD.curve + 0.3);
    const ink = mix(inkAt(ramp, d), 'transparent', CLOUD.quiet);
    if (square) {
      const side = material === 'pixel' ? pixelSide(r, i % columns, row) : Math.min(p - 1, Math.max(2, Math.round(r * 1.9)));
      inks.add(ink, `M${cx - side / 2} ${cy - side / 2}h${side}v${side}h${-side}z`);
      continue;
    }
    // The filter drops see-through and small dots, so gooey melts solid ones and fades the whole pool.
    const pool = material === 'gooey' && d > CLOUD.melt;
    const size = pool ? f(r + 1) : r;
    (pool ? melted : inks).add(pool ? inkAt(ramp, d) : ink, `M${f(cx - size)} ${cy}a${size} ${size} 0 1 0 ${f(2 * size)} 0a${size} ${size} 0 1 0 ${f(-2 * size)} 0`);
  }
  return (
    <g shapeRendering={square ? 'crispEdges' : 'auto'}>
      {inks.nodes()}
      {material === 'gooey' && <g filter={melt} opacity={1 - CLOUD.quiet / 100}>{melted.nodes()}</g>}
    </g>
  );
});

function Scatter<T>({data, x, y, name, group, title, caption, unit = '', xUnit = '', format, xFormat, locale = 'en-GB', variant = 'cloud', height = 240, material, palette = 'tide', palettes, selectedPalette, motion: _motion, appearance, loading = false, empty = 'No data', selected: selectedProp, defaultSelected, onSelectedChange, onActiveChange, figureRef, ...dom}: ScatterChartProps<T> & {figureRef: Ref<HTMLElement>}) {
  const id = useChartId();
  const [onLight, look] = useOnLight(appearance);
  const [ramp, signal] = useRamps(onLight, palette, selectedPalette);
  const [box, measured] = useWidth<HTMLDivElement>(536);
  const [picked, setPicked] = useState<string | null>(null);

  // A point needs both numbers. Left to right, so the arrow keys move the way the eye does.
  const known = data
    .map((datum, i) => ({datum, x: amount(x, datum, i), y: amount(y, datum, i), name: String(read(name, datum, i)), group: group ? String(read(group, datum, i)) : ''}))
    .filter((d): d is typeof d & {x: number; y: number} => d.x !== null && d.y !== null)
    .sort((a, b) => a.x - b.x || a.y - b.y);
  const groups = [...new Set(data.map((d, i) => (group ? String(read(group, d, i)) : '')))];
  const {active, found: selected, point, toggle, plotProps} = useSelection({data: known.map((d) => d.datum), keys: known.map((d) => d.name), grid: {rows: 1}, selected: selectedProp, defaultSelected, onSelectedChange, onActiveChange});
  const {say, withUnit} = writer(format, locale, unit);
  const across = writer(xFormat, locale, xUnit);

  const range = (values: number[]): [number, number] => (values.length ? [Math.min(...values), Math.max(...values)] : [0, 1]);
  const vy = linearScale(range(known.map((d) => d.y)), [LAYOUT.headroom + height, LAYOUT.headroom], {count: height < 140 ? 2 : 4});
  const left = axisRoom(vy, say);
  const width = Math.max(120, Math.floor(measured - left - LAYOUT.right));
  const plot = {x: left, y: LAYOUT.headroom, width, height};
  const base = plot.y + height;
  const vx = linearScale(range(known.map((d) => d.x)), [plot.x + LAYOUT.inset, plot.x + width - LAYOUT.inset], {count: Math.max(2, Math.min(9, Math.round(width / 52)))});

  const places = known.map((d) => [vx(d.x), vy(d.y)] as const);
  // As shares of the plot, so a change of size isn't a change of data.
  const now = useTravel(places.flatMap(([px, py]) => [(px - plot.x) / width, (py - plot.y) / height]), {config: MOVE, enter: 0.5});
  const at = (i: number) => [plot.x + (now[i * 2] ?? 0) * width, plot.y + (now[i * 2 + 1] ?? 0) * height] as const;

  const hues = seriesPalettes(groups.length, palette, palettes, groups.length > 3 ? 1 : 2);
  const hueKey = hues.join();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const ramps = useMemo(() => (group ? hues.map((hue) => rampFor(hue, onLight)) : [ramp]), [hueKey, onLight, ramp, !!group]);
  const inGroup = (i: number) => groups.indexOf(known[i].group);
  const visible = (i: number) => picked === null || known[i].group === picked;
  const placeKey = places.join() + picked;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const spots = useMemo(() => places.map(([px, py], i) => ({x: px - plot.x, y: py - plot.y, group: inGroup(i)})).filter((_, i) => visible(i)), [placeKey]);

  const kind = material?.name ?? 'dither';
  const square = kind === 'pixel';
  const shown = active ?? selected;
  const nearest = (e: PointerEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const mx = e.clientX - r.left;
    const my = e.clientY - r.top;
    let best: number | null = null;
    let far = POINT.reach;
    places.forEach(([px, py], i) => {
      const d = Math.hypot(px - mx, py - my);
      if (visible(i) && d < far) [best, far] = [i, d];
    });
    return best;
  };
  const dot = (i: number, r: number, fill: string) => {
    const [cx, cy] = at(i);
    const edge = {fill, stroke: 'var(--page-ground, Canvas)', strokeWidth: 1.5};
    return square ? <rect x={Math.round(cx - r)} y={Math.round(cy - r)} width={2 * r} height={2 * r} shapeRendering="crispEdges" {...edge} /> : <circle cx={f(cx)} cy={f(cy)} r={r} {...edge} />;
  };
  const inkOf = (i: number) => (selected === i ? signal : ramps[Math.max(0, group ? inGroup(i) : 0)]).rise[2];

  return (
    <ChartRoot
      {...dom}
      figureRef={figureRef}
      kind="scatter"
      variant={variant}
      material={kind}
      state={{
        id,
        look,
        title,
        caption,
        format: shown === null ? undefined : format,
        reading: {value: shown === null ? known.length : known[shown].y, decimals: shown === null ? 0 : decimalsOf(known.map((d) => d.y)), digits: shown === null ? String(known.length).length : String(Math.floor(Math.max(...known.map((d) => Math.abs(d.y))))).length + decimalsOf(known.map((d) => d.y)), label: shown === null ? (known.length === 1 ? 'point' : 'points') : `${known[shown].name}, at ${across.withUnit(known[shown].x)}`},
        keys: 'Use arrow keys to move between points from left to right, Enter to select.',
        live: active === null ? '' : `${known[active].name}: ${withUnit(known[active].y)} at ${across.withUnit(known[active].x)}${known[active].group ? `, ${known[active].group}` : ''}${selected === active ? ', selected' : ''}`,
        height: base + LAYOUT.labelHeight,
        loading,
        nothing: known.length ? null : empty,
        plotProps,
        plot: ({grid, axes, children}) => (
          <div ref={box}>
            <svg width={plot.x + width + LAYOUT.right} height={base + LAYOUT.labelHeight} aria-hidden onPointerMove={(e) => point(nearest(e))} onPointerLeave={() => point(null)} onClick={() => active !== null && toggle(active)}>
              <rect width={plot.x + width + LAYOUT.right} height={base + LAYOUT.labelHeight} fill="transparent" />
              {kind === 'gooey' && <defs>{gooFilter(`${id}-melt`, -8, -8, width + 16, height + 16)}</defs>}
              <g shapeRendering="crispEdges">
                <YGrid scale={vy} x={left - 4} width={width + 4} grid={grid} axes={axes} say={say} />
                <rect x={left - 4} y={base} width={width + 4} height={1} fill="var(--dc-rule)" />
                {vx.ticks.map((t) => (
                  <g key={t}>
                    <rect x={Math.round(vx(t))} y={base} width={1} height={4} fill="var(--dc-rule)" />
                    {axes && (
                      <text x={vx(t)} y={base + 17} textAnchor="middle" className="dc-label">
                        {across.say(t)}
                      </text>
                    )}
                  </g>
                ))}
              </g>
              {variant === 'cloud' && (
                <g transform={`translate(${plot.x} ${plot.y})`}>
                  <Cloud spots={spots} groups={Math.max(1, groups.length)} ramps={ramps} material={kind} width={width} height={height} melt={`url(#${id}-melt)`} />
                </g>
              )}
              {shown !== null && (
                <path d={`M${left - 4} ${f(at(shown)[1])}H${f(at(shown)[0])}V${base}`} fill="none" stroke="currentColor" strokeDasharray="2 3" opacity={0.6} />
              )}
              {known.map((d, i) => (
                <g key={d.name} className="dc-mark" data-dc-mark data-active={active === i || undefined} data-selected={selected === i || undefined} data-dimmed={!visible(i) || undefined}>
                  {dot(i, active === i ? POINT.active : POINT.radius, inkOf(i))}
                </g>
              ))}
              {shown !== null && (
                <>
                  {dot(shown, POINT.active, inkOf(shown))}
                  <text x={f(Math.min(plot.x + width - 4, Math.max(plot.x + 4, at(shown)[0])))} y={f(at(shown)[1] < plot.y + 22 ? at(shown)[1] + 22 : at(shown)[1] - 13)} textAnchor={at(shown)[0] > plot.x + width - 60 ? 'end' : at(shown)[0] < plot.x + 60 ? 'start' : 'middle'} className="dc-marker-value">
                    {known[shown].name}
                  </text>
                </>
              )}
              <PlotScaleProvider value={{scale: vy, along: 'up', box: plot, signal}}>{children}</PlotScaleProvider>
            </svg>
            {group && <Legend label="Groups" picked={picked} onPick={setPicked} items={groups.map((key, g) => ({key, name: key, fill: ramps[g].rise[2], value: String(known.filter((d) => d.group === key).length)}))} />}
          </div>
        ),
      }}
    />
  );
}

/** Two numbers for each datum, and where they crowd together. */
export const ScatterChart = /* @__PURE__ */ forwardRef(function ScatterChart<T>(props: ScatterChartProps<T>, ref: Ref<HTMLElement>) {
  return (
    <MotionModeContext.Provider value={props.motion ?? 'auto'}>
      <Scatter {...props} figureRef={ref} />
    </MotionModeContext.Provider>
  );
}) as <T>(props: ScatterChartProps<T> & RefAttributes<HTMLElement>) => ReactElement | null;
