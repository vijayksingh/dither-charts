import {forwardRef, memo, useRef, type ReactElement, type Ref, type RefAttributes} from 'react';
import {amount, decimalsOf, read, type Accessor, type Amount, type Label} from '../accessor';
import {ChartRoot, PlotScaleProvider, useChartId, useRamps, useSelection, writer, type ChartProps, type SelectionProps} from '../chart';
import {useOnLight} from '../appearance';
import {DURATION, EASE, MOTION} from '../engine/motion';
import {MotionModeContext} from '../engine/motion-mode';
import {useTravel} from '../engine/travel';
import {JellyLight, type Wobble} from '../material/gooey/jelly';
import type {Ramp} from '../material/types';
import {linearScale, logScale} from '../scales';
import {useWidth} from '../use-width';
import {Jelly} from './jelly';
import {f, inkAt, Inks, mix, pitchOf, stamp} from './looks';

/* ─────────────────────────────────────────────────────────
 * INTERVALS
 *
 * A score for each name and how sure it is. A bar would hide that: two scores
 * a point apart look like a first and a second place when either could be
 * ahead. Here each score is a line inside a cloud of dots, large where the
 * true value is likely and small where it isn't.
 *
 * Point at a row and its range runs down the whole plot. Rows it touches stay
 * lit, because the data can't tell them apart from it. The others step back.
 *
 *   cloud  dots by likelihood, with a cap at each end of the range
 *   range  a plain line from one end to the other
 *
 * The axis fits the data and need not start at 0: a place is read, not a length.
 * ───────────────────────────────────────────────────────── */

const LAYOUT = {lane: 34, cloud: 24, top: 8, axis: 24, char: 6.1, names: {min: 40, max: 132}, nameGap: 14, valueGap: 14, maxWidth: 560, inset: 6, minPlot: 96};
/** Standard deviations between a score and the end of a 95% range. */
const Z = 1.96;
const CLOUD = {past: 1.25, narrow: 0.75, least: 0.06};
const MOVE = /* @__PURE__ */ (() => ({grow: MOTION.grow, shrink: MOTION.grow, stagger: false}))();
const REORDER = /* @__PURE__ */ (() => {
  const timing = {duration: DURATION.slow, ease: EASE.smooth};
  return {grow: timing, shrink: timing, stagger: false, delay: () => 180};
})();
/** Score, low and high. */
const CHANNELS = 3;

export type IntervalVariant = 'cloud' | 'range';

export interface IntervalChartProps<T> extends ChartProps<T>, SelectionProps<T> {
  /** Each row's name. Names identify rows from one order to the next, so they must be unique. */
  x: Accessor<T, Label>;
  /** Each row's score. Rows are sorted by it. */
  y: Accessor<T, Amount>;
  /** The low end of the score's 95% range. */
  low: Accessor<T, Amount>;
  /** The high end. */
  high: Accessor<T, Amount>;
  /** 'lower' puts the smallest first, for times, costs and error rates. */
  better?: 'higher' | 'lower';
  variant?: IntervalVariant;
  /** 'log' for values that span several sizes, such as minutes to days. Every value must be above 0. */
  yScale?: 'linear' | 'log';
  /** The most the value axis starts at. The default fits the data. */
  min?: number;
  /** The least it reaches. */
  max?: number;
}

