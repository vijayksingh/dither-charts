import {forwardRef, memo, useMemo, useState, type PointerEvent, type ReactElement, type Ref, type RefAttributes} from 'react';
import {amount, decimalsOf, read, type Accessor, type Amount, type Label} from '../accessor';
import {axisRoom, ChartRoot, PlotScaleProvider, useChartId, useRamps, useSelection, writer, YGrid, type ChartProps, type SelectionProps} from '../chart';
import {useOnLight} from '../appearance';
import {MOTION} from '../engine/motion';
import {MotionModeContext, useMotionMode} from '../engine/motion-mode';
import {useTravel} from '../engine/travel';
import {JellyLight} from '../material/gooey/jelly';
import {rampFor, type Palette} from '../material/ramp';
import type {Ramp} from '../material/types';
import {linearScale, logScale} from '../scales';
import {useWidth} from '../use-width';
import {f, HALFTONE, inkAt, Inks, mix, pixelSide, stamp} from './looks';
import {Legend, seriesPalettes} from './series';

/* ─────────────────────────────────────────────────────────
 * SCATTER
 *
 * One point for each datum, placed by two numbers. Behind the points, dots on
 * a grid swell where points crowd together, so a cluster is seen before any
 * point is read. With groups, each dot takes the color of the group that
 * crowds it most.
 *
 *   cloud     the points over their density (the default)
 *   points    the points alone
 *   frontier  the points nothing beats on both axes, joined by a line, with
 *             dots behind it that swell toward it. Any point off the line has
 *             one on it that is at least as good both ways. Needs `better`.
 * ───────────────────────────────────────────────────────── */

const LAYOUT = {headroom: 14, named: 26, labelHeight: 22, right: 14, inset: 10};
const POINT = {radius: 4.5, active: 6.5, reach: 44};
const CLOUD = {
  pitch: 6,
  spread: 24,  // px over which one point is felt
  least: 0.07, // of the densest place: below this there is no dot
  curve: 0.75,
  most: 0.5,   // the largest dot's radius, as a share of the pitch
  quiet: 48,   // % the ink gives way, so points stay in front
};
const DROP = {radius: 21, touched: 25, core: 9, melt: 7, opacity: 0.72}; // px of each point's jelly
const FRONTIER = {depth: 84, quiet: 30, least: 0.04}; // px over which the dots behind the line fade
const MOVE = /* @__PURE__ */ (() => ({grow: MOTION.grow, shrink: MOTION.grow, stagger: false}))();

export type ScatterVariant = 'cloud' | 'points' | 'frontier';
type Better = 'higher' | 'lower';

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
  /** The default is `frontier` when there is a `better`, and `cloud` when there isn't. */
  variant?: ScatterVariant;
  /** Which way is better on each axis, such as `{x: 'lower', y: 'higher'}` for cost and score. */
  better?: {x: Better; y: Better};
  /** 'log' for an `x` that spans several sizes, such as prices from 0.1 to 100. Every `x` must be above 0. */
  xScale?: 'linear' | 'log';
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
const Cloud = /* @__PURE__ */ memo(function Cloud({spots, groups, ramps, material, width, height}: {spots: readonly Spot[]; groups: number; ramps: readonly Ramp[]; material: string; width: number; height: number}) {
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
    inks.add(ink, `M${f(cx - r)} ${cy}a${r} ${r} 0 1 0 ${f(2 * r)} 0a${r} ${r} 0 1 0 ${f(-2 * r)} 0`);
  }
  return (
    <g shapeRendering={square ? 'crispEdges' : 'auto'}>
      {inks.nodes()}
    </g>
  );
});