/** Dots about 0: `before` and `after` are px to each end of the range. */
const Cloud = /* @__PURE__ */ memo(function Cloud({before, after, hue, material, light, touch}: {before: number; after: number; hue: Ramp; material: string; light: string; touch: boolean}) {
  if (material === 'solid') {
    // Flat paper: the whole range, and the middle half of it.
    return (
      <>
        <rect x={f(-before)} y={-9} width={f(before + after)} height={18} fill={mix(hue.rise[1], 'transparent', 72)} />
        <rect x={f(-before * 0.344)} y={-9} width={f((before + after) * 0.344)} height={18} fill={mix(hue.rise[1], 'transparent', 35)} />
      </>
    );
  }
  if (material === 'gooey') {
    // One lens: thickest where the score most likely is, and drawn to nothing at both ends of the range.
    const shape = ({sway}: Wobble) => {
      const edge = (s: 1 | -1) =>
        Array.from({length: 25}, (_, i) => {
          const x = -before + ((before + after) * i) / 24;
          const reach = x < 0 ? before : after;
          const z = reach > 0 ? (x / reach) * Z : 0;
          const thick = LAYOUT.cloud / 2 * Math.exp(-0.5 * z * z) * (1 - (z / Z) ** 8) + 0.5;
          return `${f(x)} ${f(s * thick * (1 + 0.3 * sway) + sway * 1.5 * Math.sin((Math.PI * i) / 24))}`;
        });
      return `M${edge(-1).join('L')}L${edge(1).reverse().join('L')}Z`;
    };
    return <Jelly shape={shape} touch={touch} fill={hue.body} filter={light} />;
  }
  const p = pitchOf(material);
  const square = material === 'pixel';
  const rows = LAYOUT.cloud / p;
  const inks = new Inks();
  for (let row = 0; row < rows; row++) {
    const cy = (row + 0.5 - rows / 2) * p;
    const off = !square && row % 2 ? 0.5 : 0;
    const first = Math.ceil((-before * CLOUD.past) / p - off);
    for (let column = first; (column + off) * p <= after * CLOUD.past; column++) {
      const cx = (column + off) * p;
      const side = cx < 0 ? before : after;
      const z = side > 0 ? (cx / side) * Z : cx ? 9 : 0;
      const g = Math.exp(-0.5 * (z * z + ((cy / (LAYOUT.cloud / 2)) * CLOUD.narrow * Z) ** 2));
      if (g < CLOUD.least) continue;
      stamp(material, inkAt(hue, g), inks, cx, cy, g, column + 512, row);
    }
  }
  return <>{inks.nodes()}</>;
});

function Interval<T>({data, x, y, low, high, better = 'higher', title, caption, unit = '', format, locale = 'en-GB', variant = 'cloud', yScale = 'linear', min, max, material, palette = 'tide', selectedPalette, motion: _motion, appearance, loading = false, empty = 'No data', selected: selectedProp, defaultSelected, onSelectedChange, onActiveChange, figureRef, ...dom}: IntervalChartProps<T> & {figureRef: Ref<HTMLElement>}) {
  const id = useChartId();
  const [onLight, look] = useOnLight(appearance);
  const [ramp, signal] = useRamps(onLight, palette, selectedPalette);
  const [box, measured] = useWidth<HTMLDivElement>(LAYOUT.maxWidth);

  // A score with no range is a range of nothing: the line alone.
  const rows = data
    .map((datum, i) => ({datum, name: String(read(x, datum, i)), value: amount(y, datum, i), low: amount(low, datum, i), high: amount(high, datum, i)}))
    .filter((r): r is typeof r & {value: number} => r.value !== null)
    .map((r) => ({...r, low: Math.min(r.value, r.low ?? r.value), high: Math.max(r.value, r.high ?? r.value)}))
    .sort((a, b) => (better === 'lower' ? a.value - b.value : b.value - a.value));
  const {active, found: selected, point, toggle, plotProps} = useSelection({data: rows.map((r) => r.datum), keys: rows.map((r) => r.name), grid: {rows: 1}, selected: selectedProp, defaultSelected, onSelectedChange, onActiveChange});
  const {say, withUnit} = writer(format, locale, unit);

  const {lane, top} = LAYOUT;
  const longest = Math.max(0, ...rows.map((r) => r.name.length)) * LAYOUT.char;
  const names = Math.min(LAYOUT.names.max, Math.max(LAYOUT.names.min, longest), Math.max(LAYOUT.names.min, measured * 0.34));
  const digits = Math.max(1, ...rows.map((r) => say(r.value).length));
  const width = Math.min(LAYOUT.maxWidth, measured);
  const plotX = Math.ceil(names + LAYOUT.nameGap);
  const plot = {x: plotX, y: top, width: Math.max(LAYOUT.minPlot, width - plotX - LAYOUT.valueGap - digits * LAYOUT.char), height: rows.length * lane};
  const ends: [number, number] = rows.length ? [Math.min(min ?? Infinity, ...rows.map((r) => r.low)), Math.max(max ?? -Infinity, ...rows.map((r) => r.high))] : [0, 1];
  const across: [number, number] = [LAYOUT.inset, plot.width - LAYOUT.inset];
  const steps = {count: plot.width < 260 ? 3 : 5};
  const vx = yScale === 'log' && ends[0] > 0 ? logScale(ends, across, {count: 9}) : linearScale(ends, across, steps);
  const floor = plot.y + plot.height;

  // Each name keeps its channels, so new scores move the row that has them. Shares of the plot, so a resize isn't a change of data.
  const channels = useRef(new Map<string, number>()).current;
  for (const r of rows) if (!channels.has(r.name)) channels.set(r.name, channels.size);
  const places = new Array<number>(channels.size * CHANNELS).fill(0.5);
  const lanes = new Array<number>(channels.size).fill(0);
  rows.forEach((r, i) => {
    const c = channels.get(r.name)!;
    [r.value, r.low, r.high].forEach((v, k) => (places[c * CHANNELS + k] = vx(v) / plot.width));
    lanes[c] = i;
  });
  const now = useTravel(places, {config: MOVE, enter: 0.5});
  const at = useTravel(lanes, {config: REORDER, enter: rows.length});

  const kind = material?.name ?? 'dither';
  const shown = active ?? selected;
  const touches = (i: number) => shown === null || (rows[i].low <= rows[shown].high && rows[i].high >= rows[shown].low);
  const tied = shown === null ? 0 : rows.filter((_, i) => i !== shown && touches(i)).length;
  const others = tied ? `overlaps ${tied} ${tied === 1 ? 'other' : 'others'}` : 'clear of the rest';
  const fits = Math.floor(names / LAYOUT.char + 0.01);
  const decimals = decimalsOf(rows.map((r) => r.value));
  const read_ = rows[shown ?? 0];
  const bandFrom = shown === null ? 0 : plot.x + vx(rows[shown].low);
  const bandTo = shown === null ? 0 : plot.x + vx(rows[shown].high);
  const caps = (from: number, to: number, ink: string) => <path d={`M${f(from)} -5v10M${f(to)} -5v10${variant === 'range' ? `M${f(from)} 0H${f(to)}` : ''}`} stroke={ink} strokeWidth={variant === 'range' ? 1.5 : 1} fill="none" />;

  return (
    <ChartRoot
      {...dom}
      figureRef={figureRef}
      kind="interval"
      variant={variant}
      material={kind}
      state={{
        id,
        look,
        title,
        caption,
        format,
        reading: {value: read_?.value ?? null, decimals, digits: String(Math.floor(Math.max(0, ...rows.map((r) => Math.abs(r.value))))).length + decimals, label: !read_ ? '' : shown === null ? read_.name : `${read_.name}, ${others}`},
        keys: 'Use up and down arrow keys to move between rows, Enter to select.',
        live: active === null ? '' : `${active + 1} of ${rows.length}, ${rows[active].name}: ${withUnit(rows[active].value)}, between ${say(rows[active].low)} and ${say(rows[active].high)}, ${others}${selected === active ? ', selected' : ''}`,
        height: Math.max(3, rows.length) * lane + top + LAYOUT.axis,
        loading,
        nothing: rows.length ? null : empty,
        plotProps,
        plot: ({grid, axes, children}) => (
          <div ref={box}>
            <svg width={width} height={floor + LAYOUT.axis} aria-hidden>
              {kind === 'gooey' && (
                <defs>
                  <JellyLight id={`${id}-jelly`} ramp={ramp} soft={0.5} />
                  <JellyLight id={`${id}-jelly-picked`} ramp={signal} soft={0.5} />
                </defs>
              )}
              <g shapeRendering="crispEdges">
                {vx.ticks.map((t) => (
                  <g key={t}>
                    {grid && <rect x={Math.round(plot.x + vx(t))} y={plot.y} width={1} height={plot.height} fill="var(--dc-grid)" />}
                    {axes && (
                      <text x={plot.x + vx(t)} y={floor + 16} textAnchor="middle" className="dc-tick">
                        {say(t)}
                      </text>
                    )}
                  </g>
                ))}
                {shown !== null && (
                  <>
                    <rect x={bandFrom} y={plot.y} width={Math.max(1, bandTo - bandFrom)} height={plot.height} fill="currentColor" opacity={0.06} />
                    <path d={`M${f(bandFrom)} ${plot.y}V${floor}M${f(bandTo)} ${plot.y}V${floor}`} stroke="currentColor" strokeDasharray="2 3" opacity={0.5} fill="none" />
                  </>
                )}
              </g>
              {rows.map((r, i) => {
                const c = channels.get(r.name)!;
                const [mid, from, to] = [0, 1, 2].map((k) => (now[c * CHANNELS + k] ?? 0.5) * plot.width);
                const hue = selected === i ? signal : ramp;
                const cy = plot.y + ((at[c] ?? i) + 0.5) * lane;
                return (
                  <g key={r.name} className="dc-mark" data-dc-mark data-active={active === i || undefined} data-selected={selected === i || undefined} data-dimmed={!touches(i) || undefined}>
                    <text x={plot.x - LAYOUT.nameGap} y={f(cy + 3.5)} textAnchor="end" className="dc-label">
                      {r.name.length > fits ? `${r.name.slice(0, Math.max(1, fits - 1))}…` : r.name}
                    </text>
                    <g transform={`translate(${f(plot.x + mid)} ${f(cy)})`}>
                      {variant === 'cloud' && to - from > 1 && (
                        <g shapeRendering={kind === 'pixel' ? 'crispEdges' : 'auto'}>
                          <Cloud before={f(mid - from)} after={f(to - mid)} hue={hue} material={kind} light={`url(#${id}-jelly${selected === i ? '-picked' : ''})`} touch={active === i} />
                        </g>
                      )}
                      {to - from > 1 && caps(from - mid, to - mid, variant === 'range' ? hue.rise[1] : 'var(--dc-label)')}
                      {kind === 'gooey' ? <rect x={-2.5} y={-9} width={5} height={18} rx={2.5} fill={hue.rise[2]} stroke="var(--page-ground, Canvas)" strokeWidth={1.5} /> : <rect x={-1.5} y={-10} width={3} height={20} fill="currentColor" stroke="var(--page-ground, Canvas)" strokeWidth={2} paintOrder="stroke" />}
                    </g>
                    <text x={plot.x + plot.width + LAYOUT.valueGap} y={f(cy + 3.5)} className="dc-label">
                      {say(r.value)}
                    </text>
                  </g>
                );
              })}
              <PlotScaleProvider value={{scale: vx, along: 'right', box: plot, signal}}>{children}</PlotScaleProvider>
              {rows.map((r, i) => (
                <rect key={r.name} x={0} y={plot.y + i * lane} width={width} height={lane} fill="transparent" onPointerEnter={() => point(i)} onClick={() => toggle(i)} />
              ))}
            </svg>
          </div>
        ),
      }}
    />
  );
}

/** A score for each name and how sure it is. Point at one to see which others it can't be told apart from. */
export const IntervalChart = /* @__PURE__ */ forwardRef(function IntervalChart<T>(props: IntervalChartProps<T>, ref: Ref<HTMLElement>) {
  return (
    <MotionModeContext.Provider value={props.motion ?? 'auto'}>
      <Interval {...props} figureRef={ref} />
    </MotionModeContext.Provider>
  );
}) as <T>(props: IntervalChartProps<T> & RefAttributes<HTMLElement>) => ReactElement | null;