/** The cloud as jelly: a drop for each point, and drops that touch are one body, deeper where more of them are. The drop under the pointer swells. */
function Drops({id, spots, ramps, width, height, touched}: {id: string; spots: readonly Spot[]; ramps: readonly Ramp[]; width: number; height: number; touched: Spot | null}) {
  const box = {x: -40, y: -40, width: width + 80, height: height + 80};
  const spring = useMotionMode() === 'reduced' ? {} : {transition: 'r 520ms cubic-bezier(.3, 2.4, .5, 1)'};
  return (
    <g opacity={DROP.opacity}>
      <clipPath id={`${id}-drops`}>
        <rect x={-10} width={width + 20} height={height} />
      </clipPath>
      <g clipPath={`url(#${id}-drops)`}>
        {ramps.map((ramp, g) => {
          const own = spots.filter((s) => s.group === g);
          return (
            <g key={g}>
              <JellyLight id={`${id}-drops-${g}`} ramp={ramp} melt={DROP.melt} box={box} />
              <g filter={`url(#${id}-drops-${g})`}>
                {own.map((s, i) => (
                  <circle key={i} cx={f(s.x)} cy={f(s.y)} fill={ramp.rise[0]} style={{...spring, r: `${s === touched ? DROP.touched : DROP.radius}px`}} />
                ))}
                {own.map((s, i) => (
                  <circle key={i} cx={f(s.x)} cy={f(s.y)} r={DROP.core} fill={ramp.rise[1]} />
                ))}
              </g>
            </g>
          );
        })}
      </g>
    </g>
  );
}

/** Behind the frontier as jelly: one ribbon that hangs from the steps. */
function Ribbon({id, points, sx, sy, ramp, width, height}: {id: string; points: readonly (readonly [number, number])[]; sx: number; sy: number; ramp: Ramp; width: number; height: number}) {
  const deep = FRONTIER.depth * 0.6;
  return (
    <g opacity={DROP.opacity}>
      <JellyLight id={`${id}-ribbon`} ramp={ramp} melt={3} box={{x: -20, y: -20, width: width + 40, height: height + 40}} />
      <g filter={`url(#${id}-ribbon)`} fill={ramp.rise[0]}>
        {points.map(([x, y], i) => {
          // Long enough across to reach the next point's own corner, so the steps are one body.
          const next = Math.max(0, ...points.map(([ox]) => sx * (ox - x)).filter((d) => d > 0).sort((a, b) => a - b).slice(0, 1));
          const to = Math.max(0, Math.min(width, x + sx * (next + deep)));
          const down = Math.max(0, Math.min(height, y + sy * deep));
          return <rect key={i} x={f(Math.min(x, to))} y={f(Math.min(y, down))} width={f(Math.abs(to - x))} height={f(Math.abs(down - y))} />;
        })}
      </g>
    </g>
  );
}

/** The dots behind the frontier: `sx` and `sy` are 1 where larger px is worse. */
const Behind = /* @__PURE__ */ memo(function Behind({points, sx, sy, ramp, material, width, height}: {points: readonly (readonly [number, number])[]; sx: number; sy: number; ramp: Ramp; material: string; width: number; height: number}) {
  const p = material === 'pixel' ? HALFTONE.pixel : HALFTONE.pitch;
  const square = material === 'pixel' || material === 'solid';
  const inks = new Inks();
  for (let row = 0; row < Math.floor(height / p); row++) {
    for (let column = 0; column < Math.floor(width / p); column++) {
      const cx = (column + (!square && row % 2 ? 1 : 0.5)) * p;
      const cy = (row + 0.5) * p;
      // How far behind the line: the deepest it lies inside any one point's corner.
      let deep = -1;
      for (const [x, y] of points) deep = Math.max(deep, Math.min(sx * (cx - x), sy * (cy - y)));
      if (deep < 2) continue;
      const g = 1 - deep / FRONTIER.depth;
      if (g < FRONTIER.least) continue;
      if (material === 'solid') {
        const layer = g > 0.66 ? 3 : g > 0.33 ? 2 : 1;
        inks.add(mix(ramp.rise[1], 'transparent', 94 - layer * 16), `M${cx - p / 2} ${cy - p / 2}h${p}v${p}h${-p}z`);
      } else stamp(material, inkAt(ramp, g * 0.8), inks, cx, cy, g * 0.9, column, row);
    }
  }
  return (
    <g shapeRendering={square ? 'crispEdges' : 'auto'} opacity={material === 'solid' ? 1 : 1 - FRONTIER.quiet / 100}>
      {inks.nodes()}
    </g>
  );
});

function Scatter<T>({data, x, y, name, group, title, caption, unit = '', xUnit = '', format, xFormat, locale = 'en-GB', better, variant: wantedVariant = better ? 'frontier' : 'cloud', xScale = 'linear', height = 240, material, palette = 'tide', palettes, selectedPalette, motion: _motion, appearance, loading = false, empty = 'No data', selected: selectedProp, defaultSelected, onSelectedChange, onActiveChange, figureRef, ...dom}: ScatterChartProps<T> & {figureRef: Ref<HTMLElement>}) {
  const id = useChartId();
  const variant = wantedVariant === 'frontier' && !better ? 'cloud' : wantedVariant;
  const [onLight, look] = useOnLight(appearance);
  const [ramp, signal] = useRamps(onLight, palette, selectedPalette);
  const [box, measured] = useWidth<HTMLDivElement>(536);
  const [picked, setPicked] = useState<string | null>(null);

  // A point needs both numbers. Left to right, so the arrow keys move the way the eye does.
  const known = data
    .map((datum, i) => ({datum, x: amount(x, datum, i), y: amount(y, datum, i), name: String(read(name, datum, i)), group: group ? String(read(group, datum, i)) : ''}))
    .filter((d): d is typeof d & {x: number; y: number} => d.x !== null && d.y !== null && (xScale !== 'log' || d.x > 0))
    .sort((a, b) => a.x - b.x || a.y - b.y);
  const groups = [...new Set(data.map((d, i) => (group ? String(read(group, d, i)) : '')))];
  const {active, found: selected, point, toggle, plotProps} = useSelection({data: known.map((d) => d.datum), keys: known.map((d) => d.name), grid: {rows: 1}, selected: selectedProp, defaultSelected, onSelectedChange, onActiveChange});
  const {say, withUnit} = writer(format, locale, unit);
  const across = writer(xFormat, locale, xUnit);

  // Names on the frontier stand above their points.
  const headroom = variant === 'frontier' && better?.y !== 'lower' ? LAYOUT.named : LAYOUT.headroom;
  const range = (values: number[]): [number, number] => (values.length ? [Math.min(...values), Math.max(...values)] : [0, 1]);
  const vy = linearScale(range(known.map((d) => d.y)), [headroom + height, headroom], {count: height < 140 ? 2 : 4});
  const left = axisRoom(vy, say);
  const width = Math.max(120, Math.floor(measured - left - LAYOUT.right));
  const plot = {x: left, y: headroom, width, height};
  const base = plot.y + height;
  const steps = {count: Math.max(2, Math.min(9, Math.round(width / 52)))};
  const across_: [number, number] = [plot.x + LAYOUT.inset, plot.x + width - LAYOUT.inset];
  const vx = xScale === 'log' ? logScale(known.length ? range(known.map((d) => d.x)) : [1, 10], across_, steps) : linearScale(range(known.map((d) => d.x)), across_, steps);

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

  // On the frontier: nothing else is at least as good on both axes and better on one.
  const [bx, by] = [better?.x === 'lower' ? -1 : 1, better?.y === 'lower' ? -1 : 1];
  const front = variant !== 'frontier' ? [] : known.map((_, i) => i).filter((i) => visible(i) && !known.some((d, j) => j !== i && visible(j) && bx * (d.x - known[i].x) >= 0 && by * (d.y - known[i].y) >= 0 && (d.x !== known[i].x || d.y !== known[i].y)));
  const corners = front.map(at);
  // Steps, not straight lines between points: nothing is known to sit in between.
  let edge = '';
  if (corners.length) {
    const worst = [bx > 0 ? plot.x : plot.x + width, by > 0 ? base : plot.y];
    const path = bx > 0 ? [...corners].reverse() : corners;
    // From the point that is best across, to the one that is best up.
    edge = `M${f(path[0][0])} ${worst[1]}V${f(path[0][1])}`;
    for (const [cx, cy] of path.slice(1)) edge += `H${f(cx)}V${f(cy)}`;
    edge += `H${worst[0]}`;
  }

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
  /** No room for the name on the outer side. */
  const nameInside = (i: number) => bx < 0 && at(i)[0] - known[i].name.length * 6.1 - 8 < plot.x;
  // Names on the frontier, from the best up; one that would touch a name already there is left for the pointer.
  const placed: {i: number; x: number; y: number; end: boolean}[] = [];
  const taken: [number, number, number, number][] = [];
  for (const i of [...front].sort((a, b) => by * (known[b].y - known[a].y))) {
    const out = nameInside(i) ? 1 : bx;
    const [px, py] = at(i);
    const x = px + out * 8;
    const y = py - by * 8 + (by > 0 ? 0 : 6);
    const wide = known[i].name.length * 6.1;
    const spot: [number, number, number, number] = [out > 0 ? x : x - wide, y - 10, out > 0 ? x + wide : x, y + 3];
    if (spot[3] > base || taken.some((t) => spot[0] < t[2] + 6 && spot[2] > t[0] - 6 && spot[1] < t[3] && spot[3] > t[1])) continue;
    taken.push(spot, [px - 7, py - 7, px + 7, py + 7]);
    placed.push({i, x, y, end: out < 0});
  }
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
        reading: {value: shown === null ? (front.length || known.length) : known[shown].y, decimals: shown === null ? 0 : decimalsOf(known.map((d) => d.y)), digits: shown === null ? String(front.length || known.length).length : String(Math.floor(Math.max(...known.map((d) => Math.abs(d.y))))).length + decimalsOf(known.map((d) => d.y)), label: shown === null ? (front.length ? `of ${known.length} on the frontier` : known.length === 1 ? 'point' : 'points') : `${known[shown].name}, at ${across.withUnit(known[shown].x)}`},
        keys: 'Use arrow keys to move between points from left to right, Enter to select.',
        live: active === null ? '' : `${known[active].name}: ${withUnit(known[active].y)} at ${across.withUnit(known[active].x)}${known[active].group ? `, ${known[active].group}` : ''}${front.includes(active) ? ', on the frontier' : ''}${selected === active ? ', selected' : ''}`,
        height: base + LAYOUT.labelHeight,
        loading,
        nothing: known.length ? null : empty,
        plotProps,
        plot: ({grid, axes, children}) => (
          <div ref={box}>
            <svg width={plot.x + width + LAYOUT.right} height={base + LAYOUT.labelHeight} aria-hidden onPointerMove={(e) => point(nearest(e))} onPointerLeave={() => point(null)} onClick={() => active !== null && toggle(active)}>
              <rect width={plot.x + width + LAYOUT.right} height={base + LAYOUT.labelHeight} fill="transparent" />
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
                  {kind === 'gooey' ? (
                    <Drops id={id} spots={spots} ramps={ramps} width={width} height={height} touched={active === null ? null : (spots.find((s) => s.x === places[active][0] - plot.x && s.y === places[active][1] - plot.y) ?? null)} />
                  ) : (
                    <Cloud spots={spots} groups={Math.max(1, groups.length)} ramps={ramps} material={kind} width={width} height={height} />
                  )}
                </g>
              )}
              {variant === 'frontier' && (
                <>
                  <g transform={`translate(${plot.x} ${plot.y})`}>
                    {kind === 'gooey' ? (
                      <Ribbon id={id} points={corners.map(([cx, cy]) => [cx - plot.x, cy - plot.y] as const)} sx={-bx} sy={by} ramp={ramp} width={width} height={height} />
                    ) : (
                      <Behind points={corners.map(([cx, cy]) => [cx - plot.x, cy - plot.y] as const)} sx={-bx} sy={by} ramp={ramp} material={kind} width={width} height={height} />
                    )}
                  </g>
                  <path d={edge} fill="none" stroke={ramp.rise[2]} strokeWidth={1.5} />
                </>
              )}
              {shown !== null && (
                <path d={`M${left - 4} ${f(at(shown)[1])}H${f(at(shown)[0])}V${base}`} fill="none" stroke="currentColor" strokeDasharray="2 3" opacity={0.6} />
              )}
              {known.map((d, i) => (
                <g key={d.name} className="dc-mark" data-dc-mark data-active={active === i || undefined} data-selected={selected === i || undefined} data-dimmed={!visible(i) || undefined}>
                  {dot(i, active === i ? POINT.active : variant === 'frontier' && !front.includes(i) ? POINT.radius - 1 : POINT.radius, inkOf(i))}
                </g>
              ))}
              {/* The corner outside the line is empty: nothing is better, so a name there covers no point. */}
              {placed.map(({i, x: nx, y: ny, end}) =>
                i === shown ? null : (
                  <text key={known[i].name} x={f(nx)} y={f(ny)} textAnchor={end ? 'end' : 'start'} className="dc-label dc-front-name">
                    {known[i].name}
                  </text>
                ),
              )}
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
